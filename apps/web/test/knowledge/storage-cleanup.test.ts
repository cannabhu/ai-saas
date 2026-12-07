// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CLEANUP_BATCH_SIZE,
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
  created_at: string;
  updated_at: string;
};

const storageDown = () =>
  Object.assign(new Error("storage down"), { name: "StorageApiError", statusCode: "503" });

/**
 * An in-memory storage_cleanup table and Storage bucket, with the supabase-js calls
 * the module makes: upsert(onConflict key), select().lt().order().limit(),
 * update().eq(), delete().eq(), and storage.from().remove().
 */
function fakeDb() {
  const state = {
    rows: [] as Row[],
    files: new Set<string>(),
    removeCalls: [] as string[],
    failRemoveFor: new Set<string>(),
    throwOnRemove: false,
    fail: { select: false, upsert: false, update: false, delete: false },
    nextId: 1,
  };
  const err = (message: string) => ({ message });
  const table = () => ({
    upsert: async (values: Partial<Row>[], options: { onConflict: string }) => {
      expect(options).toEqual({ onConflict: "key" });
      if (state.fail.upsert) return { error: err("upsert failed") };
      for (const value of values) {
        const existing = state.rows.find((r) => r.key === value.key);
        if (existing) Object.assign(existing, value);
        else
          state.rows.push({
            id: `r${state.nextId++}`,
            attempts: 0,
            last_error: null,
            created_at: new Date(Date.now() + state.nextId).toISOString(),
            updated_at: "",
            bucket: "",
            key: "",
            ...value,
          } as Row);
      }
      return { error: null };
    },
    select: () => {
      let max = Infinity;
      let limit = Infinity;
      const chain = {
        lt: (_column: string, value: number) => ((max = value), chain),
        order: () => chain,
        limit: (n: number) => ((limit = n), chain),
        then: (resolve: (v: unknown) => void) =>
          resolve(
            state.fail.select
              ? { data: null, error: err("select failed") }
              : {
                  data: [...state.rows]
                    .filter((r) => r.attempts < max)
                    .sort((a, b) => a.created_at.localeCompare(b.created_at))
                    .slice(0, limit)
                    .map(({ id, bucket, key, attempts }) => ({ id, bucket, key, attempts })),
                  error: null,
                },
          ),
      };
      return chain;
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
    storage: {
      from: (bucket: string) => ({
        remove: async (keys: string[]) => {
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

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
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

  it("deletes the file and removes the row on success", async () => {
    const { db, state } = fakeDb();
    await queue(db, ["a/1.pdf"]);
    state.files.add("knowledge/a/1.pdf");
    expect(await retryStorageCleanup(db)).toEqual({ removed: 1, failed: 0 });
    expect(state.files.has("knowledge/a/1.pdf")).toBe(false);
    expect(state.rows).toEqual([]);
  });

  it("counts the attempt and keeps the latest error on failure", async () => {
    const { db, state } = fakeDb();
    await queue(db, ["a/1.pdf"]);
    state.failRemoveFor.add("a/1.pdf");
    expect(await retryStorageCleanup(db)).toEqual({ removed: 0, failed: 1 });
    expect(await retryStorageCleanup(db)).toEqual({ removed: 0, failed: 1 });
    expect(state.rows[0]).toMatchObject({ attempts: 2, last_error: "StorageApiError (503)" });
    expect(state.rows[0]?.updated_at).not.toBe("");
  });

  it("stops retrying at the cap and keeps the row for inspection", async () => {
    const { db, state } = fakeDb();
    await queue(db, ["a/1.pdf"]);
    state.failRemoveFor.add("a/1.pdf");
    for (let i = 0; i < CLEANUP_MAX_ATTEMPTS + 3; i++) await retryStorageCleanup(db);
    expect(state.rows[0]?.attempts).toBe(CLEANUP_MAX_ATTEMPTS);
    expect(state.removeCalls).toHaveLength(CLEANUP_MAX_ATTEMPTS);
    expect(await retryStorageCleanup(db)).toEqual({ removed: 0, failed: 0 });
  });

  it("takes at most a batch of the oldest rows per call", async () => {
    const { db, state } = fakeDb();
    const keys = Array.from(
      { length: CLEANUP_BATCH_SIZE + 5 },
      (_, i) => `k/${String(i).padStart(2, "0")}`,
    );
    await queue(db, keys);
    expect(await retryStorageCleanup(db)).toEqual({ removed: CLEANUP_BATCH_SIZE, failed: 0 });
    expect(state.removeCalls).toEqual(
      keys.slice(0, CLEANUP_BATCH_SIZE).map((k) => `knowledge/${k}`),
    );
    expect(state.rows.map((r) => r.key)).toEqual(keys.slice(CLEANUP_BATCH_SIZE));
  });

  it("handles each row on its own: one failure doesn't stop the others", async () => {
    const { db, state } = fakeDb();
    await queue(db, ["a", "b", "c"]);
    state.failRemoveFor.add("b");
    expect(await retryStorageCleanup(db)).toEqual({ removed: 2, failed: 1 });
    expect(state.rows.map((r) => [r.key, r.attempts])).toEqual([["b", 1]]);
  });

  it("never throws: a failed read, a thrown Storage call, or a failed row write is logged", async () => {
    const { db, state } = fakeDb();
    await queue(db, ["a"]);

    state.fail.select = true;
    await expect(retryStorageCleanup(db)).resolves.toEqual({ removed: 0, failed: 0 });
    state.fail.select = false;

    state.throwOnRemove = true;
    state.fail.update = true;
    await expect(retryStorageCleanup(db)).resolves.toEqual({ removed: 0, failed: 1 });
    state.throwOnRemove = false;
    state.fail.update = false;

    state.fail.delete = true;
    await expect(retryStorageCleanup(db)).resolves.toEqual({ removed: 1, failed: 0 });
    expect(state.rows).toHaveLength(1); // the file is gone; the row is retried later, harmlessly

    expect(console.error).toHaveBeenCalledWith("Storage cleanup retry failed", expect.anything());
    expect(console.error).toHaveBeenCalledWith(
      "Storage cleanup attempt not recorded",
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
