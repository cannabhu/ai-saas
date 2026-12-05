// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { apiError, type WidgetChatInput } from "@askwell/shared";
import { ChatError, getReply, postChat } from "../../components/embed/chat-client";
import { friendlyError, FRIENDLY_ERRORS } from "../../components/embed/friendly-errors";

const INPUT: WidgetChatInput = {
  key: "pk_test12345678",
  visitorId: "visitor_12345678",
  conversationId: "0b1f7f3e-1a2b-4c3d-8e9f-0a1b2c3d4e5f",
  message: "hi",
};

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
    ["internal", "failed"],
  ] as const)("maps %s to %s", async (code, failure) => {
    const fetchImpl = vi.fn(async () => err(code));
    await expect(postChat(INPUT, fetchImpl as unknown as typeof fetch)).rejects.toEqual(
      new ChatError(failure),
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
    const res = await getReply(INPUT, fetchImpl);
    expect(res.conversationId).toBe("new");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String(fetchImpl.mock.calls[1]?.[1].body)).conversationId).toBeUndefined();
  });

  it("doesn't retry a 404 when no conversationId was sent", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(err("not_found"));
    await expect(
      getReply({ ...INPUT, conversationId: undefined }, fetchImpl),
    ).rejects.toBeInstanceOf(ChatError);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("doesn't retry other errors", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(err("rate_limited"));
    await expect(getReply(INPUT, fetchImpl)).rejects.toMatchObject({ failure: "rate_limited" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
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
