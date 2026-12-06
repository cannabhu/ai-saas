import { describe, expect, it } from "vitest";
import type { WebhookEvent } from "@clerk/nextjs/webhooks";
import { planChangeFromEvent } from "../../lib/billing/plan-event";
import { subscriptionItemEvent } from "./helpers";

const ev = (...args: Parameters<typeof subscriptionItemEvent>) =>
  subscriptionItemEvent(...args) as unknown as WebhookEvent;

describe("planChangeFromEvent", () => {
  it("Pro item active → pro for the payer's user", () => {
    expect(planChangeFromEvent(ev("subscriptionItem.active"))).toEqual({
      clerkUserId: "user_a",
      plan: "pro",
    });
  });

  it("Pro item ended → free", () => {
    expect(planChangeFromEvent(ev("subscriptionItem.ended"))).toEqual({
      clerkUserId: "user_a",
      plan: "free",
    });
  });

  it.each([
    "subscriptionItem.canceled", // keeps Pro until the period ends
    "subscriptionItem.updated",
    "subscriptionItem.upcoming",
    "subscriptionItem.incomplete",
    "subscriptionItem.pastDue",
    "subscriptionItem.abandoned",
    "subscriptionItem.created",
  ])("ignores %s for the Pro plan", (type) => {
    expect(planChangeFromEvent(ev(type))).toBeNull();
  });

  it("ignores other plans, including the free default plan", () => {
    expect(planChangeFromEvent(ev("subscriptionItem.active", { slug: "free_user" }))).toBeNull();
    expect(planChangeFromEvent(ev("subscriptionItem.ended", { slug: "team" }))).toBeNull();
  });

  it("ignores an organization payer (no user_id)", () => {
    expect(
      planChangeFromEvent(ev("subscriptionItem.active", { userId: undefined, orgId: "org_1" })),
    ).toBeNull();
  });

  it("ignores other event types", () => {
    const user = { type: "user.created", object: "event", data: { id: "user_a" } };
    expect(planChangeFromEvent(user as unknown as WebhookEvent)).toBeNull();
    const sub = { type: "subscription.active", object: "event", data: { id: "csub_1" } };
    expect(planChangeFromEvent(sub as unknown as WebhookEvent)).toBeNull();
  });
});
