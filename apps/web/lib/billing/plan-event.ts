import type { Plan } from "@askwell/shared";
import type { WebhookEvent } from "@clerk/nextjs/webhooks";

/** The Clerk Billing plan slug that maps to our Pro plan. */
export const PRO_PLAN_SLUG = "pro";

/** What a verified webhook event means for one account's plan. */
export interface PlanChange {
  clerkUserId: string;
  plan: Plan;
}

/** A verified event that means one user's plan may have changed. */
export interface PlanTrigger {
  clerkUserId: string;
}

/**
 * Maps a verified Clerk webhook event to the user whose plan must be re-read, or
 * null to ignore it. Event names and payload from Clerk Billing's subscription item
 * events (clerk.com/docs/guides/development/webhooks/billing).
 *
 * The event is only a trigger: Clerk (Svix) doesn't guarantee delivery order, so a
 * late `ended` can arrive after a newer `active`. The caller reads the user's
 * current subscription from Clerk and writes that (see fetchCurrentPlan).
 *
 * - `subscriptionItem.active` / `subscriptionItem.ended` for the Pro plan → trigger.
 * - `subscriptionItem.canceled` is ignored on purpose: the payer keeps Pro until
 *   the paid period ends, when Clerk sends `ended`.
 * - Any other plan (including the free default plan), an organization payer,
 *   and every other event type → null.
 */
export function planTriggerFromEvent(event: WebhookEvent): PlanTrigger | null {
  if (event.type !== "subscriptionItem.active" && event.type !== "subscriptionItem.ended") {
    return null;
  }
  const { plan, payer } = event.data;
  if (plan?.slug !== PRO_PLAN_SLUG) return null;
  // Accounts are per user; an organization payer has no user_id.
  const clerkUserId = payer?.user_id;
  if (!clerkUserId) return null;
  return { clerkUserId };
}
