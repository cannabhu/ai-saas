import "server-only";
import { auth } from "@clerk/nextjs/server";
import { PLANS, type Plan } from "@askwell/shared";
import { PRODUCT_EVENTS } from "../posthog/events";
import { trackServerEvent } from "../posthog/track";
import { createOwnerClient, createServiceClient, NotSignedInError } from "../supabase";

export interface Account {
  clerkUserId: string;
  plan: Plan;
  createdAt: string;
}

/** The account read or write failed. The message is for logs, never for the page. */
export class AccountError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "AccountError";
  }
}

const COLUMNS = "clerk_user_id, plan, created_at";

type AccountRow = { clerk_user_id: string; plan: string; created_at: string };

function toAccount(row: AccountRow): Account {
  if (!(PLANS as readonly string[]).includes(row.plan)) {
    throw new AccountError(`Unknown plan "${row.plan}" on account ${row.clerk_user_id}.`);
  }
  return { clerkUserId: row.clerk_user_id, plan: row.plan as Plan, createdAt: row.created_at };
}

/**
 * Returns the signed-in owner's account, creating it on Free the first time.
 *
 * - The user ID comes only from Clerk's `auth()` on the server.
 * - Reads go through the owner client, so RLS scopes them to this owner.
 * - The service client is used only for the insert (owners can't write `accounts`),
 *   with `on conflict do nothing`: two tabs at once can't fail or duplicate,
 *   and an existing row's plan is never touched.
 *
 * Sends `signed_up` only when this call's insert created the row: a later
 * load, or a second tab that lost the race, inserts nothing and sends nothing.
 *
 * Throws `NotSignedInError` when signed out (before any database call) and
 * `AccountError` when a read or the insert fails.
 */
export async function ensureAccount(): Promise<Account> {
  const { userId } = await auth();
  if (!userId) throw new NotSignedInError();

  const owner = await createOwnerClient();
  const readOwn = async () => {
    const { data, error } = await owner
      .from("accounts")
      .select(COLUMNS)
      .eq("clerk_user_id", userId)
      .maybeSingle();
    if (error) throw new AccountError("Could not read the account.", { cause: error });
    return data;
  };

  const existing = await readOwn();
  if (existing) return toAccount(existing);

  // With ignoreDuplicates, `select` returns only rows this call inserted.
  const { data: inserted, error: insertError } = await createServiceClient()
    .from("accounts")
    .upsert(
      { clerk_user_id: userId, plan: "free" },
      { onConflict: "clerk_user_id", ignoreDuplicates: true },
    )
    .select("clerk_user_id");
  if (insertError) throw new AccountError("Could not create the account.", { cause: insertError });
  if (inserted && inserted.length > 0) {
    trackServerEvent(PRODUCT_EVENTS.signedUp, () => ({ distinctId: userId, properties: {} }));
  }

  const created = await readOwn();
  if (!created) throw new AccountError("The account was not readable after it was created.");
  return toAccount(created);
}
