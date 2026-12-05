import { randomUUID } from "node:crypto";
import {
  MAX_KNOWLEDGE_TITLE_LENGTH,
  createUploadUrlInputSchema,
  knowledgeFileTypeOf,
  projectIdParamsSchema,
} from "@askwell/shared";
import type { CreateUploadUrlResponse } from "@askwell/shared";
import { ensureAccount } from "../../../../../../lib/accounts/ensure-account";
import { KNOWLEDGE_BUCKET } from "../../../../../../lib/knowledge/process-source";
import {
  releaseReservation,
  reserveSource,
  sourceLimitMessage,
} from "../../../../../../lib/knowledge/reserve";
import { SOURCE_COLUMNS, toKnowledgeSource } from "../../../../../../lib/knowledge/source";
import { getOwnedProject } from "../../../../../../lib/projects/get-owned-project";
import {
  errorResponse,
  parseWith,
  readJson,
  unexpectedError,
} from "../../../../../../lib/projects/http";
import { createServiceClient } from "../../../../../../lib/supabase";

interface Context {
  params: Promise<{ id: string }>;
}

/**
 * POST /api/projects/:id/knowledge/upload-url: step 1 of a file upload (§6.4).
 * Checks the declared name (pdf, md or txt) and size (≤ 10 MB), reserves the source
 * as `uploading` (counts toward the plan's limit), and returns a one-time signed
 * Storage upload URL. The browser uploads straight to Storage, then calls finalize.
 */
export async function POST(request: Request, context: Context): Promise<Response> {
  const params = parseWith(projectIdParamsSchema, await context.params);
  if (!params.ok) return params.response;
  const json = await readJson(request);
  if (!json.ok) return json.response;
  const input = parseWith(createUploadUrlInputSchema, json.data);
  if (!input.ok) return input.response;
  const type = knowledgeFileTypeOf(input.data.fileName);
  if (!type) return errorResponse("validation_failed", "Only PDF, Markdown and TXT files.");

  try {
    const project = await getOwnedProject(params.data.id);
    if (!project) return errorResponse("not_found", "Project not found.");
    const { plan } = await ensureAccount();

    // The source id doesn't exist until the reservation, so the object gets its own
    // random id. Keys sit under the project's folder and are never shown publicly.
    const storageKey = `${project.id}/${randomUUID()}.${type}`;
    const db = createServiceClient();
    const reservation = await reserveSource(db, {
      projectId: project.id,
      title: input.data.fileName.slice(0, MAX_KNOWLEDGE_TITLE_LENGTH),
      type,
      storageKey,
      plan,
    });
    if (!reservation.accepted) return errorResponse("plan_limit", sourceLimitMessage(plan));

    // Without the answer the owner can't use the reservation: any failure from here
    // gives the slot back. If that fails too, the `uploading` row is logged and
    // reclaimed by the next reservation after 2 hours.
    try {
      const upload = await db.storage.from(KNOWLEDGE_BUCKET).createSignedUploadUrl(storageKey);
      if (upload.error) throw upload.error;

      const { data, error } = await db
        .from("knowledge_sources")
        .select(SOURCE_COLUMNS)
        .eq("id", reservation.sourceId)
        .single();
      if (error) throw error;

      const body: CreateUploadUrlResponse = {
        source: toKnowledgeSource(data),
        upload: {
          signedUrl: upload.data.signedUrl,
          path: upload.data.path,
          token: upload.data.token,
        },
      };
      return Response.json(body, { status: 201 });
    } catch (error) {
      await releaseReservation(db, reservation.sourceId);
      throw error;
    }
  } catch (error) {
    return unexpectedError(error, "POST /api/projects/:id/knowledge/upload-url");
  }
}
