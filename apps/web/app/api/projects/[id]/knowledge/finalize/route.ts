import { after } from "next/server";
import {
  MAX_KNOWLEDGE_FILE_BYTES,
  finalizeKnowledgeInputSchema,
  projectIdParamsSchema,
} from "@askwell/shared";
import type { FinalizeKnowledgeResponse } from "@askwell/shared";
import { KNOWLEDGE_BUCKET, processSource } from "../../../../../../lib/knowledge/process-source";
import { removeFiles } from "../../../../../../lib/knowledge/reserve";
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

/** Why the uploaded file is refused, or null if it passes the real checks (§9 File upload). */
async function checkFile(db: ServiceClient, key: string, type: string): Promise<string | null> {
  const storage = db.storage.from(KNOWLEDGE_BUCKET);
  const info = await storage.info(key);
  if (info.error || !info.data) return "We didn't receive the file. Upload it again.";
  const size = info.data.size ?? 0;
  if (size <= 0) return "The file is empty.";
  if (size > MAX_KNOWLEDGE_FILE_BYTES) return "The file is larger than 10 MB.";

  if (type === "pdf") {
    const file = await storage.download(key);
    if (file.error || !file.data) return "We couldn't read the file. Upload it again.";
    const head = new Uint8Array(await file.data.slice(0, PDF_MAGIC.length).arrayBuffer());
    if (!PDF_MAGIC.every((byte, i) => head[i] === byte)) return "This file isn't a valid PDF.";
  }
  return null;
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

    const refusal = await checkFile(db, claimed.storage_key, claimed.type);
    if (refusal) {
      await removeFiles(db, [claimed.storage_key]);
      const { error: deleteError } = await db.from("knowledge_sources").delete().eq("id", sourceId);
      if (deleteError) throw deleteError;
      return errorResponse("file_rejected", refusal);
    }

    after(() => processSource(sourceId));
    const body: FinalizeKnowledgeResponse = { source: toKnowledgeSource(claimed) };
    return Response.json(body);
  } catch (error) {
    return unexpectedError(error, "POST /api/projects/:id/knowledge/finalize");
  }
}
