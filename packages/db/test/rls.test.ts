import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "../supabase-pglite";
import type { TestDb } from "../supabase-pglite";
import { OWNER_A, OWNER_B, SYSTEM_TABLES, TABLES, seedOwner } from "./seed";
import type { SeededOwner } from "./seed";

let db: TestDb;
let a: SeededOwner;
let b: SeededOwner;

beforeAll(async () => {
  db = await createTestDb();
  a = await seedOwner(db, OWNER_A, "aaaa");
  b = await seedOwner(db, OWNER_B, "bbbb");
}, 60_000);

afterAll(async () => {
  await db?.close();
});

/** How each table links to its owner, for "only own rows" checks. */
const OWNER_OF: Record<(typeof TABLES)[number], string> = {
  accounts: "select clerk_user_id as owner from public.accounts",
  projects: "select owner_id as owner from public.projects",
  widget_configs:
    "select p.owner_id as owner from public.widget_configs w join public.projects p on p.id = w.project_id",
  knowledge_sources:
    "select p.owner_id as owner from public.knowledge_sources s join public.projects p on p.id = s.project_id",
  knowledge_chunks:
    "select p.owner_id as owner from public.knowledge_chunks c join public.projects p on p.id = c.project_id",
  conversations:
    "select p.owner_id as owner from public.conversations c join public.projects p on p.id = c.project_id",
  messages: `select p.owner_id as owner from public.messages m
             join public.conversations c on c.id = m.conversation_id
             join public.projects p on p.id = c.project_id`,
};

describe("schema", () => {
  it("has RLS on for every table", async () => {
    const { rows } = await db.pg.query<{ relname: string; relrowsecurity: boolean }>(
      `select c.relname, c.relrowsecurity from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r'`,
    );
    expect(rows.map((r) => r.relname).sort()).toEqual([...TABLES, ...SYSTEM_TABLES].sort());
    for (const row of rows) expect(row.relrowsecurity, row.relname).toBe(true);
  });

  it("revokes TRUNCATE from every API role on every table", async () => {
    for (const table of [...TABLES, ...SYSTEM_TABLES]) {
      for (const role of ["anon", "authenticated", "service_role"]) {
        const { rows } = await db.pg.query<{ ok: boolean }>(
          "select has_table_privilege($1, $2, 'TRUNCATE') as ok",
          [role, `public.${table}`],
        );
        expect(rows[0]?.ok, `${role} TRUNCATE ${table}`).toBe(false);
      }
    }
  });

  it("makes the helpers SECURITY DEFINER with an empty search_path", async () => {
    const { rows } = await db.pg.query<{
      proname: string;
      prosecdef: boolean;
      proconfig: string[] | null;
    }>(
      `select proname, prosecdef, proconfig from pg_proc
       where proname in ('owned_project_ids', 'owned_conversation_ids')`,
    );
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row.prosecdef, row.proname).toBe(true);
      expect(row.proconfig, row.proname).toContain('search_path=""');
    }
  });

  it("lets only authenticated execute the helpers", async () => {
    for (const fn of ["public.owned_project_ids()", "public.owned_conversation_ids()"]) {
      const check = async (role: string) =>
        (
          await db.pg.query<{ ok: boolean }>(
            "select has_function_privilege($1, $2, 'EXECUTE') as ok",
            [role, fn],
          )
        ).rows[0]?.ok;
      expect(await check("authenticated"), fn).toBe(true);
      expect(await check("anon"), fn).toBe(false);
      expect(await check("public"), fn).toBe(false);
    }
  });
});

describe("owner reads", () => {
  it.each(TABLES)("owner A sees only their own rows in %s", async (table) => {
    const { rows } = await db.asOwner<{ owner: string }>(OWNER_A, OWNER_OF[table]);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.owner === OWNER_A)).toBe(true);
  });

  it("helpers return only the caller's ids", async () => {
    const projects = await db.asOwner<{ id: string }>(
      OWNER_A,
      "select public.owned_project_ids() as id",
    );
    expect(projects.rows.map((r) => r.id)).toEqual([a.projectId]);
    const conversations = await db.asOwner<{ id: string }>(
      OWNER_A,
      "select public.owned_conversation_ids() as id",
    );
    expect(conversations.rows.map((r) => r.id)).toEqual([a.conversationId]);
  });

  it("a token without sub sees nothing", async () => {
    for (const table of TABLES) {
      const { rows } = await db.asRole("authenticated", null, `select * from public.${table}`);
      expect(rows, table).toHaveLength(0);
    }
  });
});

describe("owner writes", () => {
  it("A can rename their own project", async () => {
    const { affectedRows } = await db.asOwner(
      OWNER_A,
      "update public.projects set name = 'Renamed' where id = $1",
      [a.projectId],
    );
    expect(affectedRows).toBe(1);
    const { rows } = await db.pg.query<{ name: string }>(
      "select name from public.projects where id = $1",
      [a.projectId],
    );
    expect(rows[0]?.name).toBe("Renamed");
  });

  it.each([
    ["public_key", "'pk_stolen12345678'"],
    ["owner_id", `'${OWNER_B}'`],
    ["messages_used", "0"],
    ["period_start", "now()"],
  ])("A cannot change %s of their own project", async (column, value) => {
    await expect(
      db.asOwner(OWNER_A, `update public.projects set ${column} = ${value} where id = $1`, [
        a.projectId,
      ]),
    ).rejects.toThrow(/permission denied/);
  });

  it("A cannot rename or delete B's project", async () => {
    const renamed = await db.asOwner(
      OWNER_A,
      "update public.projects set name = 'Mine' where id = $1",
      [b.projectId],
    );
    expect(renamed.affectedRows).toBe(0);
    const deleted = await db.asOwner(OWNER_A, "delete from public.projects where id = $1", [
      b.projectId,
    ]);
    expect(deleted.affectedRows).toBe(0);
    const { rows } = await db.pg.query<{ name: string }>(
      "select name from public.projects where id = $1",
      [b.projectId],
    );
    expect(rows[0]?.name).toBe(`Project of ${OWNER_B}`);
  });

  it.each([
    ["accounts", "insert into public.accounts (clerk_user_id) values ('user_a2')"],
    [
      "projects",
      `insert into public.projects (owner_id, name, public_key) values ('${OWNER_A}', 'X', 'pk_newproject1234')`,
    ],
    ["widget_configs", "insert into public.widget_configs (project_id) values (gen_random_uuid())"],
    [
      "conversations",
      "insert into public.conversations (project_id, visitor_id) values (gen_random_uuid(), 'v')",
    ],
  ])("A cannot insert into %s", async (_table, sql) => {
    await expect(db.asOwner(OWNER_A, sql)).rejects.toThrow(/permission denied/);
  });

  it.each([
    ["widget_configs", "update public.widget_configs set show_badge = false"],
    ["knowledge_sources", "update public.knowledge_sources set status = 'failed'"],
    ["accounts", "update public.accounts set plan = 'pro'"],
    ["messages", "delete from public.messages"],
    ["knowledge_sources", "delete from public.knowledge_sources"],
  ])("A cannot change rows of %s directly", async (_table, sql) => {
    await expect(db.asOwner(OWNER_A, sql)).rejects.toThrow(/permission denied/);
  });
});

describe("anon", () => {
  it.each(TABLES)("gets nothing from %s", async (table) => {
    await expect(db.asAnon(`select * from public.${table}`)).rejects.toThrow(/permission denied/);
  });

  it("cannot execute the helpers", async () => {
    await expect(db.asAnon("select public.owned_project_ids()")).rejects.toThrow(
      /permission denied/,
    );
    await expect(db.asAnon("select public.owned_conversation_ids()")).rejects.toThrow(
      /permission denied/,
    );
  });
});

describe("service role", () => {
  it("sees every row", async () => {
    const { rows } = await db.asService<{ n: number }>(
      "select count(*)::int as n from public.projects",
    );
    expect(rows[0]?.n).toBe(2);
  });

  it("cannot truncate", async () => {
    await expect(db.asService("truncate public.messages")).rejects.toThrow(/permission denied/);
  });
});
