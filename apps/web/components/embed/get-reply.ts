import { uuid } from "./uuid";
import type { WidgetChatInput, WidgetChatResponse } from "@askwell/shared";

/** How long the mock "types" before it answers, in ms. */
export const MOCK_TYPING_MS = 800;

export const MOCK_REPLY = "Thanks! Real answers arrive in Phase 3.";

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * The bot's answer to one visitor message.
 *
 * PHASE 3: replace the body with `POST /api/widget/chat` (WidgetChatInput →
 * WidgetChatResponse). Everything else in the panel already uses this shape.
 */
export async function getReply(input: WidgetChatInput): Promise<WidgetChatResponse> {
  await wait(MOCK_TYPING_MS);
  return {
    conversationId: input.conversationId ?? uuid(),
    reply: MOCK_REPLY,
  };
}
