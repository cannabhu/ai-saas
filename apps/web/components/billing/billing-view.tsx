"use client";

import { PricingTable, Show } from "@clerk/nextjs";
import { SubscriptionDetailsButton } from "@clerk/nextjs/experimental";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import type { Plan } from "@askwell/shared";
import { Button } from "../ui/button";
import { LoadingState } from "../ui/loading-state";
import { Panel } from "../ui/panel";
import { PLAN_NAMES, planSummary } from "./plan-copy";
import { usePlanRefresh } from "./use-plan-refresh";

export const BILLING_PATH = "/dashboard/billing";
/** Where Clerk's checkout "Continue" button sends the owner. */
export const AFTER_CHECKOUT_PATH = `${BILLING_PATH}?upgrade=pending`;

/** Monochrome, to match the dashboard (docs/project.md §13). */
const CLERK_APPEARANCE = {
  variables: { colorPrimary: "#0a0a0a", colorText: "#0a0a0a", borderRadius: "0.625rem" },
};

type BillingViewProps = {
  /** From `accounts.plan`, read on the server. */
  plan: Plan;
  /** True right after checkout (`?upgrade=pending`). */
  upgradePending: boolean;
};

export function BillingView({ plan, upgradePending }: BillingViewProps) {
  const router = useRouter();
  const waiting = upgradePending && plan !== "pro";
  const upgrade = usePlanRefresh(waiting);

  // Once the webhook has landed (or the owner was already Pro), drop the query.
  useEffect(() => {
    if (upgradePending && plan === "pro") router.replace(BILLING_PATH);
  }, [upgradePending, plan, router]);

  return (
    <div className="flex flex-col gap-6">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight">Billing</h1>
        <p className="text-sm text-muted">Your plan, upgrades and your subscription.</p>
      </div>

      <Panel as="section" aria-labelledby="current-plan" className="flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <p className="text-xs font-medium tracking-wide text-muted uppercase">Current plan</p>
            <h2 id="current-plan" className="text-xl font-semibold tracking-tight">
              {PLAN_NAMES[plan]}
            </h2>
            <p className="text-sm text-muted">{planSummary(plan)}</p>
          </div>
          <Show when="signed-in">
            <SubscriptionDetailsButton
              subscriptionDetailsProps={{ appearance: CLERK_APPEARANCE }}
              onSubscriptionCancel={() => router.refresh()}
            >
              <Button variant="secondary">Manage subscription</Button>
            </SubscriptionDetailsButton>
          </Show>
        </div>
        {plan === "free" ? (
          <p className="border-t border-border pt-4 text-sm">
            <span className="font-medium">Pro adds:</span> {planSummary("pro")}
          </p>
        ) : null}
      </Panel>

      {upgrade === "updating" ? (
        <LoadingState
          label="Updating your plan… Payment received; this usually takes a few seconds."
          className="py-8"
        />
      ) : null}
      {upgrade === "timed-out" ? (
        <Panel role="status" className="flex flex-wrap items-center justify-between gap-3 p-5">
          <p className="text-sm">
            Your payment went through, but your plan hasn&apos;t updated yet. Reload the page in a
            minute.
          </p>
          <Button variant="secondary" onClick={() => window.location.reload()}>
            Reload
          </Button>
        </Panel>
      ) : null}

      <section aria-labelledby="plans-heading" className="flex flex-col gap-3">
        <h2 id="plans-heading" className="text-lg font-semibold tracking-tight">
          Plans
        </h2>
        <PricingTable
          for="user"
          newSubscriptionRedirectUrl={AFTER_CHECKOUT_PATH}
          appearance={CLERK_APPEARANCE}
          checkoutProps={{ appearance: CLERK_APPEARANCE }}
          fallback={<LoadingState label="Loading plans…" />}
        />
      </section>
    </div>
  );
}
