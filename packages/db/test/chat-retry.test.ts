import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "../supabase-pglite";
import type { TestDb } from "../supabase-pglite";
import { OWNER_A, OWNER_B, resetData, seedOwner } from "./seed";

// Chat retry (project.md §6.6): save_chat_turn with a client message id, then
// find_chat_turn returns the saved reply for a resend.

const CLIENT_ID = "6a0f4c1e-2b3d-4e5f-8a9b-0c1d2e3f4a5b";
const VISITOR = "visitor_1234";

let db: TestDb;

beforeAll(async () => {
  db = await createTestDb();
}, 60_000);
beforeEach(async () => {
  await resetData(db);
});
afterAll(async () => {
  await db?.close();
});

const save = (
  projectId: string,
  conversationId: string | null,
  clientMessageId: string,
  visitor = VISITOR,
) =>
  db.asService<{ id: string }>(
    "select public.save_chat_turn($1, $2, $3, 'Question?', 'Answer.', $4) as id",
    [projectId, conversationId, visitor, clientMessageId],
  );

const find = (projectId: string, visitor: string, clientMessageId: string) =>
  db.asService<{ conversation_id: string; reply: string }>(
    "select * from public.find_chat_turn($1, $2, $3)",
    [projectId, visitor, clientMessageId],
  );

describe("save_chat_turn with a client message id", () => {
  it("stores the id on the visitor row only", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    const id = (await save(a.projectId, null, CLIENT_ID)).rows[0]?.id;
    const { rows } = await db.pg.query<{ role: string; client_message_id: string | null }>(
      "select role, client_message_id from public.messages where conversation_id = $1 order by created_at",
      [id],
    );
    expect(rows).toEqual([
      { role: "visitor", client_message_id: CLIENT_ID },
      { role: "bot", client_message_id: null },
    ]);
  });

  it("raises unique_violation (23505) when the same id is saved twice", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    const id = (await save(a.projectId, null, CLIENT_ID)).rows[0]?.id ?? null;
    await expect(save(a.projectId, id, CLIENT_ID)).rejects.toMatchObject({ code: "23505" });
    const { rows } = await db.pg.query<{ n: number }>(
      "select count(*)::int as n from public.messages where conversation_id = $1",
      [id],
    );
    expect(rows[0]?.n).toBe(2);
  });

  it("refuses another visitor's conversation", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    await expect(save(a.projectId, a.conversationId, CLIENT_ID, "someone_else")).rejects.toThrow(
      "not_found",
    );
  });

  it("keeps the 5-arg version working, with no id stored", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    const { rows } = await db.asService<{ id: string }>(
      "select public.save_chat_turn($1, $2, $3, 'Q', 'A') as id",
      [a.projectId, null, VISITOR],
    );
    const id = rows[0]?.id;
    expect(id).toBeTruthy();
    const msgs = await db.pg.query<{ role: string; client_message_id: string | null }>(
      "select role, client_message_id from public.messages where conversation_id = $1 order by created_at",
      [id],
    );
    expect(msgs.rows).toEqual([
      { role: "visitor", client_message_id: null },
      { role: "bot", client_message_id: null },
    ]);
  });
});

describe("find_chat_turn", () => {
  it("returns the saved reply and conversation for a saved id", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    const id = (await save(a.projectId, null, CLIENT_ID)).rows[0]?.id;
    const { rows } = await find(a.projectId, VISITOR, CLIENT_ID);
    expect(rows).toEqual([{ conversation_id: id, reply: "Answer." }]);
  });

  it("returns the reply of that turn, not a later one", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    const id = (await save(a.projectId, null, CLIENT_ID)).rows[0]?.id ?? null;
    await db.asService("select public.save_chat_turn($1, $2, $3, 'Next?', 'Later answer.')", [
      a.projectId,
      id,
      VISITOR,
    ]);
    const { rows } = await find(a.projectId, VISITOR, CLIENT_ID);
    expect(rows).toEqual([{ conversation_id: id, reply: "Answer." }]);
  });

  it("returns nothing for another project", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    const b = await seedOwner(db, OWNER_B, "bbbb");
    await save(a.projectId, null, CLIENT_ID);
    expect((await find(b.projectId, VISITOR, CLIENT_ID)).rows).toEqual([]);
  });

  it("returns nothing for another visitor", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    await save(a.projectId, null, CLIENT_ID);
    expect((await find(a.projectId, "someone_else", CLIENT_ID)).rows).toEqual([]);
  });

  it("returns nothing for an unknown id", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    await save(a.projectId, null, CLIENT_ID);
    expect((await find(a.projectId, VISITOR, "00000000-0000-4000-8000-000000000000")).rows).toEqual(
      [],
    );
  });
});

describe("chat retry function security", () => {
  const FNS = [
    "public.save_chat_turn(uuid, uuid, text, text, text, uuid)",
    "public.find_chat_turn(uuid, text, uuid)",
  ];

  const canExecute = async (role: string, fn: string) =>
    (
      await db.pg.query<{ ok: boolean }>("select has_function_privilege($1, $2, 'EXECUTE') as ok", [
        role,
        fn,
      ])
    ).rows[0]?.ok;

  it.each(FNS)("only service_role may execute %s", async (fn) => {
    expect(await canExecute("service_role", fn)).toBe(true);
    expect(await canExecute("authenticated", fn)).toBe(false);
    expect(await canExecute("anon", fn)).toBe(false);
    expect(await canExecute("public", fn)).toBe(false);
  });

  it("refuses anon and owners calling them", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    await expect(
      db.asAnon("select * from public.find_chat_turn($1, $2, $3)", [
        a.projectId,
        VISITOR,
        CLIENT_ID,
      ]),
    ).rejects.toThrow(/permission denied/);
    await expect(
      db.asOwner(OWNER_A, "select * from public.find_chat_turn($1, $2, $3)", [
        a.projectId,
        VISITOR,
        CLIENT_ID,
      ]),
    ).rejects.toThrow(/permission denied/);
    await expect(
      db.asAnon("select public.save_chat_turn($1, null, $2, 'Q', 'A', $3)", [
        a.projectId,
        VISITOR,
        CLIENT_ID,
      ]),
    ).rejects.toThrow(/permission denied/);
  });

  it("makes both SECURITY INVOKER with an empty search_path", async () => {
    const { rows } = await db.pg.query<{ prosecdef: boolean; proconfig: string[] | null }>(
      `select prosecdef, proconfig from pg_proc
       where oid in ('public.save_chat_turn(uuid, uuid, text, text, text, uuid)'::regprocedure,
                     'public.find_chat_turn(uuid, text, uuid)'::regprocedure)`,
    );
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row.prosecdef).toBe(false);
      expect(row.proconfig).toContain('search_path=""');
    }
  });
});
