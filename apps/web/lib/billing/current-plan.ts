import "server-only";
import type { Plan } from "@askwell/shared";
import { clerkClient } from "@clerk/nextjs/server";
import { isClerkAPIResponseError } from "@clerk/nextjs/errors";
import { PRO_PLAN_SLUG } from "./plan-event";

/** Reading the subscription from Clerk failed. The message is for logs only. */
export class ClerkBillingError extends Error {
  constructor(options?: { cause?: unknown }) {
    super("Could not read the user's subscription from Clerk.", options);
    this.name = "ClerkBillingError";
  }
}

/**
 * Subscription item statuses that still grant the plan's features.
 * - `active`: paid, or in a free trial.
 * - `canceled`: Clerk docs: "The payer retains Plan features until the end of the
 *   current billing period"; the item moves to `ended` then.
 * - `past_due`: a renewal charge failed. Clerk's docs don't say whether access
 *   stays; we keep Pro until Clerk ends the item, as the webhook did before.
 * Not counted: `upcoming` (starts next period), `ended`, `expired`, `abandoned`,
 * `incomplete`.
 */
const PRO_ACCESS_STATUSES: ReadonlySet<string> = new Set(["active", "canceled", "past_due"]);

/** The subscription fields the plan depends on (a subset of Clerk's BillingSubscription). */
export interface SubscriptionSnapshot {
  subscriptionItems: { status: string; plan: { slug: string } | null }[];
}

/** pro when an item on the Pro plan still grants access, else free. */
export function planFromSubscription(subscription: SubscriptionSnapshot | null): Plan {
  const hasPro = subscription?.subscriptionItems.some(
    (item) => item.plan?.slug === PRO_PLAN_SLUG && PRO_ACCESS_STATUSES.has(item.status),
  );
  return hasPro ? "pro" : "free";
}

/**
 * The user's current plan, read from Clerk's Billing API. Every user has a
 * subscription (the free default plan at least). A 404 (e.g. the user was deleted)
 * means no Pro. Any other failure throws ClerkBillingError, so the webhook returns
 * 500 and Clerk retries.
 */
export async function fetchCurrentPlan(clerkUserId: string): Promise<Plan> {
  let subscription: SubscriptionSnapshot | null;
  try {
    const client = await clerkClient();
    subscription = await client.billing.getUserBillingSubscription(clerkUserId);
  } catch (error) {
    if (isClerkAPIResponseError(error) && error.status === 404) subscription = null;
    else throw new ClerkBillingError({ cause: error });
  }
  return planFromSubscription(subscription);
}
