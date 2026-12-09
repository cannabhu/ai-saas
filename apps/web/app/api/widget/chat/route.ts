import { apiError, type ErrorCode } from "@askwell/shared";
import { handleChat } from "../../../../lib/chat";

// Public: the panel calls this from the /embed iframe. Any origin, no credentials.
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
} as const;

const HEADERS = { ...CORS_HEADERS, "Cache-Control": "no-store" } as const;

function error(code: ErrorCode, message: string): Response {
  const { status, body } = apiError(code, message);
  return Response.json(body, { status, headers: HEADERS });
}

/** POST /api/widget/chat: { key, visitorId, conversationId?, message, clientMessageId? } → { conversationId, reply }. */
export async function POST(request: Request): Promise<Response> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return error("validation_failed", "Invalid chat message.");
  }

  try {
    const outcome = await handleChat(request, raw);
    if (!outcome.ok) return error(outcome.code, outcome.message);
    return Response.json(outcome.body, { headers: HEADERS });
  } catch (cause) {
    // Never log the visitor's message: only the error.
    console.error(
      "[POST /api/widget/chat]",
      cause instanceof Error ? `${cause.name}: ${cause.message}` : String(cause),
    );
    return error("internal", "Something went wrong. Please try again.");
  }
}

/** CORS preflight. */
export function OPTIONS(): Response {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}
