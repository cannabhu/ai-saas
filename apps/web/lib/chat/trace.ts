import "server-only";
import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { captureServerEvent } from "../posthog/server";

/** PostHog LLM analytics' generation event (docs: AI observability, manual capture). */
export const AI_GENERATION_EVENT = "$ai_generation";

/** The most a trace may take to send before it's dropped. */
export const TRACE_TIMEOUT_MS = 3000;

export type ReplyTrace = {
  /** The conversation the reply belongs to; null for a failed first message (none was saved). */
  conversationId: string | null;
  projectId: string;
  /** The project's owner (Clerk user id). */
  ownerId: string;
  model: string;
  latencyMs: number;
} & ({ ok: true; inputTokens: number; outputTokens: number } | { ok: false; error: unknown });

/**
 * The `$ai_generation` properties for one bot reply. Privacy mode: metadata
 * only. No prompt, retrieved chunks or reply text (`$ai_input`,
 * `$ai_output_choices`) ever leave our database. PostHog prices the
 * generation from the model and token counts.
 */
export function replyTraceProperties(trace: ReplyTrace): Record<string, unknown> {
  // A failed first message has no conversation: it gets a trace of its own.
  const traceId = trace.conversationId ?? randomUUID();
  const base = {
    $ai_trace_id: traceId,
    $ai_session_id: trace.conversationId,
    $ai_span_id: randomUUID(),
    $ai_span_name: "chat_reply",
    $ai_provider: "openai",
    $ai_model: trace.model,
    $ai_latency: trace.latencyMs / 1000,
    projectId: trace.projectId,
  };
  if (trace.ok) {
    return {
      ...base,
      $ai_input_tokens: trace.inputTokens,
      $ai_output_tokens: trace.outputTokens,
      $ai_is_error: false,
    };
  }
  return { ...base, $ai_is_error: true, ...errorProperties(trace.error) };
}

/**
 * The error's kind and HTTP status only. An error message could quote the
 * request, so it's never sent.
 */
function errorProperties(error: unknown): Record<string, unknown> {
  const name = error instanceof Error ? error.name : "UnknownError";
  const status =
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    typeof error.status === "number"
      ? error.status
      : undefined;
  return status === undefined
    ? { $ai_error: name }
    : { $ai_error: `${name} (HTTP ${status})`, $ai_http_status: status };
}

function withTimeout(work: Promise<void>, ms: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Sends the reply's trace after the response (Next's `after()`), so it never
 * delays the reply. Outside a request scope it sends in the background. Caught
 * and cut off after TRACE_TIMEOUT_MS; never throws. A no-op without PostHog.
 */
export function traceReply(trace: ReplyTrace): void {
  const send = async () => {
    try {
      await withTimeout(
        captureServerEvent({
          distinctId: trace.ownerId,
          event: AI_GENERATION_EVENT,
          properties: replyTraceProperties(trace),
        }),
        TRACE_TIMEOUT_MS,
      );
    } catch (error) {
      console.error("PostHog: AI trace failed", error instanceof Error ? error.message : error);
    }
  };
  try {
    after(send);
  } catch {
    void send();
  }
}
