import type { NextRequest } from "next/server";
import { verifyWebhook, type WebhookEvent } from "@clerk/nextjs/webhooks";
import {
  ClerkBillingError,
  applyPlanChange,
  fetchCurrentPlan,
  planTriggerFromEvent,
} from "../../../../lib/billing";
import { PRODUCT_EVENTS } from "../../../../lib/posthog/events";
import { trackServerEvent } from "../../../../lib/posthog/track";
import { errorResponse } from "../../../../lib/projects/http";

/**
 * POST /api/clerk/webhook: keeps `accounts.plan` in sync with Clerk Billing.
 *
 * 1. The Svix signature is verified (CLERK_WEBHOOK_SIGNING_SECRET) before anything
 *    in the body is read. Missing or bad → 400, nothing written.
 * 2. Only Pro subscription item active/ended events count (see planTriggerFromEvent);
 *    everything else → 200 with no Clerk call.
 * 3. The event is only a trigger: Clerk doesn't guarantee delivery order, so the
 *    plan is read fresh from Clerk's Billing API and that is what's written.
 * 4. A failed Clerk read or write → 500, so Clerk retries. The write is idempotent.
 */
export async function POST(request: NextRequest): Promise<Response> {
  if (!process.env.CLERK_WEBHOOK_SIGNING_SECRET) {
    // Our misconfiguration, not a bad request: 500 so Clerk keeps retrying until it's set.
    console.error("[POST /api/clerk/webhook] CLERK_WEBHOOK_SIGNING_SECRET is not set");
    return errorResponse("internal", "Webhook is not configured.");
  }

  let event: WebhookEvent;
  try {
    event = await verifyWebhook(request, {
      signingSecret: process.env.CLERK_WEBHOOK_SIGNING_SECRET,
    });
  } catch {
    return errorResponse("validation_failed", "Invalid webhook signature.");
  }

  const trigger = planTriggerFromEvent(event);
  if (!trigger) return Response.json({ received: true });

  try {
    const plan = await fetchCurrentPlan(trigger.clerkUserId);
    const change = { clerkUserId: trigger.clerkUserId, plan };
    const { changed } = await applyPlanChange(change);
    if (changed && change.plan === "pro") {
      trackServerEvent(PRODUCT_EVENTS.upgraded, () => ({
        distinctId: change.clerkUserId,
        properties: { plan: "pro" },
      }));
    }
    return Response.json({ received: true });
  } catch (error) {
    if (error instanceof ClerkBillingError) {
      // Names only: Clerk's error can carry the subscription or user payload.
      const cause = error.cause instanceof Error ? error.cause.name : "";
      console.error("[POST /api/clerk/webhook] plan read failed", event.type, error.name, cause);
      return errorResponse("internal", "Could not read the plan. Clerk will retry.");
    }
    console.error(
      "[POST /api/clerk/webhook] plan sync failed",
      event.type,
      error instanceof Error ? `${error.name}: ${error.message}` : String(error),
      error instanceof Error && error.cause ? error.cause : "",
    );
    return errorResponse("internal", "Could not apply the event. Clerk will retry.");
  }
}
