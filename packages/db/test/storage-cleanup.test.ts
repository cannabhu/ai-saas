import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "../supabase-pglite";
import type { TestDb } from "../supabase-pglite";
import { OWNER_A, resetData } from "./seed";

let db: TestDb;

beforeAll(async () => {
  db = await createTestDb();
}, 60_000);
afterAll(async () => {
  await db?.close();
});
beforeEach(async () => {
  await resetData(db);
  await db.asService(
    "insert into public.storage_cleanup (bucket, key, last_error) values ('knowledge', 'p/s/file.pdf', 'StorageError')",
  );
});

const privilege = async (role: string, privilegeName: string) =>
  (
    await db.pg.query<{ ok: boolean }>("select has_table_privilege($1, $2, $3) as ok", [
      role,
      "public.storage_cleanup",
      privilegeName,
    ])
  ).rows[0]?.ok;

describe("storage_cleanup table", () => {
  it("has the columns and defaults the retry needs", async () => {
    const { rows } = await db.asService<{
      bucket: string;
      key: string;
      attempts: number;
      last_error: string | null;
      created_at: string;
      updated_at: string;
    }>("select * from public.storage_cleanup");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      bucket: "knowledge",
      key: "p/s/file.pdf",
      attempts: 0,
      last_error: "StorageError",
    });
    expect(rows[0]?.created_at).toBeTruthy();
    expect(rows[0]?.updated_at).toBeTruthy();
  });

  it("keeps one row per key: a second failure upserts it", async () => {
    await expect(
      db.asService(
        "insert into public.storage_cleanup (bucket, key) values ('knowledge', 'p/s/file.pdf')",
      ),
    ).rejects.toThrow(/duplicate key|unique/);
    await db.asService(
      `insert into public.storage_cleanup (bucket, key, last_error) values ('knowledge', 'p/s/file.pdf', 'Again')
       on conflict (key) do update set last_error = excluded.last_error, updated_at = now()`,
    );
    const { rows } = await db.asService<{ n: number; last_error: string }>(
      "select count(*)::int as n, max(last_error) as last_error from public.storage_cleanup",
    );
    expect(rows[0]).toEqual({ n: 1, last_error: "Again" });
  });

  it("rejects a negative attempt count", async () => {
    await expect(db.asService("update public.storage_cleanup set attempts = -1")).rejects.toThrow(
      /check/,
    );
  });

  it("has RLS on, with no policies", async () => {
    const { rows } = await db.pg.query<{ on: boolean; policies: number }>(
      `select c.relrowsecurity as on,
         (select count(*)::int from pg_policies p where p.tablename = 'storage_cleanup') as policies
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relname = 'storage_cleanup'`,
    );
    expect(rows[0]).toEqual({ on: true, policies: 0 });
  });

  it("grants select, insert, update and delete to service_role only, and TRUNCATE to nobody", async () => {
    for (const p of ["SELECT", "INSERT", "UPDATE", "DELETE"]) {
      expect(await privilege("service_role", p), `service_role ${p}`).toBe(true);
      expect(await privilege("anon", p), `anon ${p}`).toBe(false);
      expect(await privilege("authenticated", p), `authenticated ${p}`).toBe(false);
    }
    for (const role of ["anon", "authenticated", "service_role"]) {
      expect(await privilege(role, "TRUNCATE"), `${role} TRUNCATE`).toBe(false);
    }
  });
});

describe("API roles can't reach it", () => {
  const writes = [
    "insert into public.storage_cleanup (bucket, key) values ('knowledge', 'x/y/z.txt')",
    "update public.storage_cleanup set attempts = 0",
    "delete from public.storage_cleanup",
  ];

  it("anon can't read or write", async () => {
    await expect(db.asAnon("select * from public.storage_cleanup")).rejects.toThrow(
      /permission denied/,
    );
    for (const sql of writes) await expect(db.asAnon(sql)).rejects.toThrow(/permission denied/);
  });

  it("an authenticated owner can't read or write", async () => {
    await expect(db.asOwner(OWNER_A, "select * from public.storage_cleanup")).rejects.toThrow(
      /permission denied/,
    );
    for (const sql of writes) {
      await expect(db.asOwner(OWNER_A, sql)).rejects.toThrow(/permission denied/);
    }
  });

  it("service_role can't truncate it", async () => {
    await expect(db.asService("truncate public.storage_cleanup")).rejects.toThrow(
      /permission denied/,
    );
  });
});

describe("claim_storage_cleanup", () => {
  type Claimed = { id: string; bucket: string; key: string; attempts: number };
  const claim = (limit = 10, maxAttempts = 10, leaseSeconds = 60) =>
    db.asService<Claimed>("select * from public.claim_storage_cleanup($1, $2, $3)", [
      limit,
      maxAttempts,
      leaseSeconds,
    ]);
  const row = async (key: string) =>
    (
      await db.pg.query<{ attempts: number; updated_at: string }>(
        "select attempts, updated_at::text from public.storage_cleanup where key = $1",
        [key],
      )
    ).rows[0];
  /** Moves a row's last claim back in time, past (or within) the lease. */
  const claimedSecondsAgo = (key: string, seconds: number) =>
    db.pg.query(
      "update public.storage_cleanup set updated_at = now() - make_interval(secs => $2) where key = $1",
      [key, seconds],
    );

  it("claims a new row at once and counts the attempt in the database", async () => {
    const { rows } = await claim();
    expect(rows).toEqual([
      expect.objectContaining({ bucket: "knowledge", key: "p/s/file.pdf", attempts: 1 }),
    ]);
    expect((await row("p/s/file.pdf"))?.attempts).toBe(1);
  });

  it("doesn't claim a row again within its lease, so two requests never take the same row", async () => {
    expect((await claim()).rows).toHaveLength(1);
    expect((await claim()).rows).toEqual([]);
    await claimedSecondsAgo("p/s/file.pdf", 61);
    expect((await claim()).rows).toEqual([expect.objectContaining({ attempts: 2 })]);
  });

  it("increments from the stored count, not a caller's snapshot", async () => {
    await db.pg.query("update public.storage_cleanup set attempts = 8");
    await claimedSecondsAgo("p/s/file.pdf", 120);
    expect((await claim()).rows[0]?.attempts).toBe(9);
    await claimedSecondsAgo("p/s/file.pdf", 120);
    expect((await claim()).rows[0]?.attempts).toBe(10);
  });

  it("stops at the cap and keeps the row", async () => {
    await db.pg.query("update public.storage_cleanup set attempts = 10");
    await claimedSecondsAgo("p/s/file.pdf", 120);
    expect((await claim()).rows).toEqual([]);
    expect((await row("p/s/file.pdf"))?.attempts).toBe(10);
  });

  it("takes the oldest rows first, up to the limit", async () => {
    await db.asService(
      `insert into public.storage_cleanup (bucket, key, created_at) values
        ('knowledge', 'newer', now() + interval '1 minute'),
        ('knowledge', 'older', now() - interval '1 day')`,
    );
    expect((await claim(2)).rows.map((r) => r.key)).toEqual(["older", "p/s/file.pdf"]);
  });

  it("rejects negative or null limits", async () => {
    await expect(claim(-1)).rejects.toThrow(/non-negative/);
    await expect(
      db.asService("select * from public.claim_storage_cleanup(null, 10, 60)"),
    ).rejects.toThrow(/non-negative/);
  });

  it("only service_role may execute it", async () => {
    const fn = "public.claim_storage_cleanup(integer, integer, integer)";
    for (const [role, ok] of [
      ["service_role", true],
      ["authenticated", false],
      ["anon", false],
      ["public", false],
    ] as const) {
      const { rows } = await db.pg.query<{ ok: boolean }>(
        "select has_function_privilege($1, $2, 'EXECUTE') as ok",
        [role, fn],
      );
      expect(rows[0]?.ok, role).toBe(ok);
    }
    await expect(
      db.asOwner(OWNER_A, "select * from public.claim_storage_cleanup(10, 10, 60)"),
    ).rejects.toThrow(/permission denied/);
    await expect(
      db.asAnon("select * from public.claim_storage_cleanup(10, 10, 60)"),
    ).rejects.toThrow(/permission denied/);
  });
});
