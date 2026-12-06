// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = { clerk_user_id: string; plan: string; created_at: string };

const auth = vi.fn<() => Promise<{ userId: string | null }>>();

/** Owner client fake: the rows RLS lets this owner see, and a spy per call. */
const ownerRows: Row[] = [];
const ownerEq = vi.fn();
const ownerFrom = vi.fn((table: string) => ({
  select: (columns: string) => ({
    eq: (column: string, value: string) => {
      ownerEq(table, columns, column, value);
      return {
        maybeSingle: async () => ({
          data: ownerRows.find((r) => r.clerk_user_id === value) ?? null,
          error: ownerReadError.value,
        }),
      };
    },
  }),
}));
const ownerReadError = { value: null as null | { message: string } };
const createOwnerClient = vi.fn(async () => ({ from: ownerFrom }));

/**
 * Service client fake: records upserts and applies them like `on conflict do
 * nothing`; `.select()` returns only the rows this call inserted.
 */
const upsert = vi.fn((...[row]: [{ clerk_user_id: string; plan: string }, unknown]) => ({
  select: async () => {
    if (insertError.value) return { data: null, error: insertError.value };
    if (raceWinner.value) {
      ownerRows.push({ ...row, created_at: "2026-12-05T00:00:00Z" });
      return { data: [], error: null };
    }
    if (ownerRows.some((r) => r.clerk_user_id === row.clerk_user_id))
      return { data: [], error: null };
    ownerRows.push({ ...row, created_at: "2026-12-05T00:00:00Z" });
    return { data: [{ clerk_user_id: row.clerk_user_id }], error: null };
  },
}));
/** Another tab inserted the row between our read and our insert. */
const raceWinner = { value: false };
const insertError = { value: null as null | { message: string } };
const serviceFrom = vi.fn(() => ({ upsert }));
const createServiceClient = vi.fn(() => ({ from: serviceFrom }));

const trackServerEvent = vi.fn();
vi.mock("../../lib/posthog/track", () => ({ trackServerEvent }));
vi.mock("server-only", () => ({}));
vi.mock("@clerk/nextjs/server", () => ({ auth }));
vi.mock("../../lib/supabase", async () => {
  const errors = await vi.importActual<typeof import("../../lib/supabase/errors")>(
    "../../lib/supabase/errors",
  );
  return { ...errors, createOwnerClient, createServiceClient };
});

const { ensureAccount, AccountError } = await import("../../lib/accounts/ensure-account");
const { NotSignedInError } = await import("../../lib/supabase/errors");

beforeEach(() => {
  vi.clearAllMocks();
  ownerRows.length = 0;
  ownerReadError.value = null;
  insertError.value = null;
  raceWinner.value = false;
  auth.mockResolvedValue({ userId: "user_new" });
});

describe("ensureAccount", () => {
  it("no row: inserts one Free row with the service client and returns it", async () => {
    const account = await ensureAccount();

    expect(upsert).toHaveBeenCalledTimes(1);
    expect(serviceFrom).toHaveBeenCalledWith("accounts");
    expect(upsert).toHaveBeenCalledWith(
      { clerk_user_id: "user_new", plan: "free" },
      { onConflict: "clerk_user_id", ignoreDuplicates: true },
    );
    expect(account).toEqual({
      clerkUserId: "user_new",
      plan: "free",
      createdAt: "2026-12-05T00:00:00Z",
    });
  });

  it.each(["free", "pro"])("existing %s row: no write, plan unchanged", async (plan) => {
    ownerRows.push({ clerk_user_id: "user_new", plan, created_at: "2026-01-01T00:00:00Z" });

    const account = await ensureAccount();

    expect(createServiceClient).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
    expect(account.plan).toBe(plan);
  });

  it("signed out: throws NotSignedInError with no database call", async () => {
    auth.mockResolvedValue({ userId: null });

    await expect(ensureAccount()).rejects.toBeInstanceOf(NotSignedInError);
    expect(createOwnerClient).not.toHaveBeenCalled();
    expect(createServiceClient).not.toHaveBeenCalled();
  });

  it("reads only through the owner client, for the Clerk user ID", async () => {
    await ensureAccount();
    expect(ownerFrom).toHaveBeenCalledWith("accounts");
    for (const call of ownerEq.mock.calls) {
      expect(call).toEqual(["accounts", expect.any(String), "clerk_user_id", "user_new"]);
    }
    expect(serviceFrom).toHaveBeenCalledTimes(1);
  });

  it("two first loads at once: both succeed, one row", async () => {
    const [a, b] = await Promise.all([ensureAccount(), ensureAccount()]);
    expect(a.plan).toBe("free");
    expect(b.plan).toBe("free");
    expect(ownerRows).toHaveLength(1);
  });

  it("a failed read or insert throws AccountError", async () => {
    ownerReadError.value = { message: "boom" };
    await expect(ensureAccount()).rejects.toBeInstanceOf(AccountError);

    ownerReadError.value = null;
    insertError.value = { message: "boom" };
    await expect(ensureAccount()).rejects.toBeInstanceOf(AccountError);
  });

  it("rejects a plan it doesn't know", async () => {
    ownerRows.push({ clerk_user_id: "user_new", plan: "gold", created_at: "x" });
    await expect(ensureAccount()).rejects.toBeInstanceOf(AccountError);
  });

  describe("signed_up", () => {
    it("is sent once, as the new owner, when this call creates the account", async () => {
      await ensureAccount();
      expect(trackServerEvent).toHaveBeenCalledTimes(1);
      const [event, resolve] = trackServerEvent.mock.calls[0] as [string, () => unknown];
      expect(event).toBe("signed_up");
      expect(resolve()).toEqual({ distinctId: "user_new", properties: {} });
    });

    it("is not sent on a later load", async () => {
      await ensureAccount();
      trackServerEvent.mockClear();
      await ensureAccount();
      await ensureAccount();
      expect(trackServerEvent).not.toHaveBeenCalled();
    });

    it("is not sent by a tab that lost the insert race", async () => {
      raceWinner.value = true;
      await ensureAccount();
      expect(trackServerEvent).not.toHaveBeenCalled();
    });

    it("is not sent when the insert fails", async () => {
      insertError.value = { message: "boom" };
      await expect(ensureAccount()).rejects.toBeInstanceOf(AccountError);
      expect(trackServerEvent).not.toHaveBeenCalled();
    });
  });
});
