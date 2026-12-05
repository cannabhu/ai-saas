import "server-only";
import type { ArcjetDecision } from "@arcjet/next";
import { getChatClient, getConfigClient } from "./client";

export type ProtectResult =
  { allowed: true } | { allowed: false; reason: "rate_limit" | "injection" | "unavailable" };

/**
 * What happens when Arcjet itself fails (an error decision, a thrown error or
 * a missing Arcjet key). Config fails open: a page should still get its button.
 * Chat fails closed: it costs money and must not skip injection detection.
 */
export const FAIL_OPEN = { config: true, chat: false } as const;

type Route = keyof typeof FAIL_OPEN;

function onArcjetFailure(route: Route, cause: unknown): ProtectResult {
  // Never log the visitor's message: only the route and the error.
  console.error(
    `[arcjet:${route}] failing ${FAIL_OPEN[route] ? "open" : "closed"}`,
    describe(cause),
  );
  return FAIL_OPEN[route] ? { allowed: true } : { allowed: false, reason: "unavailable" };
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
  // Phase 4: PostHog message_blocked { reason }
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
