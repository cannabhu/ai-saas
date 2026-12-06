import { auth } from "@clerk/nextjs/server";
import { after } from "next/server";
import {
  MAX_KNOWLEDGE_FILE_BYTES,
  finalizeKnowledgeInputSchema,
  projectIdParamsSchema,
} from "@askwell/shared";
import type { FinalizeKnowledgeResponse } from "@askwell/shared";
import { KNOWLEDGE_BUCKET, processSource } from "../../../../../../lib/knowledge/process-source";
import { PRODUCT_EVENTS } from "../../../../../../lib/posthog/events";
import { trackServerEvent } from "../../../../../../lib/posthog/track";
import { removeFilesOrThrow } from "../../../../../../lib/knowledge/reserve";
import { SOURCE_COLUMNS, toKnowledgeSource } from "../../../../../../lib/knowledge/source";
import { getOwnedProject } from "../../../../../../lib/projects/get-owned-project";
import {
  errorResponse,
  parseWith,
  readJson,
  unexpectedError,
} from "../../../../../../lib/projects/http";
import {
  createOwnerClient,
  createServiceClient,
  type ServiceClient,
} from "../../../../../../lib/supabase";

interface Context {
  params: Promise<{ id: string }>;
}

const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"

/** Storage answers a missing object with HTTP 400 and `statusCode: "404"`. */
function isMissingObject(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const { status, statusCode } = error as { status?: unknown; statusCode?: unknown };
  return status === 404 || statusCode === "404";
}

const NOT_RECEIVED = "We didn't receive the file. Upload it again.";

/**
 * Why the uploaded file is refused, or null if it passes the real checks (§9 File
 * upload). A Storage failure other than a missing file throws: it says nothing
 * about the file, so the caller lets the owner retry instead of refusing it.
 */
async function checkFile(db: ServiceClient, key: string, type: string): Promise<string | null> {
  const storage = db.storage.from(KNOWLEDGE_BUCKET);
  const info = await storage.info(key);
  if (info.error) {
    if (isMissingObject(info.error)) return NOT_RECEIVED;
    throw info.error;
  }
  const size = info.data.size ?? 0;
  if (size <= 0) return "The file is empty.";
  if (size > MAX_KNOWLEDGE_FILE_BYTES) return "The file is larger than 10 MB.";

  if (type === "pdf") {
    const file = await storage.download(key);
    if (file.error) {
      if (isMissingObject(file.error)) return NOT_RECEIVED;
      throw file.error;
    }
    const head = new Uint8Array(await file.data.slice(0, PDF_MAGIC.length).arrayBuffer());
    if (!PDF_MAGIC.every((byte, i) => head[i] === byte)) return "This file isn't a valid PDF.";
  }
  return null;
}

/**
 * Puts a claimed source back to `uploading` after a failure, so finalize can be
 * retried (it checks the file again) and the 2-hour reclaim still covers it.
 */
async function releaseClaim(db: ServiceClient, sourceId: string): Promise<void> {
  const { error } = await db
    .from("knowledge_sources")
    .update({ status: "uploading" })
    .eq("id", sourceId)
    .eq("status", "processing");
  if (error) console.error("Knowledge claim not released", { sourceId, error: error.name });
}

/** Deletes a refused file, then its source. The file goes first so the row keeps its key. */
async function rejectSource(db: ServiceClient, sourceId: string, key: string): Promise<void> {
  await removeFilesOrThrow(db, [key]);
  const { error } = await db.from("knowledge_sources").delete().eq("id", sourceId);
  if (error) throw error;
}

/**
 * POST /api/projects/:id/knowledge/finalize: step 3 of a file upload (§6.4).
 * Claims the source once (`uploading` → `processing`; a repeat is 409), checks the
 * real size and PDF bytes, deletes a refused file and its source (422 file_rejected),
 * and otherwise processes it after the response.
 */
export async function POST(request: Request, context: Context): Promise<Response> {
  const params = parseWith(projectIdParamsSchema, await context.params);
  if (!params.ok) return params.response;
  const json = await readJson(request);
  if (!json.ok) return json.response;
  const input = parseWith(finalizeKnowledgeInputSchema, json.data);
  if (!input.ok) return input.response;
  const { sourceId } = input.data;

  try {
    const project = await getOwnedProject(params.data.id);
    if (!project) return errorResponse("not_found", "Project not found.");

    // Ownership is checked. One conditional update claims the source exactly once.
    const db = createServiceClient();
    const { data: claimed, error } = await db
      .from("knowledge_sources")
      .update({ status: "processing" })
      .eq("id", sourceId)
      .eq("project_id", project.id)
      .eq("status", "uploading")
      .select(`${SOURCE_COLUMNS}, storage_key`)
      .maybeSingle();
    if (error) throw error;

    if (!claimed) {
      // Missing (or another owner's, RLS hides it) → 404; already claimed → 409.
      const owner = await createOwnerClient();
      const { data: existing, error: readError } = await owner
        .from("knowledge_sources")
        .select("id")
        .eq("id", sourceId)
        .eq("project_id", project.id)
        .maybeSingle();
      if (readError) throw readError;
      return existing
        ? errorResponse("conflict", "This file was already finalized.")
        : errorResponse("not_found", "Knowledge source not found.");
    }

    if (!claimed.storage_key) {
      return errorResponse("conflict", "This source has no file to finalize.");
    }

    // Any failure from here to the answer releases the claim: a retry checks the
    // file again (a refused file whose delete half-failed is refused again).
    try {
      const refusal = await checkFile(db, claimed.storage_key, claimed.type);
      if (refusal) {
        await rejectSource(db, sourceId, claimed.storage_key);
        return errorResponse("file_rejected", refusal);
      }
    } catch (error) {
      await releaseClaim(db, sourceId);
      throw error;
    }

    after(() => processSource(sourceId));
    const body: FinalizeKnowledgeResponse = { source: toKnowledgeSource(claimed) };
    // getOwnedProject already required a signed-in owner; auth() only reads the session.
    const { userId } = await auth();
    if (userId) {
      trackServerEvent(PRODUCT_EVENTS.knowledgeAdded, () => ({
        distinctId: userId,
        properties: { projectId: project.id, type: body.source.type },
      }));
    }
    return Response.json(body);
  } catch (error) {
    return unexpectedError(error, "POST /api/projects/:id/knowledge/finalize");
  }
}
