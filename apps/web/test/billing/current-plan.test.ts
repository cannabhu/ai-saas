import { describe, expect, it, vi } from "vitest";
import { subscription } from "./helpers";

vi.mock("server-only", () => ({}));
const { planFromSubscription } = await import("../../lib/billing/current-plan");

describe("planFromSubscription", () => {
  it.each(["active", "canceled", "past_due"])("a Pro item that is %s → pro", (status) => {
    expect(planFromSubscription(subscription({ slug: "pro", status }))).toBe("pro");
  });

  it.each(["ended", "expired", "upcoming", "abandoned", "incomplete"])(
    "a Pro item that is %s → free",
    (status) => {
      expect(planFromSubscription(subscription({ slug: "pro", status }))).toBe("free");
    },
  );

  it("only the free default plan → free", () => {
    expect(planFromSubscription(subscription({ slug: "free_user", status: "active" }))).toBe(
      "free",
    );
  });

  it("downgrade scheduled: Pro canceled + free upcoming → still pro", () => {
    const sub = subscription(
      { slug: "pro", status: "canceled" },
      { slug: "free_user", status: "upcoming" },
    );
    expect(planFromSubscription(sub)).toBe("pro");
  });

  it("resubscribed: an old ended Pro item next to a new active one → pro", () => {
    const sub = subscription({ slug: "pro", status: "ended" }, { slug: "pro", status: "active" });
    expect(planFromSubscription(sub)).toBe("pro");
  });

  it("another plan active, or no subscription → free", () => {
    expect(planFromSubscription(subscription({ slug: "team", status: "active" }))).toBe("free");
    expect(planFromSubscription({ subscriptionItems: [{ status: "active", plan: null }] })).toBe(
      "free",
    );
    expect(planFromSubscription(null)).toBe("free");
  });
});
