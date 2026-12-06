import "server-only";
import type { Plan } from "@askwell/shared";
import { createServiceClient } from "../supabase";
import type { PlanChange } from "./plan-event";

/** The accounts write failed. The message is for logs only. */
export class PlanSyncError extends Error {
  constructor(options?: { cause?: unknown }) {
    super("Could not update the account's plan.", options);
    this.name = "PlanSyncError";
  }
}

export interface PlanSyncResult {
  /** True when this call moved the account to `plan` (it was another plan, or missing). */
  changed: boolean;
}

type Db = ReturnType<typeof createServiceClient>;

/** Sets the plan only where it differs; true if a row changed. */
async function updateIfDifferent(db: Db, clerkUserId: string, plan: Plan): Promise<boolean> {
  const { data, error } = await db
    .from("accounts")
    .update({ plan })
    .eq("clerk_user_id", clerkUserId)
    .neq("plan", plan)
    .select("clerk_user_id");
  if (error) throw new PlanSyncError({ cause: error });
  return data.length > 0;
}

/**
 * Writes the plan with the service client (owners can't write `accounts`; the
 * webhook's signature is the authority here). Idempotent: Clerk retries, and the
 * same change twice leaves the same row and reports `changed` only the first time.
 *
 * The row may not exist yet (the webhook can beat the owner's first dashboard
 * load), so: update if different → else insert, doing nothing on conflict → if
 * the row appeared in between (ensureAccount created it as free), update again.
 * Each step is one statement, so concurrent deliveries can't both report a change.
 */
export async function applyPlanChange({ clerkUserId, plan }: PlanChange): Promise<PlanSyncResult> {
  const db = createServiceClient();

  if (await updateIfDifferent(db, clerkUserId, plan)) return { changed: true };

  const { data: inserted, error } = await db
    .from("accounts")
    .upsert(
      { clerk_user_id: clerkUserId, plan },
      { onConflict: "clerk_user_id", ignoreDuplicates: true },
    )
    .select("clerk_user_id");
  if (error) throw new PlanSyncError({ cause: error });
  if (inserted.length > 0) return { changed: true };

  // The row exists: it already had this plan, or it was created between the two steps.
  return { changed: await updateIfDifferent(db, clerkUserId, plan) };
}
