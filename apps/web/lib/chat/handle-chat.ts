import "server-only";
import { widgetChatInputSchema, type ErrorCode, type WidgetChatResponse } from "@askwell/shared";
import { protectChat } from "../arcjet";
import { embedText, getChatModel } from "../openai";
import { PRODUCT_EVENTS } from "../posthog/events";
import { trackServerEvent } from "../posthog/track";
import { createServiceClient } from "../supabase";
import { answer } from "./answer";
import {
  consumeMessage,
  conversationBelongs,
  countOwnerConversations,
  findProjectByKey,
  matchChunks,
  readHistory,
  saveChatTurn,
} from "./data";
import { buildPrompt, type HistoryMessage } from "./prompt";
import { traceReply } from "./trace";

export type ChatOutcome =
  { ok: true; body: WidgetChatResponse } | { ok: false; code: ErrorCode; message: string };

const fail = (code: ErrorCode, message: string): ChatOutcome => ({ ok: false, code, message });

/**
 * POST /api/widget/chat, docs/project.md §6.6. Every refusal returns before
 * the quota is used and before any OpenAI call. Once counted, a later failure
 * still uses the message (no refund).
 */
export async function handleChat(req: Request, raw: unknown): Promise<ChatOutcome> {
  // Shape first: the protect step needs a well-formed key and message. No I/O here.
  const input = widgetChatInputSchema.safeParse(raw);
  if (!input.success) return fail("validation_failed", "Invalid chat message.");
  const { key, visitorId, conversationId, message } = input.data;

  // 1. Protect.
  const protection = await protectChat(req, { key, message });
  if (!protection.allowed) {
    return protection.reason === "injection"
      ? fail("message_blocked", "This message can't be answered.")
      : fail("rate_limited", "Too many messages. Try again in a minute.");
  }

  // 2. Validate: the key exists; a given conversation is this visitor's, in this project.
  const db = createServiceClient();
  const project = await findProjectByKey(db, key);
  if (!project) return fail("not_found", "Unknown widget key.");
  if (
    conversationId &&
    !(await conversationBelongs(db, { conversationId, projectId: project.id, visitorId }))
  ) {
    return fail("not_found", "Conversation not found.");
  }

  // 3. Count, before any OpenAI call. The limit comes from the owner's plan, read above.
  if (!(await consumeMessage(db, project))) {
    return fail("quota_exceeded", "This chat has reached its monthly limit.");
  }

  // 4. Retrieve, in this project only.
  const chunks = await matchChunks(db, project.id, await embedText(message));

  // 5. Answer, with this conversation's last messages as history.
  const history: HistoryMessage[] = conversationId ? await readHistory(db, conversationId) : [];
  const prompt = buildPrompt(chunks, history, message);
  const trace = {
    conversationId: conversationId ?? null,
    projectId: project.id,
    ownerId: project.ownerId,
  };
  const started = Date.now();
  let result: Awaited<ReturnType<typeof answer>>;
  try {
    result = await answer(prompt);
  } catch (error) {
    // A model error still gets a trace, flagged. The route answers 500 as before.
    traceReply({
      ...trace,
      model: getChatModel(),
      latencyMs: Date.now() - started,
      ok: false,
      error,
    });
    throw error;
  }
  const latencyMs = Date.now() - started;

  // 6. Save.
  const savedId = await saveChatTurn(db, {
    projectId: project.id,
    conversationId,
    visitorId,
    message,
    reply: result.reply,
  });

  // 7. Track. first_chat: the owner's first conversation ever, across all their
  // projects. Counted after the response; a rare duplicate under a race is accepted.
  if (!conversationId) {
    trackServerEvent(PRODUCT_EVENTS.firstChat, async () =>
      (await countOwnerConversations(db, project.ownerId)) === 1
        ? { distinctId: project.ownerId, properties: { projectId: project.id } }
        : null,
    );
  }
  // AI trace, grouped per conversation; metadata only, sent after the response.
  traceReply({
    ...trace,
    conversationId: savedId,
    model: result.model,
    latencyMs,
    ok: true,
    inputTokens: result.inputTokens,
    outputTokens: result.outputTokens,
  });

  return { ok: true, body: { conversationId: savedId, reply: result.reply } };
}
