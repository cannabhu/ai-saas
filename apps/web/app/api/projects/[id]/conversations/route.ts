import { projectIdParamsSchema, type ListConversationsResponse } from "@askwell/shared";
import { listConversations } from "../../../../../lib/conversations";
import { errorResponse, parseWith, unexpectedError } from "../../../../../lib/projects/http";

interface Context {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/projects/:id/conversations: the project's newest conversations, newest first.
 * Owner client only (RLS). Another owner's project is a 404.
 */
export async function GET(_request: Request, context: Context): Promise<Response> {
  const params = parseWith(projectIdParamsSchema, await context.params);
  if (!params.ok) return params.response;

  try {
    const conversations = await listConversations(params.data.id);
    if (!conversations) return errorResponse("not_found", "Project not found.");
    const body: ListConversationsResponse = { conversations };
    return Response.json(body);
  } catch (error) {
    return unexpectedError(error, "GET /api/projects/:id/conversations");
  }
}
