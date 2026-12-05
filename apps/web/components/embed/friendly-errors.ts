import type { ChatFailure } from "./chat-client";

/** What the visitor sees, as a bot-side notice, for each failure. */
export const FRIENDLY_ERRORS: Record<Exclude<ChatFailure, "not_found">, string> = {
  rate_limited: "You're sending messages too fast. Try again in a minute.",
  quota_exceeded: "This chat has reached its monthly limit.",
  message_blocked: "Sorry, I can't help with that.",
  failed: "Something went wrong. Try again.",
};

export function friendlyError(failure: ChatFailure | null): string {
  if (!failure || failure === "not_found") return FRIENDLY_ERRORS.failed;
  return FRIENDLY_ERRORS[failure];
}
