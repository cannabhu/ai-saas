import { knowledgeIdParamsSchema } from "@askwell/shared";
import type { DeleteKnowledgeResponse } from "@askwell/shared";
import { removeFilesOrThrow } from "../../../../lib/knowledge/reserve";
import { errorResponse, parseWith, unexpectedError } from "../../../../lib/projects/http";
import { createOwnerClient, createServiceClient } from "../../../../lib/supabase";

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
    // now that ownership is checked. The file goes first: if Storage fails, the row
    // (and its key) stays, so the owner can retry.
    const db = createServiceClient();
    if (source.storage_key) await removeFilesOrThrow(db, [source.storage_key]);
    const { error: deleteError } = await db.from("knowledge_sources").delete().eq("id", source.id); // chunks cascade
    if (deleteError) throw deleteError;

    const body: DeleteKnowledgeResponse = { id: source.id };
    return Response.json(body);
  } catch (error) {
    return unexpectedError(error, "DELETE /api/knowledge/:id");
  }
}
