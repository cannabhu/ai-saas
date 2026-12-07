// @vitest-environment node
// §9 audit (P6H-T01), Database API: a catch-all over every function in `public`, so a
// new function can't skip the rules. packages/db's tests check each known one by name.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "@askwell/db/supabase-pglite";

/** SECURITY DEFINER is allowed only for the RLS helpers (§9). */
const DEFINER_ALLOWED = new Set(["owned_project_ids", "owned_conversation_ids"]);
/** Functions the owner's token may execute (§7). */
const AUTHENTICATED_ALLOWED = new Set([...DEFINER_ALLOWED, "owner_activity"]);

type Fn = { name: string; signature: string; definer: boolean; config: string[] | null };

let db: TestDb;
let functions: Fn[];

beforeAll(async () => {
  db = await createTestDb();
  functions = (
    await db.pg.query<Fn>(
      `select p.proname as name, p.oid::regprocedure::text as signature,
              p.prosecdef as definer, p.proconfig as config
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.prokind = 'f'`,
    )
  ).rows;
}, 60_000);
afterAll(async () => {
  await db?.close();
});

const canExecute = async (role: string, signature: string) =>
  (
    await db.pg.query<{ ok: boolean }>("select has_function_privilege($1, $2, 'EXECUTE') as ok", [
      role,
      signature,
    ])
  ).rows[0]?.ok;

describe("every public function", () => {
  it("is found", () => {
    expect(functions.map((f) => f.name)).toEqual(
      expect.arrayContaining(["create_project", "claim_storage_cleanup", "owner_activity"]),
    );
  });

  it("is SECURITY INVOKER, except the RLS helpers", () => {
    for (const fn of functions) expect(fn.definer, fn.signature).toBe(DEFINER_ALLOWED.has(fn.name));
  });

  it("has an empty search_path", () => {
    for (const fn of functions) expect(fn.config ?? [], fn.signature).toContain('search_path=""');
  });

  it("can't be executed by PUBLIC or anon", async () => {
    for (const fn of functions) {
      expect(await canExecute("public", fn.signature), fn.signature).toBe(false);
      expect(await canExecute("anon", fn.signature), fn.signature).toBe(false);
    }
  });

  it("can be executed by authenticated only where §7 allows it", async () => {
    for (const fn of functions) {
      expect(await canExecute("authenticated", fn.signature), fn.signature).toBe(
        AUTHENTICATED_ALLOWED.has(fn.name),
      );
    }
  });
});

describe("every public table", () => {
  it("gives anon no privilege at all", async () => {
    const { rows } = await db.pg.query<{ table: string; privilege: string }>(
      `select c.relname as table, p.privilege
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) as p(privilege)
       where n.nspname = 'public' and c.relkind = 'r'
         and has_table_privilege('anon', c.oid, p.privilege)`,
    );
    expect(rows).toEqual([]);
  });
});
