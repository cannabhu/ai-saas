import { after } from "next/server";
import { createTextKnowledgeInputSchema, projectIdParamsSchema } from "@askwell/shared";
import type { CreateTextKnowledgeResponse } from "@askwell/shared";
import { ensureAccount } from "../../../../../lib/accounts/ensure-account";
import { processSource } from "../../../../../lib/knowledge/process-source";
import { PRODUCT_EVENTS } from "../../../../../lib/posthog/events";
import { trackServerEvent } from "../../../../../lib/posthog/track";
import {
  releaseReservation,
  reserveSource,
  sourceLimitMessage,
} from "../../../../../lib/knowledge/reserve";
import { SOURCE_COLUMNS, toKnowledgeSource } from "../../../../../lib/knowledge/source";
import { getOwnedProject } from "../../../../../lib/projects/get-owned-project";
import {
  errorResponse,
  parseWith,
  readJson,
  unexpectedError,
} from "../../../../../lib/projects/http";
import { createServiceClient } from "../../../../../lib/supabase";

interface Context {
  params: Promise<{ id: string }>;
}

/**
 * POST /api/projects/:id/knowledge: adds pasted text as a knowledge source.
 * Reserves a slot (the plan's limit, read on the server), answers at once with the
 * source as `processing`, and turns it into chunks after the response (`after()`).
 */
export async function POST(request: Request, context: Context): Promise<Response> {
  const params = parseWith(projectIdParamsSchema, await context.params);
  if (!params.ok) return params.response;
  const json = await readJson(request);
  if (!json.ok) return json.response;
  const input = parseWith(createTextKnowledgeInputSchema, json.data);
  if (!input.ok) return input.response;

  try {
    const project = await getOwnedProject(params.data.id);
    if (!project) return errorResponse("not_found", "Project not found.");
    const { plan, clerkUserId } = await ensureAccount();

    // Ownership is checked: the service client may write for this project now.
    const db = createServiceClient();
    const reservation = await reserveSource(db, {
      projectId: project.id,
      title: input.data.title,
      type: "text",
      storageKey: null,
      plan,
    });
    if (!reservation.accepted) return errorResponse("plan_limit", sourceLimitMessage(plan));

    const { sourceId } = reservation;
    const text = input.data.content;
    const { data, error } = await db
      .from("knowledge_sources")
      .select(SOURCE_COLUMNS)
      .eq("id", sourceId)
      .single();
    if (error) {
      // The text lives only in this request: give the slot back. If that fails too,
      // process it anyway so the row ends `ready` or `failed`, never stuck `processing`.
      if (!(await releaseReservation(db, sourceId))) after(() => processSource(sourceId, { text }));
      throw error;
    }

    after(() => processSource(sourceId, { text }));

    const body: CreateTextKnowledgeResponse = { source: toKnowledgeSource(data) };
    // Type and project only: never the pasted text.
    trackServerEvent(PRODUCT_EVENTS.knowledgeAdded, () => ({
      distinctId: clerkUserId,
      properties: { projectId: project.id, type: "text" },
    }));
    return Response.json(body, { status: 201 });
  } catch (error) {
    return unexpectedError(error, "POST /api/projects/:id/knowledge");
  }
}
