import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "../supabase-pglite";
import type { TestDb } from "../supabase-pglite";
import { OWNER_A, OWNER_B, countAll, resetData, seedOwner } from "./seed";
import type { SeededOwner } from "./seed";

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

describe("cascades", () => {
  it("deleting a project removes its config, sources, chunks, conversations and messages", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    await seedOwner(db, OWNER_B, "bbbb");

    const { affectedRows } = await db.asOwner(
      OWNER_A,
      "delete from public.projects where id = $1",
      [a.projectId],
    );
    expect(affectedRows).toBe(1);

    expect(await countAll(db)).toEqual({
      accounts: 2,
      projects: 1,
      widget_configs: 1,
      knowledge_sources: 1,
      knowledge_chunks: 1,
      conversations: 1,
      messages: 2,
    });
  });

  it("deleting a source removes its chunks", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    await db.asService("delete from public.knowledge_sources where id = $1", [a.sourceId]);
    const counts = await countAll(db);
    expect(counts.knowledge_sources).toBe(0);
    expect(counts.knowledge_chunks).toBe(0);
  });
});

describe("constraints", () => {
  it("fills widget config defaults that match the shared contract", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    const { rows } = await db.pg.query(
      "select * from public.widget_configs where project_id = $1",
      [a.projectId],
    );
    expect(rows[0]).toEqual({
      project_id: a.projectId,
      button_color: "#000000",
      position: "bottom-right",
      label: "Chat with us",
      animation: "fade",
      header_text: "How can we help?",
      show_badge: true,
    });
  });

  it("defaults a new account to free", async () => {
    await db.asService("insert into public.accounts (clerk_user_id) values ('user_new')");
    const { rows } = await db.pg.query<{ plan: string }>(
      "select plan from public.accounts where clerk_user_id = 'user_new'",
    );
    expect(rows[0]?.plan).toBe("free");
  });

  type Case = [name: string, sql: string, params: (s: SeededOwner) => unknown[]];
  const project = (s: SeededOwner) => [s.projectId];
  const none = () => [];
  const cases: Case[] = [
    ["plan", "insert into public.accounts (clerk_user_id, plan) values ('u', 'enterprise')", none],
    [
      "source type",
      "insert into public.knowledge_sources (project_id, title, type, storage_key, status) values ($1, 't', 'docx', 'k', 'ready')",
      project,
    ],
    [
      "source status",
      "insert into public.knowledge_sources (project_id, title, type, status) values ($1, 't', 'text', 'done')",
      project,
    ],
    [
      "file without storage key",
      "insert into public.knowledge_sources (project_id, title, type, status) values ($1, 't', 'pdf', 'ready')",
      project,
    ],
    [
      "text with storage key",
      "insert into public.knowledge_sources (project_id, title, type, storage_key, status) values ($1, 't', 'text', 'k', 'ready')",
      project,
    ],
    [
      "message role",
      "insert into public.messages (conversation_id, role, body) values ($1, 'admin', 'x')",
      (s) => [s.conversationId],
    ],
    [
      "position",
      "update public.widget_configs set position = 'center' where project_id = $1",
      project,
    ],
    [
      "animation",
      "update public.widget_configs set animation = 'spin' where project_id = $1",
      project,
    ],
    [
      "color",
      "update public.widget_configs set button_color = 'red' where project_id = $1",
      project,
    ],
    [
      "public key prefix",
      "update public.projects set public_key = 'sk_abcdefgh1234' where id = $1",
      project,
    ],
  ];

  it.each(cases)("rejects a bad %s", async (_name, sql, params) => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    await expect(db.asService(sql, params(a))).rejects.toThrow(/violates check constraint/);
  });

  it("rejects a duplicate public key", async () => {
    await seedOwner(db, OWNER_A, "same");
    await expect(seedOwner(db, OWNER_B, "same")).rejects.toThrow(/duplicate key/);
  });

  it("rejects a chunk whose project differs from its source's", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    const b = await seedOwner(db, OWNER_B, "bbbb");
    await expect(
      db.asService(
        `insert into public.knowledge_chunks (project_id, source_id, content, embedding)
         values ($1, $2, 'x', array_fill(0.1::real, array[1536])::extensions.vector)`,
        [b.projectId, a.sourceId],
      ),
    ).rejects.toThrow(/foreign key/);
  });
});
