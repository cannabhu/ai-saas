import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { vi } from "vitest";

/** A test signing secret in Clerk's (Svix / Standard Webhooks) format. */
export const TEST_SECRET = `whsec_${randomBytes(24).toString("base64")}`;

/**
 * A webhook request signed the way Clerk (Svix) signs it:
 * base64(HMAC-SHA256(secret, `${id}.${timestamp}.${body}`)), sent as `v1,<sig>`.
 */
export function signedRequest(
  payload: unknown,
  {
    secret = TEST_SECRET,
    id = `msg_${randomUUID()}`,
    timestamp = Math.floor(Date.now() / 1000),
  } = {},
): Request {
  const body = JSON.stringify(payload);
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const signature = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64");
  return new Request("https://app.example.com/api/clerk/webhook", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "svix-id": id,
      "svix-timestamp": String(timestamp),
      "svix-signature": `v1,${signature}`,
    },
    body,
  });
}

/** A Clerk Billing subscription item event (shape from @clerk/backend's BillingSubscriptionItemWebhookEventJSON). */
export function subscriptionItemEvent(
  type: string,
  opts: { slug?: string; userId?: string | undefined; orgId?: string } = {},
) {
  const slug = opts.slug ?? "pro";
  // `userId: undefined` means "no user" (an organization payer), not the default.
  const userId = "userId" in opts ? opts.userId : "user_a";
  const orgId = opts.orgId;
  return {
    type,
    object: "event",
    timestamp: Date.now(),
    instance_id: "ins_test",
    data: {
      id: `csubi_${randomUUID()}`,
      object: "commerce_subscription_item",
      status: type.split(".")[1],
      plan_period: "month",
      period_start: Date.now(),
      period_end: Date.now() + 30 * 24 * 3600 * 1000,
      plan: {
        id: `cplan_${slug}`,
        slug,
        name: slug === "pro" ? "Pro" : slug,
        is_default: slug === "free_user",
      },
      plan_id: `cplan_${slug}`,
      payer: {
        id: "cpayer_1",
        object: "commerce_payer",
        user_id: userId,
        organization_id: orgId,
        email: "owner@example.com",
      },
    },
  };
}

type Row = { clerk_user_id: string; plan: string; created_at: string };

/**
 * An in-memory `accounts` table behind the two supabase-js chains apply-plan uses:
 * `update().eq().neq().select()` and `upsert(…, { ignoreDuplicates }).select()`,
 * with Postgres semantics (update returns only changed rows; on-conflict-do-nothing
 * returns only inserted rows).
 */
export function fakeAccountsDb() {
  const rows = new Map<string, Row>();
  const writes: string[] = [];
  let failNext: { message: string } | null = null;
  /** Runs before each statement, e.g. to simulate another request creating the row. */
  let beforeStatement: ((n: number) => void) | null = null;
  let statements = 0;

  const run = <T>(fn: () => T) => {
    beforeStatement?.(statements++);
    if (failNext) {
      const error = failNext;
      failNext = null;
      return { data: null, error };
    }
    return { data: fn(), error: null };
  };

  const client = {
    from: vi.fn((table: string) => {
      if (table !== "accounts") throw new Error(`unexpected table ${table}`);
      return {
        update(values: { plan: string }) {
          const filters: [string, string, string][] = [];
          const chain = {
            eq(col: string, v: string) {
              filters.push(["eq", col, v]);
              return chain;
            },
            neq(col: string, v: string) {
              filters.push(["neq", col, v]);
              return chain;
            },
            select: async () =>
              run(() => {
                writes.push("update");
                const changed: Pick<Row, "clerk_user_id">[] = [];
                for (const row of rows.values()) {
                  const ok = filters.every(([op, col, v]) =>
                    op === "eq" ? row[col as keyof Row] === v : row[col as keyof Row] !== v,
                  );
                  if (ok) {
                    row.plan = values.plan;
                    changed.push({ clerk_user_id: row.clerk_user_id });
                  }
                }
                return changed;
              }),
          };
          return chain;
        },
        upsert(
          values: { clerk_user_id: string; plan: string },
          options: { ignoreDuplicates?: boolean },
        ) {
          return {
            select: async () =>
              run(() => {
                writes.push("insert");
                if (!options.ignoreDuplicates)
                  throw new Error("apply-plan must not overwrite on conflict");
                if (rows.has(values.clerk_user_id)) return [];
                rows.set(values.clerk_user_id, { ...values, created_at: "now" });
                return [{ clerk_user_id: values.clerk_user_id }];
              }),
          };
        },
      };
    }),
  };

  return {
    client,
    rows,
    writes,
    failNextWith(message: string) {
      failNext = { message };
    },
    onStatement(fn: ((n: number) => void) | null) {
      beforeStatement = fn;
      statements = 0;
    },
  };
}

/** A Clerk subscription as getUserBillingSubscription returns it (the fields we read). */
export function subscription(...items: { slug: string; status: string }[]) {
  return {
    subscriptionItems: items.map(({ slug, status }) => ({ status, plan: { slug } })),
  };
}
/** Clerk's view of a user on Pro: an active Pro item. */
export const proSub = () => subscription({ slug: "pro", status: "active" });
/** Clerk's view of a user on the free default plan. */
export const freeSub = () => subscription({ slug: "free_user", status: "active" });
