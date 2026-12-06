import { conversationIdParamsSchema, type GetConversationResponse } from "@askwell/shared";
import { getConversation } from "../../../../lib/conversations";
import { errorResponse, parseWith, unexpectedError } from "../../../../lib/projects/http";

interface Context {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/conversations/:id: one conversation with its messages, oldest first.
 * Owner client only (RLS). Another owner's conversation is a 404.
 */
export async function GET(_request: Request, context: Context): Promise<Response> {
  const params = parseWith(conversationIdParamsSchema, await context.params);
  if (!params.ok) return params.response;

  try {
    const conversation: GetConversationResponse | null = await getConversation(params.data.id);
    if (!conversation) return errorResponse("not_found", "Conversation not found.");
    return Response.json(conversation);
  } catch (error) {
    return unexpectedError(error, "GET /api/conversations/:id");
  }
}
