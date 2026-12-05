import "server-only";
import { KNOWLEDGE_SOURCE_TYPES, type KnowledgeSourceType } from "@askwell/shared";
import { EMBEDDING_BATCH_SIZE, embedTexts } from "../openai";
import { createServiceClient, type ServiceClient } from "../supabase";
import { chunkText } from "./chunk";
import { ExtractionError, extractText, type ExtractionFailure } from "./extract";

/** The private Storage bucket for knowledge files (migration `_knowledge_bucket.sql`). */
export const KNOWLEDGE_BUCKET = "knowledge";

/** Why processing failed. Logged and safe to show; never contains document text. */
export type ProcessingFailure =
  | ExtractionFailure
  | "not_found"
  | "not_claimed"
  | "missing_text"
  | "file_missing"
  | "storage_failed"
  | "embedding_failed"
  | "database_failed";

export type ProcessResult =
  { status: "ready"; chunks: number } | { status: "failed"; reason: ProcessingFailure };

class ProcessingError extends Error {
  constructor(
    readonly reason: ProcessingFailure,
    /** A short, text-free detail for the log (an error code or name). */
    readonly detail?: string,
  ) {
    super(reason);
    this.name = "ProcessingError";
  }
}

type SourceRow = {
  id: string;
  project_id: string;
  type: string;
  storage_key: string | null;
  status: string;
};

/** A text-free description of an error for logs: never a message that could echo document text. */
function logDetail(error: unknown): string {
  if (error instanceof ProcessingError) return error.detail ?? "";
  if (error instanceof ExtractionError) return error.reason;
  if (error && typeof error === "object" && "code" in error) return `code ${String(error.code)}`;
  return error instanceof Error ? error.name : "unknown";
}

async function loadSource(db: ServiceClient, sourceId: string): Promise<SourceRow> {
  const { data, error } = await db
    .from("knowledge_sources")
    .select("id, project_id, type, storage_key, status")
    .eq("id", sourceId)
    .maybeSingle();
  if (error) throw new ProcessingError("database_failed", `load: ${error.code}`);
  if (!data) throw new ProcessingError("not_found");
  return data;
}

async function readContent(
  db: ServiceClient,
  source: SourceRow & { type: KnowledgeSourceType },
  text: string | undefined,
): Promise<Uint8Array | string> {
  if (source.type === "text") {
    if (text === undefined) throw new ProcessingError("missing_text");
    return text;
  }
  if (!source.storage_key) throw new ProcessingError("file_missing", "no storage_key");
  const { data, error } = await db.storage.from(KNOWLEDGE_BUCKET).download(source.storage_key);
  if (error || !data) {
    const status = (error as { status?: number; statusCode?: string } | null)?.statusCode;
    throw new ProcessingError(
      status === "404" ? "file_missing" : "storage_failed",
      `download: ${error?.name ?? "no data"}`,
    );
  }
  return new Uint8Array(await data.arrayBuffer());
}

async function deleteChunks(db: ServiceClient, sourceId: string): Promise<void> {
  const { error } = await db.from("knowledge_chunks").delete().eq("source_id", sourceId);
  if (error) throw new ProcessingError("database_failed", `delete chunks: ${error.code}`);
}

async function setStatus(db: ServiceClient, sourceId: string, status: "ready" | "failed") {
  const { error } = await db.from("knowledge_sources").update({ status }).eq("id", sourceId);
  if (error) throw new ProcessingError("database_failed", `set ${status}: ${error.code}`);
}

/**
 * Turns a claimed source into embedded chunks (docs/project.md §6.4):
 * load the source (and its file from Storage) → extract text → chunk → embed in
 * batches → insert knowledge_chunks → status `ready`.
 *
 * - Pasted text isn't stored, so a `text` source needs `options.text`.
 * - Only a `processing` or `failed` source is processed; `ready` is a no-op and
 *   `uploading` (not finalized yet) is refused.
 * - Idempotent: the source's old chunks are deleted first, so a retry never duplicates.
 * - On any failure: partial chunks are deleted, the source is set `failed`, and the
 *   reason is logged without document text. It never throws.
 *
 * Call it only after the route has checked ownership (service client, §9).
 */
export async function processSource(
  sourceId: string,
  options: { text?: string; db?: ServiceClient } = {},
): Promise<ProcessResult> {
  const db = options.db ?? createServiceClient();
  let source: SourceRow | undefined;

  try {
    source = await loadSource(db, sourceId);
    if (source.status === "ready") {
      const { count } = await db
        .from("knowledge_chunks")
        .select("id", { count: "exact", head: true })
        .eq("source_id", sourceId);
      return { status: "ready", chunks: count ?? 0 };
    }
    if (source.status !== "processing" && source.status !== "failed") {
      throw new ProcessingError("not_claimed", `status ${source.status}`);
    }
    if (!(KNOWLEDGE_SOURCE_TYPES as readonly string[]).includes(source.type)) {
      throw new ProcessingError("database_failed", `unknown type ${source.type}`);
    }
    const typed = source as SourceRow & { type: KnowledgeSourceType };

    const content = await readContent(db, typed, options.text);
    const text = await extractText(typed.type, content);
    const chunks = chunkText(text);
    if (chunks.length === 0) throw new ProcessingError("empty_text");

    await deleteChunks(db, sourceId);
    // Embed and insert one batch at a time, so a large file never builds one huge insert.
    for (let start = 0; start < chunks.length; start += EMBEDDING_BATCH_SIZE) {
      const batch = chunks.slice(start, start + EMBEDDING_BATCH_SIZE);
      let vectors: number[][];
      try {
        vectors = await embedTexts(batch);
      } catch (error) {
        throw new ProcessingError("embedding_failed", logDetail(error));
      }
      const { error } = await db.from("knowledge_chunks").insert(
        batch.map((content, i) => ({
          project_id: typed.project_id,
          source_id: sourceId,
          content,
          embedding: JSON.stringify(vectors[i]),
        })),
      );
      if (error) throw new ProcessingError("database_failed", `insert chunks: ${error.code}`);
    }

    await setStatus(db, sourceId, "ready");
    return { status: "ready", chunks: chunks.length };
  } catch (error) {
    const reason: ProcessingFailure =
      error instanceof ProcessingError || error instanceof ExtractionError
        ? error.reason
        : "database_failed";
    console.error("Knowledge processing failed", {
      sourceId,
      projectId: source?.project_id,
      type: source?.type,
      reason,
      detail: logDetail(error),
    });

    // Leave nothing half-done. A missing or unclaimed source has nothing to clean.
    if (source && reason !== "not_found" && reason !== "not_claimed") {
      try {
        await deleteChunks(db, sourceId);
        await setStatus(db, sourceId, "failed");
      } catch (cleanupError) {
        console.error("Knowledge processing cleanup failed", {
          sourceId,
          detail: logDetail(cleanupError),
        });
      }
    }
    return { status: "failed", reason };
  }
}
