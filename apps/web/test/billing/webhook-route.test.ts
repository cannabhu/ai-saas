// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";
import { fakeAccountsDb, signedRequest, subscriptionItemEvent, TEST_SECRET } from "./helpers";

const db = fakeAccountsDb();
const trackServerEvent = vi.hoisted(() => vi.fn());

vi.mock("server-only", () => ({}));
vi.mock("../../lib/supabase", () => ({ createServiceClient: () => db.client }));
vi.mock("../../lib/posthog/track", () => ({ trackServerEvent }));

const { POST } = await import("../../app/api/clerk/webhook/route");

const post = (request: Request) => POST(request as unknown as NextRequest);
const send = (type: string, opts?: Parameters<typeof subscriptionItemEvent>[1]) =>
  post(signedRequest(subscriptionItemEvent(type, opts)));
const plan = (user = "user_a") => db.rows.get(user)?.plan;

beforeEach(() => {
  vi.stubEnv("CLERK_WEBHOOK_SIGNING_SECRET", TEST_SECRET);
  vi.spyOn(console, "error").mockImplementation(() => {});
  db.rows.clear();
  db.writes.length = 0;
  db.onStatement(null);
  trackServerEvent.mockClear();
});
afterEach(() => vi.unstubAllEnvs());

/** The `upgraded` payload the route queued. */
const upgradedCalls = () =>
  trackServerEvent.mock.calls.map(([event, resolve]) => [event, (resolve as () => unknown)()]);

describe("POST /api/clerk/webhook: signature", () => {
  it("rejects a bad signature with 400 and writes nothing", async () => {
    const res = await post(
      signedRequest(subscriptionItemEvent("subscriptionItem.active"), {
        secret: `whsec_${Buffer.from("another secret, 24 bytes!").toString("base64")}`,
      }),
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: { code: "validation_failed", message: "Invalid webhook signature." },
    });
    expect(db.client.from).not.toHaveBeenCalled();
    expect(db.writes).toEqual([]);
  });

  it("rejects missing signature headers with 400", async () => {
    const res = await post(
      new Request("https://app.example.com/api/clerk/webhook", {
        method: "POST",
        body: JSON.stringify(subscriptionItemEvent("subscriptionItem.active")),
      }),
    );
    expect(res.status).toBe(400);
    expect(db.writes).toEqual([]);
  });

  it("rejects a tampered body with 400", async () => {
    const good = signedRequest(
      subscriptionItemEvent("subscriptionItem.active", { userId: "user_a" }),
    );
    const tampered = new Request(good.url, {
      method: "POST",
      headers: good.headers,
      body: JSON.stringify(
        subscriptionItemEvent("subscriptionItem.active", { userId: "user_evil" }),
      ),
    });
    expect((await post(tampered)).status).toBe(400);
    expect(db.writes).toEqual([]);
  });

  it("rejects a stale timestamp (replay) with 400", async () => {
    const old = Math.floor(Date.now() / 1000) - 60 * 60;
    const res = await post(
      signedRequest(subscriptionItemEvent("subscriptionItem.active"), { timestamp: old }),
    );
    expect(res.status).toBe(400);
    expect(db.writes).toEqual([]);
  });

  it("returns 500 (Clerk retries) when the signing secret isn't configured", async () => {
    vi.stubEnv("CLERK_WEBHOOK_SIGNING_SECRET", "");
    const res = await send("subscriptionItem.active");
    expect(res.status).toBe(500);
    expect(db.writes).toEqual([]);
  });
});

describe("POST /api/clerk/webhook: plan sync", () => {
  it("Pro item active → plan pro", async () => {
    db.rows.set("user_a", { clerk_user_id: "user_a", plan: "free", created_at: "x" });
    const res = await send("subscriptionItem.active");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ received: true });
    expect(plan()).toBe("pro");
  });

  it("Pro item ended → plan free", async () => {
    db.rows.set("user_a", { clerk_user_id: "user_a", plan: "pro", created_at: "x" });
    expect((await send("subscriptionItem.ended")).status).toBe(200);
    expect(plan()).toBe("free");
  });

  it("a cancel event alone keeps pro", async () => {
    db.rows.set("user_a", { clerk_user_id: "user_a", plan: "pro", created_at: "x" });
    expect((await send("subscriptionItem.canceled")).status).toBe(200);
    expect(plan()).toBe("pro");
    expect(db.writes).toEqual([]);
  });

  it("another plan's event → 200, no change", async () => {
    db.rows.set("user_a", { clerk_user_id: "user_a", plan: "free", created_at: "x" });
    expect((await send("subscriptionItem.active", { slug: "team" })).status).toBe(200);
    expect((await send("subscriptionItem.ended", { slug: "free_user" })).status).toBe(200);
    expect(plan()).toBe("free");
    expect(db.writes).toEqual([]);
  });

  it("an unknown event type → 200, no change", async () => {
    const res = await post(
      signedRequest({ type: "user.updated", object: "event", data: { id: "user_a" } }),
    );
    expect(res.status).toBe(200);
    expect(db.writes).toEqual([]);
  });

  it("the same event twice → the same row, and the second call changes nothing", async () => {
    db.rows.set("user_a", { clerk_user_id: "user_a", plan: "free", created_at: "x" });
    const payload = subscriptionItemEvent("subscriptionItem.active");
    const id = "msg_retry_1";
    expect((await post(signedRequest(payload, { id }))).status).toBe(200);
    const after1 = { ...db.rows.get("user_a") };
    expect((await post(signedRequest(payload, { id }))).status).toBe(200);
    expect(db.rows.get("user_a")).toEqual(after1);
    expect(db.rows.size).toBe(1);
    expect(trackServerEvent).toHaveBeenCalledTimes(1);
  });

  it("a missing account row is created with the right plan", async () => {
    expect((await send("subscriptionItem.active", { userId: "user_new" })).status).toBe(200);
    expect(db.rows.get("user_new")).toMatchObject({ clerk_user_id: "user_new", plan: "pro" });

    expect((await send("subscriptionItem.ended", { userId: "user_new2" })).status).toBe(200);
    expect(db.rows.get("user_new2")).toMatchObject({ plan: "free" });
  });

  it("still upgrades when the row appears between the update and the insert", async () => {
    // Another request (the owner's first dashboard load) creates the row as free
    // right after our first update found nothing.
    db.onStatement((n) => {
      if (n === 1)
        db.rows.set("user_a", { clerk_user_id: "user_a", plan: "free", created_at: "x" });
    });
    expect((await send("subscriptionItem.active")).status).toBe(200);
    expect(plan()).toBe("pro");
    expect(trackServerEvent).toHaveBeenCalledTimes(1);
  });

  it("a database error → 500 so Clerk retries, and no event", async () => {
    db.failNextWith("connection reset");
    const res = await send("subscriptionItem.active");
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("connection reset");
    expect(trackServerEvent).not.toHaveBeenCalled();
  });
});

describe("POST /api/clerk/webhook: upgraded event", () => {
  it("free → pro sends `upgraded` once, for the Clerk user, with plan pro", async () => {
    db.rows.set("user_a", { clerk_user_id: "user_a", plan: "free", created_at: "x" });
    await send("subscriptionItem.active");
    expect(upgradedCalls()).toEqual([
      ["upgraded", { distinctId: "user_a", properties: { plan: "pro" } }],
    ]);
  });

  it("missing row → pro counts as an upgrade (a new account starts on free)", async () => {
    await send("subscriptionItem.active", { userId: "user_new" });
    expect(upgradedCalls()).toEqual([
      ["upgraded", { distinctId: "user_new", properties: { plan: "pro" } }],
    ]);
  });

  it("pro → pro sends nothing", async () => {
    db.rows.set("user_a", { clerk_user_id: "user_a", plan: "pro", created_at: "x" });
    await send("subscriptionItem.active");
    expect(trackServerEvent).not.toHaveBeenCalled();
  });

  it("pro → free sends nothing", async () => {
    db.rows.set("user_a", { clerk_user_id: "user_a", plan: "pro", created_at: "x" });
    await send("subscriptionItem.ended");
    expect(trackServerEvent).not.toHaveBeenCalled();
  });
});
