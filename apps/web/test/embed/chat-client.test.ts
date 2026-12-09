// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { apiError, type WidgetChatInput } from "@askwell/shared";
import { ChatError, getReply, postChat, RESEND_DELAY_MS } from "../../components/embed/chat-client";
import { friendlyError, FRIENDLY_ERRORS } from "../../components/embed/friendly-errors";

const INPUT: WidgetChatInput = {
  key: "pk_test12345678",
  visitorId: "visitor_12345678",
  conversationId: "0b1f7f3e-1a2b-4c3d-8e9f-0a1b2c3d4e5f",
  message: "hi",
  clientMessageId: "7d3a9c1e-2b4f-4a6d-8c0e-1f2a3b4c5d6e",
};

/** getReply with an injected fetch and no resend delay. */
const reply = (input: WidgetChatInput, fetchImpl: unknown) =>
  getReply(input, { fetchImpl: fetchImpl as typeof fetch, resendDelayMs: 0 });
const sentBody = (fetchImpl: { mock: { calls: unknown[][] } }, i: number) =>
  JSON.parse(String((fetchImpl.mock.calls[i]?.[1] as RequestInit).body)) as WidgetChatInput;

function err(code: Parameters<typeof apiError>[0]) {
  const { status, body } = apiError(code, "x");
  return Response.json(body, { status });
}

describe("postChat", () => {
  it("POSTs the shared input shape as JSON and returns the reply", async () => {
    const fetchImpl = vi.fn(async () =>
      Response.json({ conversationId: "c1", reply: "ok", extra: 1 }),
    );
    const res = await postChat(INPUT, fetchImpl as unknown as typeof fetch);
    expect(res).toEqual({ conversationId: "c1", reply: "ok" });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/widget/chat");
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("content-type")).toBe("application/json");
    expect(JSON.parse(String(init.body))).toEqual(INPUT);
  });

  it.each([
    ["rate_limited", "rate_limited"],
    ["quota_exceeded", "quota_exceeded"],
    ["message_blocked", "message_blocked"],
    ["not_found", "not_found"],
    ["validation_failed", "failed"],
  ] as const)("maps %s to %s (not a network failure)", async (code, failure) => {
    const fetchImpl = vi.fn(async () => err(code));
    await expect(postChat(INPUT, fetchImpl as unknown as typeof fetch)).rejects.toEqual(
      new ChatError(failure),
    );
  });

  it("a 5xx is failed and a network failure", async () => {
    const fetchImpl = vi.fn(async () => err("internal"));
    await expect(postChat(INPUT, fetchImpl as unknown as typeof fetch)).rejects.toEqual(
      new ChatError("failed", true),
    );
  });

  it.each([
    ["a network error", () => Promise.reject(new TypeError("Failed to fetch"))],
    ["a non-JSON 502", async () => new Response("<html>Bad gateway</html>", { status: 502 })],
    ["a 200 with the wrong shape", async () => Response.json({ reply: 1 })],
  ])("%s is a generic failure", async (_name, impl) => {
    await expect(postChat(INPUT, vi.fn(impl) as unknown as typeof fetch)).rejects.toMatchObject({
      failure: "failed",
    });
  });
});

describe("getReply", () => {
  it("retries once without the conversationId after a 404", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(err("not_found"))
      .mockResolvedValueOnce(Response.json({ conversationId: "new", reply: "ok" }));
    const res = await reply(INPUT, fetchImpl);
    expect(res.conversationId).toBe("new");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String(fetchImpl.mock.calls[1]?.[1].body)).conversationId).toBeUndefined();
  });

  it("doesn't retry a 404 when no conversationId was sent", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(err("not_found"));
    await expect(reply({ ...INPUT, conversationId: undefined }, fetchImpl)).rejects.toBeInstanceOf(
      ChatError,
    );
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("doesn't retry other errors", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(err("rate_limited"));
    await expect(reply(INPUT, fetchImpl)).rejects.toMatchObject({ failure: "rate_limited" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("the 404 retry keeps the same clientMessageId", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(err("not_found"))
      .mockResolvedValueOnce(Response.json({ conversationId: "new", reply: "ok" }));
    await reply(INPUT, fetchImpl);
    expect(sentBody(fetchImpl, 1).clientMessageId).toBe(INPUT.clientMessageId);
  });
});

describe("getReply: one automatic resend on a network failure", () => {
  it.each([
    ["fetch throws", () => Promise.reject(new TypeError("Failed to fetch"))],
    ["a 502 HTML page", async () => new Response("<html>Bad gateway</html>", { status: 502 })],
    ["a 500 internal error", async () => err("internal")],
    ["a 503", async () => new Response(null, { status: 503 })],
  ])("%s → resent once with the same clientMessageId and body", async (_name, fail) => {
    const fetchImpl = vi
      .fn()
      .mockImplementationOnce(fail)
      .mockResolvedValueOnce(Response.json({ conversationId: "c1", reply: "ok" }));
    expect(await reply(INPUT, fetchImpl)).toEqual({ conversationId: "c1", reply: "ok" });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(sentBody(fetchImpl, 0)).toEqual(INPUT);
    expect(sentBody(fetchImpl, 1)).toEqual(INPUT);
  });

  it("only once: a second network failure rejects with failed", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(reply(INPUT, fetchImpl)).rejects.toMatchObject({ failure: "failed" });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["rate_limited"],
    ["quota_exceeded"],
    ["message_blocked"],
    ["validation_failed"],
  ] as const)("a 4xx %s is never resent", async (code) => {
    const fetchImpl = vi.fn().mockResolvedValue(err(code));
    await expect(reply(INPUT, fetchImpl)).rejects.toBeInstanceOf(ChatError);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("a 200 with the wrong shape is not resent", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(Response.json({ reply: 1 }));
    await expect(reply(INPUT, fetchImpl)).rejects.toMatchObject({ failure: "failed" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("a stale conversation then a network blip: both recovered, same clientMessageId", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(err("not_found"))
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(Response.json({ conversationId: "new", reply: "ok" }));
    expect((await reply(INPUT, fetchImpl)).conversationId).toBe("new");
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(new Set([0, 1, 2].map((i) => sentBody(fetchImpl, i).clientMessageId))).toEqual(
      new Set([INPUT.clientMessageId]),
    );
  });

  it("waits before the resend by default", async () => {
    vi.useFakeTimers();
    try {
      const fetchImpl = vi
        .fn()
        .mockRejectedValueOnce(new TypeError("Failed to fetch"))
        .mockResolvedValueOnce(Response.json({ conversationId: "c1", reply: "ok" }));
      const pending = getReply(INPUT, { fetchImpl: fetchImpl as unknown as typeof fetch });
      await vi.advanceTimersByTimeAsync(RESEND_DELAY_MS - 1);
      expect(fetchImpl).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      await expect(pending).resolves.toMatchObject({ reply: "ok" });
      expect(fetchImpl).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("friendlyError", () => {
  it("has the agreed wording", () => {
    expect(friendlyError("rate_limited")).toBe(
      "You're sending messages too fast. Try again in a minute.",
    );
    expect(friendlyError("quota_exceeded")).toBe("This chat has reached its monthly limit.");
    expect(friendlyError("message_blocked")).toBe("Sorry, I can't help with that.");
    expect(friendlyError("failed")).toBe("Something went wrong. Try again.");
    expect(friendlyError("not_found")).toBe(FRIENDLY_ERRORS.failed);
    expect(friendlyError(null)).toBe(FRIENDLY_ERRORS.failed);
  });
});
