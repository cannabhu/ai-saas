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
  /**
   * @param network True when the request never got an answer from the app: fetch
   *   threw (offline, connection reset) or the server returned a 5xx. Only these are
   *   resent automatically; a 4xx is the server's decision and is final.
   */
  constructor(
    readonly failure: ChatFailure,
    readonly network = false,
  ) {
    super(`Chat request failed: ${failure}`);
    this.name = "ChatError";
  }
}

/** Wait before the one automatic resend, so a brief blip can pass. */
export const RESEND_DELAY_MS = 300;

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
    throw new ChatError("failed", true);
  }

  if (res.status >= 500) throw new ChatError("failed", true);
  const body: unknown = await res.json().catch(() => null);
  if (res.ok) {
    if (isChatResponse(body)) return { conversationId: body.conversationId, reply: body.reply };
    throw new ChatError("failed");
  }
  const parsed = apiErrorSchema.safeParse(body);
  const code = parsed.success ? parsed.data.error.code : null;
  throw new ChatError(code && KNOWN.has(code) ? (code as ChatFailure) : "failed");
}

export interface GetReplyOptions {
  fetchImpl?: typeof fetch;
  /** Delay before the automatic resend; tests pass 0. */
  resendDelayMs?: number;
}

/** postChat, resent once (same input, so the same clientMessageId) after a network failure. */
async function postWithResend(
  input: WidgetChatInput,
  fetchImpl: typeof fetch,
  resendDelayMs: number,
): Promise<WidgetChatResponse> {
  try {
    return await postChat(input, fetchImpl);
  } catch (error) {
    if (!(error instanceof ChatError && error.network)) throw error;
    if (resendDelayMs > 0) await new Promise((r) => setTimeout(r, resendDelayMs));
    return postChat(input, fetchImpl);
  }
}

/**
 * The bot's answer to one visitor message.
 *
 * - The input's `clientMessageId` is sent unchanged on every attempt, so the
 *   server can answer a resend with the saved reply instead of counting it again.
 * - A network failure (fetch threw, or a 5xx) is resent once automatically.
 *   A 4xx (rate_limited, quota_exceeded, message_blocked…) is never resent.
 * - A 404 while sending a stored conversationId means that conversation is gone:
 *   drop it and try once more without it (the route then starts a new one).
 */
export async function getReply(
  input: WidgetChatInput,
  { fetchImpl = fetch, resendDelayMs = RESEND_DELAY_MS }: GetReplyOptions = {},
): Promise<WidgetChatResponse> {
  try {
    return await postWithResend(input, fetchImpl, resendDelayMs);
  } catch (error) {
    if (error instanceof ChatError && error.failure === "not_found" && input.conversationId) {
      return postWithResend({ ...input, conversationId: undefined }, fetchImpl, resendDelayMs);
    }
    throw error;
  }
}
