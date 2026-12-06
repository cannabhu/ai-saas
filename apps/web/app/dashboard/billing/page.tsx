import { unstable_rethrow } from "next/navigation";
import type { Plan } from "@askwell/shared";
import { BillingView } from "../../../components/billing/billing-view";
import { ErrorState } from "../../../components/ui/error-state";
import { ensureAccount } from "../../../lib/accounts/ensure-account";

type Loaded = { ok: true; plan: Plan } | { ok: false };

/** The owner's plan from `accounts`, read on the server (owner client: RLS). Never from the client. */
async function load(): Promise<Loaded> {
  try {
    const account = await ensureAccount();
    return { ok: true, plan: account.plan };
  } catch (error) {
    unstable_rethrow(error); // Next's own signals (dynamic rendering, redirects) must pass through.
    console.error("Billing page: load failed", error);
    return { ok: false };
  }
}

type BillingPageProps = { searchParams?: Promise<{ upgrade?: string | string[] }> };

/** Billing: the current plan, Clerk's pricing table and "Manage subscription". */
export default async function BillingPage({ searchParams }: BillingPageProps) {
  const [loaded, params] = await Promise.all([load(), searchParams]);
  if (!loaded.ok) {
    return (
      <ErrorState
        title="We couldn't load your plan"
        description="Please reload the page. If it keeps happening, try again in a few minutes."
      />
    );
  }
  return <BillingView plan={loaded.plan} upgradePending={params?.upgrade === "pending"} />;
}
