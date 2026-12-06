import "server-only";
import type { ArcjetDecision } from "@arcjet/next";
import { getChatClient, getConfigClient } from "./client";
import { trackMessageBlocked } from "./track-blocked";

export type ProtectResult =
  { allowed: true } | { allowed: false; reason: "rate_limit" | "injection" };

/**
 * When Arcjet itself fails (an error decision, a thrown error or a missing
 * Arcjet key), both routes fail open: the request is allowed and the error is
 * logged (docs/project.md §2). On chat, the monthly quota (consume_message,
 * before any AI call) still caps cost during an Arcjet outage.
 */
function onArcjetFailure(route: "chat" | "config", cause: unknown): ProtectResult {
  // Never log the visitor's message: only the route and the error.
  console.error(`[arcjet:${route}] failing open`, describe(cause));
  return { allowed: true };
}

function describe(cause: unknown): string {
  if (cause instanceof Error) return `${cause.name}: ${cause.message}`;
  return String(cause);
}

function blockedReason(decision: ArcjetDecision): "rate_limit" | "injection" | null {
  if (!decision.isDenied()) return null;
  if (decision.reason.isPromptInjection()) return "injection";
  if (decision.reason.isRateLimit()) return "rate_limit";
  // Only our two rules can deny; treat anything else as a rate limit.
  return "rate_limit";
}

/**
 * Before any AI work on POST /api/widget/chat: 20 messages per minute per
 * public key + IP, and prompt injection detection on the message.
 */
export async function protectChat(
  req: Request,
  { key, message }: { key: string; message: string },
): Promise<ProtectResult> {
  let decision: ArcjetDecision;
  try {
    decision = await getChatClient().protect(req, {
      publicKey: key,
      detectPromptInjectionMessage: message,
    });
  } catch (cause) {
    return onArcjetFailure("chat", cause);
  }
  if (decision.isErrored()) return onArcjetFailure("chat", decision.reason.message);

  const reason = blockedReason(decision);
  if (!reason) return { allowed: true };
  trackMessageBlocked(key, reason);
  return { allowed: false, reason };
}

/** GET /api/widget/config: a looser rate limit per public key + IP. */
export async function protectConfig(
  req: Request,
  { key }: { key: string },
): Promise<ProtectResult> {
  let decision: ArcjetDecision;
  try {
    decision = await getConfigClient().protect(req, { publicKey: key });
  } catch (cause) {
    return onArcjetFailure("config", cause);
  }
  if (decision.isErrored()) return onArcjetFailure("config", decision.reason.message);
  return decision.isDenied() ? { allowed: false, reason: "rate_limit" } : { allowed: true };
}
