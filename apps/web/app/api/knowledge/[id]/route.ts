import { knowledgeIdParamsSchema } from "@askwell/shared";
import type { DeleteKnowledgeResponse } from "@askwell/shared";
import { KNOWLEDGE_BUCKET } from "../../../../lib/knowledge/process-source";
import { removeFilesOrThrow } from "../../../../lib/knowledge/reserve";
import {
  queueStorageCleanup,
  retryStorageCleanup,
} from "../../../../lib/knowledge/storage-cleanup";
import { errorResponse, parseWith, unexpectedError } from "../../../../lib/projects/http";
import {
  createOwnerClient,
  createServiceClient,
  type ServiceClient,
} from "../../../../lib/supabase";

interface Context {
  params: Promise<{ id: string }>;
}

/**
 * DELETE /api/knowledge/:id: deletes a knowledge source, its file and its chunks.
 * The owner client (RLS) proves ownership first: another owner's source is a 404.
 */
export async function DELETE(_request: Request, context: Context): Promise<Response> {
  const params = parseWith(knowledgeIdParamsSchema, await context.params);
  if (!params.ok) return params.response;

  try {
    const owner = await createOwnerClient();
    const { data: source, error } = await owner
      .from("knowledge_sources")
      .select("id, storage_key")
      .eq("id", params.data.id)
      .maybeSingle();
    if (error) throw error;
    if (!source) return errorResponse("not_found", "Knowledge source not found.");

    // Owners can't write knowledge_sources or Storage: the service client does it,
    // now that ownership is checked. Queued Storage deletes from earlier requests are
    // retried alongside; that never changes this answer (it never throws).
    const db = createServiceClient();
    const [, deleted] = await Promise.allSettled([
      retryStorageCleanup(db),
      deleteSource(db, source),
    ]);
    if (deleted.status === "rejected") throw deleted.reason;

    const body: DeleteKnowledgeResponse = { id: source.id };
    return Response.json(body);
  } catch (error) {
    return unexpectedError(error, "DELETE /api/knowledge/:id");
  }
}

/**
 * Deletes the source's file, then its row (chunks cascade). If Storage refuses, the
 * key is queued in storage_cleanup and the row is deleted anyway; only if the key
 * can't be queued either does this throw, keeping the row (and its key) so the owner
 * can retry and no file is lost track of.
 */
async function deleteSource(
  db: ServiceClient,
  source: { id: string; storage_key: string | null },
): Promise<void> {
  if (source.storage_key) {
    try {
      await removeFilesOrThrow(db, [source.storage_key]);
    } catch (error) {
      const queued = await queueStorageCleanup(db, KNOWLEDGE_BUCKET, [source.storage_key], error);
      if (!queued) throw error;
    }
  }
  const { error } = await db.from("knowledge_sources").delete().eq("id", source.id);
  if (error) throw error;
}
