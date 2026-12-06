// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const afterTasks: (() => Promise<unknown>)[] = [];
const scope = { inRequest: true };
const captureServerEvent = vi.fn<(input: unknown) => Promise<void>>(async () => {});
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({
  after: (task: () => Promise<unknown>) => {
    if (!scope.inRequest) throw new Error("`after` was called outside a request scope");
    afterTasks.push(task);
  },
}));
vi.mock("../../lib/posthog/server", () => ({ captureServerEvent }));

const { traceReply, replyTraceProperties, TRACE_TIMEOUT_MS } = await import("../../lib/chat/trace");

const CONV = "c0000000-0000-4000-8000-000000000001";
const ok = {
  conversationId: CONV,
  projectId: "p1",
  ownerId: "user_owner",
  model: "gpt-4o-mini-2024-07-18",
  latencyMs: 1234,
  ok: true as const,
  inputTokens: 1000,
  outputTokens: 100,
};

let log: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.clearAllMocks();
  afterTasks.length = 0;
  scope.inRequest = true;
  log = vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("replyTraceProperties", () => {
  it("groups by conversation and records model, tokens, latency and project", () => {
    expect(replyTraceProperties(ok)).toEqual({
      $ai_trace_id: CONV,
      $ai_session_id: CONV,
      $ai_span_id: expect.any(String),
      $ai_span_name: "chat_reply",
      $ai_provider: "openai",
      $ai_model: "gpt-4o-mini-2024-07-18",
      $ai_latency: 1.234,
      $ai_input_tokens: 1000,
      $ai_output_tokens: 100,
      $ai_is_error: false,
      projectId: "p1",
    });
  });

  it("privacy mode: never sends the prompt, chunks or reply", () => {
    const props = replyTraceProperties(ok);
    expect(props).not.toHaveProperty("$ai_input");
    expect(props).not.toHaveProperty("$ai_output_choices");
  });

  it("flags a model error with its kind and HTTP status, never its message", () => {
    const error = Object.assign(new Error("Bad request: 'Do you ship to Canada?'"), {
      name: "BadRequestError",
      status: 400,
    });
    const props = replyTraceProperties({ ...ok, ok: false, error });
    expect(props).toMatchObject({
      $ai_is_error: true,
      $ai_error: "BadRequestError (HTTP 400)",
      $ai_http_status: 400,
      $ai_trace_id: CONV,
    });
    expect(props).not.toHaveProperty("$ai_input_tokens");
    expect(JSON.stringify(props)).not.toContain("Canada");
  });

  it("a failed first message (no conversation) gets its own trace id", () => {
    const props = replyTraceProperties({ ...ok, conversationId: null, ok: false, error: "boom" });
    expect(props.$ai_trace_id).toEqual(expect.stringMatching(/^[0-9a-f-]{36}$/));
    expect(props.$ai_session_id).toBeNull();
    expect(props.$ai_error).toBe("UnknownError");
  });
});

describe("traceReply", () => {
  it("sends nothing before the response, then one $ai_generation as the owner", async () => {
    traceReply(ok);
    expect(captureServerEvent).not.toHaveBeenCalled();
    expect(afterTasks).toHaveLength(1);
    await afterTasks[0]?.();
    expect(captureServerEvent).toHaveBeenCalledTimes(1);
    expect(captureServerEvent).toHaveBeenCalledWith({
      distinctId: "user_owner",
      event: "$ai_generation",
      properties: expect.objectContaining({ $ai_trace_id: CONV, projectId: "p1" }),
    });
  });

  it("never throws: a failing send is caught and logged", async () => {
    captureServerEvent.mockRejectedValueOnce(new Error("posthog down"));
    traceReply(ok);
    await expect(afterTasks[0]?.()).resolves.toBeUndefined();
    expect(log).toHaveBeenCalledWith("PostHog: AI trace failed", "posthog down");
  });

  it("gives up on a hung send after the timeout", async () => {
    vi.useFakeTimers();
    try {
      captureServerEvent.mockImplementationOnce(() => new Promise(() => {}));
      traceReply(ok);
      const done = afterTasks[0]?.();
      await vi.advanceTimersByTimeAsync(TRACE_TIMEOUT_MS);
      await expect(done).resolves.toBeUndefined();
      expect(log).toHaveBeenCalledWith(
        "PostHog: AI trace failed",
        expect.stringContaining("timed out"),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("outside a request scope it sends in the background instead of throwing", async () => {
    scope.inRequest = false;
    expect(() => traceReply(ok)).not.toThrow();
    await vi.waitFor(() => expect(captureServerEvent).toHaveBeenCalledTimes(1));
  });
});
