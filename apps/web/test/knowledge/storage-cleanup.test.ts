// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CLEANUP_BATCH_SIZE,
  CLEANUP_BUDGET_MS,
  CLEANUP_LEASE_SECONDS,
  CLEANUP_MAX_ATTEMPTS,
  cleanupErrorLabel,
  queueStorageCleanup,
  retryStorageCleanup,
} from "../../lib/knowledge/storage-cleanup";
import type { ServiceClient } from "../../lib/supabase";

vi.mock("server-only", () => ({}));

type Row = {
  id: string;
  bucket: string;
  key: string;
  attempts: number;
  last_error: string | null;
  created_at: number;
  updated_at: number;
};

type ClaimArgs = { p_limit: number; p_max_attempts: number; p_lease_seconds: number };

const storageDown = () =>
  Object.assign(new Error("storage down"), { name: "StorageApiError", statusCode: "503" });

/**
 * An in-memory storage_cleanup table and Storage bucket. The claim_storage_cleanup rpc
 * mirrors the SQL function (pglite tests cover the real one): oldest first, under the
 * cap, attempts = 0 or lease expired, then attempts + 1 and updated_at = now.
 */
function fakeDb() {
  const state = {
    rows: [] as Row[],
    files: new Set<string>(),
    removeCalls: [] as string[],
    failRemoveFor: new Set<string>(),
    throwOnRemove: false,
    hangRemove: false,
    hangClaim: false,
    fail: { claim: false, upsert: false, update: false, delete: false },
    claimArgs: [] as ClaimArgs[],
    seq: 0,
  };
  const err = (message: string) => ({ message });
  const never = new Promise<never>(() => {});
  const table = () => ({
    upsert: async (values: Partial<Row>[], options: { onConflict: string }) => {
      expect(options).toEqual({ onConflict: "key" });
      if (state.fail.upsert) return { error: err("upsert failed") };
      for (const value of values) {
        const existing = state.rows.find((r) => r.key === value.key);
        if (existing) Object.assign(existing, { last_error: value.last_error });
        else
          state.rows.push({
            id: `r${++state.seq}`,
            bucket: value.bucket ?? "",
            key: value.key ?? "",
            attempts: 0,
            last_error: value.last_error ?? null,
            created_at: state.seq,
            updated_at: Date.now(),
          });
      }
      return { error: null };
    },
    update: (patch: Partial<Row>) => ({
      eq: async (_column: string, id: string) => {
        if (state.fail.update) return { error: err("update failed") };
        Object.assign(state.rows.find((r) => r.id === id) ?? {}, patch);
        return { error: null };
      },
    }),
    delete: () => ({
      eq: async (_column: string, id: string) => {
        if (state.fail.delete) return { error: err("delete failed") };
        state.rows = state.rows.filter((r) => r.id !== id);
        return { error: null };
      },
    }),
  });
  const db = {
    from: (name: string) => {
      expect(name).toBe("storage_cleanup");
      return table();
    },
    rpc: async (fn: string, args: ClaimArgs) => {
      expect(fn).toBe("claim_storage_cleanup");
      state.claimArgs.push(args);
      if (state.hangClaim) return never;
      if (state.fail.claim) return { data: null, error: err("claim failed") };
      const now = Date.now();
      const claimed = [...state.rows]
        .filter(
          (r) =>
            r.attempts < args.p_max_attempts &&
            (r.attempts === 0 || r.updated_at <= now - args.p_lease_seconds * 1000),
        )
        .sort((a, b) => a.created_at - b.created_at)
        .slice(0, args.p_limit);
      for (const r of claimed) Object.assign(r, { attempts: r.attempts + 1, updated_at: now });
      return {
        data: claimed.map(({ id, bucket, key, attempts }) => ({ id, bucket, key, attempts })),
        error: null,
      };
    },
    storage: {
      from: (bucket: string) => ({
        remove: async (keys: string[]) => {
          if (state.hangRemove) return never;
          if (state.throwOnRemove) throw new TypeError("fetch failed");
          state.removeCalls.push(...keys.map((k) => `${bucket}/${k}`));
          if (keys.some((k) => state.failRemoveFor.has(k)))
            return { data: null, error: storageDown() };
          for (const k of keys) state.files.delete(`${bucket}/${k}`);
          return { data: [], error: null };
        },
      }),
    },
  };
  return { db: db as unknown as ServiceClient, state };
}

/** Past the lease, so failed rows can be claimed again. */
const afterLease = () => vi.advanceTimersByTime(CLEANUP_LEASE_SECONDS * 1000 + 1);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("cleanupErrorLabel", () => {
  it("keeps the error's name and status, never its payload", () => {
    expect(cleanupErrorLabel(storageDown())).toBe("StorageApiError (503)");
    expect(cleanupErrorLabel(new TypeError("x"))).toBe("TypeError");
    expect(cleanupErrorLabel("nope")).toBe("UnknownError");
  });
});

describe("queueStorageCleanup", () => {
  it("records each failed key once, with the error", async () => {
    const { db, state } = fakeDb();
    expect(await queueStorageCleanup(db, "knowledge", ["a/1.pdf", "b/2.txt"], storageDown())).toBe(
      true,
    );
    expect(state.rows.map((r) => [r.bucket, r.key, r.attempts, r.last_error])).toEqual([
      ["knowledge", "a/1.pdf", 0, "StorageApiError (503)"],
      ["knowledge", "b/2.txt", 0, "StorageApiError (503)"],
    ]);
  });

  it("keeps a re-queued key's attempt count and updates its error", async () => {
    const { db, state } = fakeDb();
    await queueStorageCleanup(db, "knowledge", ["a/1.pdf"], storageDown());
    const [row] = state.rows;
    if (!row) throw new Error("not queued");
    row.attempts = 4;
    await queueStorageCleanup(db, "knowledge", ["a/1.pdf"], new TypeError("x"));
    expect(state.rows).toHaveLength(1);
    expect(state.rows[0]).toMatchObject({ attempts: 4, last_error: "TypeError" });
  });

  it("returns false and logs the keys if the record can't be written", async () => {
    const { db, state } = fakeDb();
    state.fail.upsert = true;
    expect(await queueStorageCleanup(db, "knowledge", ["a/1.pdf"], storageDown())).toBe(false);
    expect(console.error).toHaveBeenCalledWith(
      "Storage cleanup not recorded",
      expect.objectContaining({ keys: ["a/1.pdf"] }),
    );
  });

  it("does nothing for no keys", async () => {
    const { db, state } = fakeDb();
    expect(await queueStorageCleanup(db, "knowledge", [], storageDown())).toBe(true);
    expect(state.rows).toEqual([]);
  });
});

describe("retryStorageCleanup", () => {
  async function queue(db: ServiceClient, keys: string[]) {
    await queueStorageCleanup(db, "knowledge", keys, storageDown());
  }

  it("claims with the batch size, attempt cap and lease", async () => {
    const { db, state } = fakeDb();
    await retryStorageCleanup(db);
    expect(state.claimArgs).toEqual([
      {
        p_limit: CLEANUP_BATCH_SIZE,
        p_max_attempts: CLEANUP_MAX_ATTEMPTS,
        p_lease_seconds: CLEANUP_LEASE_SECONDS,
      },
    ]);
  });

  it("deletes the file and removes the row on success", async () => {
    const { db, state } = fakeDb();
    await queue(db, ["a/1.pdf"]);
    state.files.add("knowledge/a/1.pdf");
    expect(await retryStorageCleanup(db)).toEqual({ removed: 1, failed: 0, pending: 0 });
    expect(state.files.has("knowledge/a/1.pdf")).toBe(false);
    expect(state.rows).toEqual([]);
  });

  it("counts the attempt (at claim) and keeps the latest error on failure", async () => {
    const { db, state } = fakeDb();
    await queue(db, ["a/1.pdf"]);
    state.failRemoveFor.add("a/1.pdf");
    expect(await retryStorageCleanup(db)).toEqual({ removed: 0, failed: 1, pending: 0 });
    afterLease();
    state.failRemoveFor.clear();
    state.throwOnRemove = true;
    expect(await retryStorageCleanup(db)).toEqual({ removed: 0, failed: 1, pending: 0 });
    expect(state.rows[0]).toMatchObject({ attempts: 2, last_error: "TypeError" });
  });

  it("doesn't retry a row again within its lease, so overlapping requests don't double up", async () => {
    const { db, state } = fakeDb();
    await queue(db, ["a/1.pdf"]);
    state.failRemoveFor.add("a/1.pdf");
    await retryStorageCleanup(db);
    expect(await retryStorageCleanup(db)).toEqual({ removed: 0, failed: 0, pending: 0 });
    expect(state.removeCalls).toHaveLength(1);
    expect(state.rows[0]?.attempts).toBe(1);
  });

  it("stops retrying at the cap and keeps the row for inspection", async () => {
    const { db, state } = fakeDb();
    await queue(db, ["a/1.pdf"]);
    state.failRemoveFor.add("a/1.pdf");
    for (let i = 0; i < CLEANUP_MAX_ATTEMPTS + 3; i++) {
      await retryStorageCleanup(db);
      afterLease();
    }
    expect(state.rows[0]?.attempts).toBe(CLEANUP_MAX_ATTEMPTS);
    expect(state.removeCalls).toHaveLength(CLEANUP_MAX_ATTEMPTS);
    expect(await retryStorageCleanup(db)).toEqual({ removed: 0, failed: 0, pending: 0 });
  });

  it("takes at most a batch of the oldest rows per call", async () => {
    const { db, state } = fakeDb();
    const keys = Array.from(
      { length: CLEANUP_BATCH_SIZE + 5 },
      (_, i) => `k/${String(i).padStart(2, "0")}`,
    );
    await queue(db, keys);
    expect(await retryStorageCleanup(db)).toEqual({
      removed: CLEANUP_BATCH_SIZE,
      failed: 0,
      pending: 0,
    });
    expect(state.removeCalls).toEqual(
      keys.slice(0, CLEANUP_BATCH_SIZE).map((k) => `knowledge/${k}`),
    );
    expect(state.rows.map((r) => r.key)).toEqual(keys.slice(CLEANUP_BATCH_SIZE));
  });

  it("handles each row on its own: one failure doesn't stop the others", async () => {
    const { db, state } = fakeDb();
    await queue(db, ["a", "b", "c"]);
    state.failRemoveFor.add("b");
    expect(await retryStorageCleanup(db)).toEqual({ removed: 2, failed: 1, pending: 0 });
    expect(state.rows.map((r) => [r.key, r.attempts])).toEqual([["b", 1]]);
  });

  it("gives up waiting on a stalled Storage call at the budget; the row stays queued", async () => {
    const { db, state } = fakeDb();
    await queue(db, ["a", "b"]);
    state.hangRemove = true;
    const sweep = retryStorageCleanup(db);
    await vi.advanceTimersByTimeAsync(CLEANUP_BUDGET_MS);
    expect(await sweep).toEqual({ removed: 0, failed: 0, pending: 2 });
    expect(state.rows.map((r) => [r.key, r.attempts])).toEqual([
      ["a", 1],
      ["b", 1],
    ]);
    // After the lease, a later request claims them again.
    state.hangRemove = false;
    afterLease();
    expect(await retryStorageCleanup(db)).toEqual({ removed: 2, failed: 0, pending: 0 });
  });

  it("gives up waiting on a stalled claim at the budget", async () => {
    const { db, state } = fakeDb();
    state.hangClaim = true;
    const sweep = retryStorageCleanup(db);
    await vi.advanceTimersByTimeAsync(CLEANUP_BUDGET_MS);
    expect(await sweep).toEqual({ removed: 0, failed: 0, pending: 0 });
    expect(console.error).toHaveBeenCalledWith("Storage cleanup claim timed out");
  });

  it("never throws: a failed claim or a failed row write is logged", async () => {
    const { db, state } = fakeDb();
    await queue(db, ["a"]);

    state.fail.claim = true;
    await expect(retryStorageCleanup(db)).resolves.toEqual({ removed: 0, failed: 0, pending: 0 });
    state.fail.claim = false;

    state.throwOnRemove = true;
    state.fail.update = true;
    await expect(retryStorageCleanup(db)).resolves.toEqual({ removed: 0, failed: 1, pending: 0 });
    state.throwOnRemove = false;
    state.fail.update = false;
    afterLease();

    state.fail.delete = true;
    await expect(retryStorageCleanup(db)).resolves.toEqual({ removed: 1, failed: 0, pending: 0 });
    expect(state.rows).toHaveLength(1); // the file is gone; the row is retried later, harmlessly

    expect(console.error).toHaveBeenCalledWith("Storage cleanup retry failed", expect.anything());
    expect(console.error).toHaveBeenCalledWith(
      "Storage cleanup error not recorded",
      expect.objectContaining({ key: "a" }),
    );
    expect(console.error).toHaveBeenCalledWith(
      "Storage cleanup row not removed",
      expect.objectContaining({ key: "a" }),
    );
  });

  it("deletes from each row's own bucket", async () => {
    const { db, state } = fakeDb();
    await queueStorageCleanup(db, "other", ["x/y.txt"], storageDown());
    await retryStorageCleanup(db);
    expect(state.removeCalls).toEqual(["other/x/y.txt"]);
  });
});
