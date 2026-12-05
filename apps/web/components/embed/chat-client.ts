import {
  apiErrorSchema,
  type ErrorCode,
  type WidgetChatInput,
  type WidgetChatResponse,
} from "@askwell/shared";

export const CHAT_ROUTE = "/api/widget/chat";

/** What went wrong, as far as the panel cares. */
export type ChatFailure =
  "rate_limited" | "quota_exceeded" | "message_blocked" | "not_found" | "failed";

const KNOWN: ReadonlySet<ErrorCode> = new Set([
  "rate_limited",
  "quota_exceeded",
  "message_blocked",
  "not_found",
]);

export class ChatError extends Error {
  constructor(readonly failure: ChatFailure) {
    super(`Chat request failed: ${failure}`);
    this.name = "ChatError";
  }
}

function isChatResponse(body: unknown): body is WidgetChatResponse {
  if (!body || typeof body !== "object") return false;
  const { conversationId, reply } = body as Record<string, unknown>;
  return typeof conversationId === "string" && typeof reply === "string";
}

/**
 * POST /api/widget/chat. Resolves with the reply; rejects with a `ChatError`
 * for every failure (network, an API error code, or an unexpected body).
 */
export async function postChat(
  input: WidgetChatInput,
  fetchImpl: typeof fetch = fetch,
): Promise<WidgetChatResponse> {
  let res: Response;
  try {
    res = await fetchImpl(CHAT_ROUTE, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(input),
    });
  } catch {
    throw new ChatError("failed");
  }

  const body: unknown = await res.json().catch(() => null);
  if (res.ok) {
    if (isChatResponse(body)) return { conversationId: body.conversationId, reply: body.reply };
    throw new ChatError("failed");
  }
  const parsed = apiErrorSchema.safeParse(body);
  const code = parsed.success ? parsed.data.error.code : null;
  throw new ChatError(code && KNOWN.has(code) ? (code as ChatFailure) : "failed");
}

/**
 * The bot's answer to one visitor message. A 404 while sending a stored
 * conversationId means that conversation is gone: drop it and retry once
 * without it (the route then starts a new conversation).
 */
export async function getReply(
  input: WidgetChatInput,
  fetchImpl: typeof fetch = fetch,
): Promise<WidgetChatResponse> {
  try {
    return await postChat(input, fetchImpl);
  } catch (error) {
    if (error instanceof ChatError && error.failure === "not_found" && input.conversationId) {
      return postChat({ ...input, conversationId: undefined }, fetchImpl);
    }
    throw error;
  }
}
