// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const PROJECT = { id: "p1", ownerId: "user_owner", plan: "free", monthlyLimit: 100 };
const NEW_CONV = "c0000000-0000-4000-8000-000000000002";
const CONV = "c0000000-0000-4000-8000-000000000001";
const KEY = `pk_${"a".repeat(64)}`;
const VISITOR = "v0000000-0000-4000-8000-000000000003";
const MESSAGE = "Do you ship to Canada?";
const REPLY = "We ship to Canada in 5 days.";

const traceReply = vi.fn();
const answer = vi.fn();
const captureServerEvent = vi.fn<(input: unknown) => Promise<void>>(async () => {});
vi.mock("../../lib/posthog/server", () => ({ captureServerEvent }));
vi.mock("next/server", () => ({
  after: () => {
    throw new Error("`after` was called outside a request scope");
  },
}));
vi.mock("server-only", () => ({}));
vi.mock("../../lib/chat/trace", () => ({ traceReply }));
vi.mock("../../lib/chat/answer", () => ({ answer }));
vi.mock("../../lib/posthog/track", () => ({ trackServerEvent: vi.fn() }));
vi.mock("../../lib/arcjet", () => ({ protectChat: async () => ({ allowed: true }) }));
vi.mock("../../lib/openai", () => ({
  embedText: async () => [0.1],
  getChatModel: () => "gpt-4o-mini",
}));
vi.mock("../../lib/supabase", () => ({ createServiceClient: () => ({}) }));
vi.mock("../../lib/chat/data", () => ({
  findProjectByKey: async () => PROJECT,
  conversationBelongs: async () => true,
  consumeMessage: async () => true,
  matchChunks: async () => [],
  readHistory: async () => [],
  countOwnerConversations: async () => 1,
  saveChatTurn: async (_db: unknown, turn: { conversationId?: string }) =>
    turn.conversationId ?? NEW_CONV,
}));

const { handleChat } = await import("../../lib/chat/handle-chat");
const chat = (extra: Record<string, unknown> = {}) =>
  handleChat(new Request("https://app.test/api/widget/chat", { method: "POST" }), {
    key: KEY,
    visitorId: VISITOR,
    message: MESSAGE,
    ...extra,
  });

beforeEach(() => {
  vi.clearAllMocks();
  answer.mockResolvedValue({
    reply: REPLY,
    model: "gpt-4o-mini-2024-07-18",
    inputTokens: 900,
    outputTokens: 40,
  });
});

describe("handleChat: AI trace", () => {
  it("traces each reply once, under the new conversation, as the project's owner", async () => {
    const outcome = await chat();
    expect(outcome).toEqual({ ok: true, body: { conversationId: NEW_CONV, reply: REPLY } });
    expect(traceReply).toHaveBeenCalledTimes(1);
    expect(traceReply).toHaveBeenCalledWith({
      conversationId: NEW_CONV,
      projectId: "p1",
      ownerId: "user_owner",
      model: "gpt-4o-mini-2024-07-18",
      latencyMs: expect.any(Number),
      ok: true,
      inputTokens: 900,
      outputTokens: 40,
    });
  });

  it("uses the existing conversation id for a follow-up message", async () => {
    await chat({ conversationId: CONV });
    expect(traceReply).toHaveBeenCalledWith(expect.objectContaining({ conversationId: CONV }));
  });

  it("passes no message or reply text to the trace", async () => {
    await chat();
    const sent = JSON.stringify(traceReply.mock.calls);
    expect(sent).not.toContain("Canada");
  });

  it("a model error is traced with an error flag, and the error still reaches the route", async () => {
    const error = Object.assign(new Error("rate limited"), { status: 429 });
    answer.mockRejectedValueOnce(error);
    await expect(chat({ conversationId: CONV })).rejects.toBe(error);
    expect(traceReply).toHaveBeenCalledTimes(1);
    expect(traceReply).toHaveBeenCalledWith(
      expect.objectContaining({
        ok: false,
        error,
        conversationId: CONV,
        model: "gpt-4o-mini",
        ownerId: "user_owner",
      }),
    );
  });

  it("a tracing failure doesn't fail the reply", async () => {
    // The real traceReply, with PostHog rejecting and no request scope for after().
    const real =
      await vi.importActual<typeof import("../../lib/chat/trace")>("../../lib/chat/trace");
    traceReply.mockImplementationOnce(real.traceReply);
    captureServerEvent.mockRejectedValueOnce(new Error("posthog down"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(chat()).resolves.toEqual({
      ok: true,
      body: { conversationId: NEW_CONV, reply: REPLY },
    });
    await vi.waitFor(() =>
      expect(log).toHaveBeenCalledWith("PostHog: AI trace failed", "posthog down"),
    );
    log.mockRestore();
  });
});
