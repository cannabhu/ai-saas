import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { MIGRATIONS_DIR, createTestDb, listMigrations } from "../supabase-pglite";
import type { TestDb } from "../supabase-pglite";

// Must match packages/shared: MAX_KNOWLEDGE_FILE_BYTES and KNOWLEDGE_FILE_TYPES
// (packages/db doesn't depend on shared, so the values are written out here).
const MAX_KNOWLEDGE_FILE_BYTES = 10 * 1024 * 1024;
const KNOWLEDGE_MIME_TYPES = ["application/pdf", "text/markdown", "text/plain"];

let db: TestDb;

beforeAll(async () => {
  db = await createTestDb();
}, 60_000);

afterAll(async () => {
  await db?.close();
});

type Bucket = {
  id: string;
  public: boolean;
  file_size_limit: string;
  allowed_mime_types: string[];
};

describe("knowledge bucket", () => {
  it("is private, with the shared size limit and file types", async () => {
    const { rows } = await db.pg.query<Bucket>(
      "select id, public, file_size_limit::text, allowed_mime_types from storage.buckets where id = 'knowledge'",
    );
    expect(rows).toHaveLength(1);
    const [bucket] = rows as [Bucket];
    expect(bucket.public).toBe(false);
    expect(Number(bucket.file_size_limit)).toBe(MAX_KNOWLEDGE_FILE_BYTES);
    expect([...bucket.allowed_mime_types].sort()).toEqual([...KNOWLEDGE_MIME_TYPES].sort());
  });

  it("adds no storage policies, so anon and authenticated get no access", async () => {
    const { rows } = await db.pg.query(
      "select policyname from pg_policies where schemaname = 'storage'",
    );
    expect(rows).toEqual([]);
  });

  it("hides every object from anon and owners (RLS on, no policies)", async () => {
    await db.asService(
      "insert into storage.objects (bucket_id, name) values ('knowledge', 'p/s/handbook.pdf')",
    );
    const anon = await db.asAnon("select name from storage.objects");
    const owner = await db.asOwner("user_a", "select name from storage.objects");
    const service = await db.asService("select name from storage.objects");
    expect(anon.rows).toEqual([]);
    expect(owner.rows).toEqual([]);
    expect(service.rows).toEqual([{ name: "p/s/handbook.pdf" }]);
  });

  it("can be applied again and restores the settings", async () => {
    await db.pg.exec(
      "update storage.buckets set public = true, file_size_limit = 1 where id = 'knowledge'",
    );
    const name = (await listMigrations()).find((n) => n.endsWith("_knowledge_bucket.sql"));
    expect(name).toBeDefined();
    await db.pg.exec(await readFile(path.join(MIGRATIONS_DIR, name as string), "utf8"));

    const { rows } = await db.pg.query<{ n: number; public: boolean; limit: string }>(
      `select count(*)::int as n, bool_or(public) as public, max(file_size_limit)::text as limit
       from storage.buckets where id = 'knowledge'`,
    );
    expect(rows[0]).toEqual({ n: 1, public: false, limit: String(MAX_KNOWLEDGE_FILE_BYTES) });
  });
});
