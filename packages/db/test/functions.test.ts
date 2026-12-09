import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "../supabase-pglite";
import type { TestDb } from "../supabase-pglite";
import { OWNER_A, OWNER_B, resetData, seedOwner } from "./seed";

// Limits are passed in, as the routes pass them from PLAN_LIMITS. These are
// small test values on purpose: the SQL must not know the real ones.
const MAX_PROJECTS = 2;
const MAX_SOURCES = 3;
const MONTHLY_LIMIT = 3;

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

interface ProjectRow {
  id: string;
  owner_id: string;
  name: string;
  public_key: string;
  messages_used: number;
  period_start: Date;
}

const createProject = (owner: string, name = "Docs", max = MAX_PROJECTS) =>
  db.asService<ProjectRow>("select * from public.create_project($1, $2, $3)", [owner, name, max]);

interface Reserve {
  accepted: boolean;
  source_id: string | null;
  reclaimed_storage_keys: string[];
}

const reserve = (projectId: string, type = "pdf", key: string | null = "k", max = MAX_SOURCES) =>
  db.asService<Reserve>("select * from public.reserve_knowledge_source($1, $2, $3, $4, $5)", [
    projectId,
    "Doc",
    type,
    type === "text" ? null : key,
    max,
  ]);

interface Consume {
  accepted: boolean;
  messages_used: number;
}

const consume = (projectId: string, limit = MONTHLY_LIMIT) =>
  db.asService<Consume>("select * from public.consume_message($1, $2)", [projectId, limit]);

const vectorLiteral = (head: number[]) => {
  const values = new Array<number>(1536).fill(0);
  head.forEach((v, i) => (values[i] = v));
  return `[${values.join(",")}]`;
};

function startOfMonthUtc(date = new Date()): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
}

describe("create_project", () => {
  it("creates the project, its default widget config and a pk_ key", async () => {
    const { rows } = await createProject(OWNER_A, "Acme");
    const project = rows[0];
    expect(project?.name).toBe("Acme");
    expect(project?.public_key).toMatch(/^pk_[0-9a-f]{64}$/);
    expect(project?.messages_used).toBe(0);
    expect(project?.period_start.getTime()).toBe(startOfMonthUtc().getTime());

    const config = await db.pg.query("select * from public.widget_configs where project_id = $1", [
      project?.id,
    ]);
    expect(config.rows).toHaveLength(1);
  });

  it("creates the account as free if it doesn't exist yet", async () => {
    await createProject("user_new");
    const { rows } = await db.pg.query<{ plan: string }>(
      "select plan from public.accounts where clerk_user_id = 'user_new'",
    );
    expect(rows[0]?.plan).toBe("free");
  });

  it("gives every project a different key", async () => {
    const one = await createProject(OWNER_A);
    const two = await createProject(OWNER_A);
    expect(one.rows[0]?.public_key).not.toBe(two.rows[0]?.public_key);
  });

  it("refuses at the limit with plan_limit", async () => {
    await createProject(OWNER_A);
    await createProject(OWNER_A);
    await expect(createProject(OWNER_A)).rejects.toThrow("plan_limit");
    const { rows } = await db.pg.query<{ n: number }>(
      "select count(*)::int as n from public.projects where owner_id = $1",
      [OWNER_A],
    );
    expect(rows[0]?.n).toBe(MAX_PROJECTS);
  });

  it("counts per owner", async () => {
    await createProject(OWNER_A, "A1", 1);
    await expect(createProject(OWNER_B, "B1", 1)).resolves.toBeDefined();
  });

  it("uses the limit it is given (Free = 1)", async () => {
    await createProject(OWNER_A, "Only", 1);
    await expect(createProject(OWNER_A, "Second", 1)).rejects.toThrow("plan_limit");
  });

  it("lets only one of two concurrent calls at the limit pass", async () => {
    await createProject(OWNER_A, "First");
    const results = await Promise.allSettled([
      createProject(OWNER_A, "Race 1"),
      createProject(OWNER_A, "Race 2"),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
  });

  it("refuses a missing or negative limit", async () => {
    await expect(createProject(OWNER_A, "X", -1)).rejects.toThrow(/non-negative/);
  });
});

describe("reserve_knowledge_source", () => {
  it("reserves a file as uploading and pasted text as processing", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa"); // 1 ready source
    const file = await reserve(a.projectId, "pdf", "a/file.pdf");
    const text = await reserve(a.projectId, "text");
    expect(file.rows[0]?.accepted).toBe(true);
    expect(text.rows[0]?.accepted).toBe(true);
    const { rows } = await db.pg.query<{ id: string; status: string }>(
      "select id, status from public.knowledge_sources where id = any($1::uuid[])",
      [[file.rows[0]?.source_id, text.rows[0]?.source_id]],
    );
    const status = Object.fromEntries(rows.map((r) => [r.id, r.status]));
    expect(status[file.rows[0]?.source_id ?? ""]).toBe("uploading");
    expect(status[text.rows[0]?.source_id ?? ""]).toBe("processing");
  });

  it("refuses at the limit without inserting", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa"); // 1 of 3
    await reserve(a.projectId, "pdf", "k2");
    await reserve(a.projectId, "pdf", "k3");
    const refused = await reserve(a.projectId, "pdf", "k4");
    expect(refused.rows[0]).toEqual({
      accepted: false,
      source_id: null,
      reclaimed_storage_keys: [],
    });
    const { rows } = await db.pg.query<{ n: number }>(
      "select count(*)::int as n from public.knowledge_sources where project_id = $1",
      [a.projectId],
    );
    expect(rows[0]?.n).toBe(MAX_SOURCES);
  });

  it("reclaims uploads older than 2 hours, even when the project is at the limit", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    await reserve(a.projectId, "pdf", "stale.pdf");
    await reserve(a.projectId, "md", "fresh.md");
    await db.pg.query(
      "update public.knowledge_sources set created_at = now() - interval '2 hours 1 minute' where storage_key = 'stale.pdf'",
    );
    // Not stale yet: just under 2 hours.
    await db.pg.query(
      "update public.knowledge_sources set created_at = now() - interval '1 hour 59 minutes' where storage_key = 'fresh.md'",
    );

    const result = await reserve(a.projectId, "txt", "new.txt");
    expect(result.rows[0]?.accepted).toBe(true);
    expect(result.rows[0]?.reclaimed_storage_keys).toEqual(["stale.pdf"]);
    const { rows } = await db.pg.query<{ storage_key: string | null }>(
      "select storage_key from public.knowledge_sources where project_id = $1 order by storage_key",
      [a.projectId],
    );
    expect(rows.map((r) => r.storage_key)).toEqual(["fresh.md", "new.txt", null]);
  });

  it("keeps the reclaim when the reservation is refused", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    await reserve(a.projectId, "pdf", "stale.pdf");
    await db.pg.query(
      "update public.knowledge_sources set created_at = now() - interval '3 hours' where storage_key = 'stale.pdf'",
    );
    const result = await reserve(a.projectId, "pdf", "new.pdf", 1); // limit 1, ready source fills it
    expect(result.rows[0]).toEqual({
      accepted: false,
      source_id: null,
      reclaimed_storage_keys: ["stale.pdf"],
    });
    const { rows } = await db.pg.query<{ n: number }>(
      "select count(*)::int as n from public.knowledge_sources where storage_key = 'stale.pdf'",
    );
    expect(rows[0]?.n).toBe(0);
  });

  it("never reclaims another project's uploads or non-uploading rows", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    const b = await seedOwner(db, OWNER_B, "bbbb");
    await reserve(b.projectId, "pdf", "b-stale.pdf");
    await db.pg.query("update public.knowledge_sources set created_at = now() - interval '1 day'");
    const result = await reserve(a.projectId, "pdf", "a.pdf");
    expect(result.rows[0]?.reclaimed_storage_keys).toEqual([]);
    const { rows } = await db.pg.query<{ n: number }>(
      "select count(*)::int as n from public.knowledge_sources",
    );
    expect(rows[0]?.n).toBe(4); // a: ready + a.pdf, b: ready + b-stale.pdf
  });

  it("raises not_found for an unknown project", async () => {
    await expect(reserve("00000000-0000-4000-8000-000000000000")).rejects.toThrow("not_found");
  });
});

describe("consume_message", () => {
  it("counts up to the limit, then refuses without counting", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    for (let i = 1; i <= MONTHLY_LIMIT; i++) {
      expect((await consume(a.projectId)).rows[0]).toEqual({ accepted: true, messages_used: i });
    }
    expect((await consume(a.projectId)).rows[0]).toEqual({
      accepted: false,
      messages_used: MONTHLY_LIMIT,
    });
    const { rows } = await db.pg.query<{ messages_used: number }>(
      "select messages_used from public.projects where id = $1",
      [a.projectId],
    );
    expect(rows[0]?.messages_used).toBe(MONTHLY_LIMIT);
  });

  it("lets only one of two concurrent calls at the limit pass", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    await db.pg.query(
      "update public.projects set messages_used = $1, period_start = $2 where id = $3",
      [MONTHLY_LIMIT - 1, startOfMonthUtc(), a.projectId],
    );
    const results = await Promise.all([consume(a.projectId), consume(a.projectId)]);
    expect(results.map((r) => r.rows[0]?.accepted).sort()).toEqual([false, true]);
  });

  it("resets the count when a new month has started", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    await db.pg.query(
      "update public.projects set messages_used = $1, period_start = date_trunc('month', now(), 'UTC') - interval '1 month' where id = $2",
      [MONTHLY_LIMIT, a.projectId],
    );
    expect((await consume(a.projectId)).rows[0]).toEqual({ accepted: true, messages_used: 1 });
    const { rows } = await db.pg.query<{ period_start: Date }>(
      "select period_start from public.projects where id = $1",
      [a.projectId],
    );
    expect(rows[0]?.period_start.getTime()).toBe(startOfMonthUtc().getTime());
  });

  it("reports 0 used after rollover when the limit is 0", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    await db.pg.query(
      "update public.projects set messages_used = 5, period_start = now() - interval '2 months' where id = $1",
      [a.projectId],
    );
    expect((await consume(a.projectId, 0)).rows[0]).toEqual({ accepted: false, messages_used: 0 });
  });

  it("raises not_found for an unknown project", async () => {
    await expect(consume("00000000-0000-4000-8000-000000000000")).rejects.toThrow("not_found");
  });
});

describe("save_chat_turn", () => {
  const save = (projectId: string, conversationId: string | null, visitor = "visitor_1234") =>
    db.asService<{ id: string }>(
      "select public.save_chat_turn($1, $2, $3, 'Question?', 'Answer.') as id",
      [projectId, conversationId, visitor],
    );

  it("creates a conversation on the first turn and stores both messages in order", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    const id = (await save(a.projectId, null, "visitor_new")).rows[0]?.id;
    expect(id).toBeTruthy();
    const { rows } = await db.pg.query<{ role: string; body: string }>(
      "select role, body from public.messages where conversation_id = $1 order by created_at",
      [id],
    );
    expect(rows).toEqual([
      { role: "visitor", body: "Question?" },
      { role: "bot", body: "Answer." },
    ]);
  });

  it("appends to a given conversation", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    const id = (await save(a.projectId, a.conversationId)).rows[0]?.id;
    expect(id).toBe(a.conversationId);
    const { rows } = await db.pg.query<{ n: number }>(
      "select count(*)::int as n from public.messages where conversation_id = $1",
      [a.conversationId],
    );
    expect(rows[0]?.n).toBe(4);
  });

  it("refuses another project's conversation", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    const b = await seedOwner(db, OWNER_B, "bbbb");
    await expect(save(a.projectId, b.conversationId)).rejects.toThrow("not_found");
  });

  it("refuses another visitor's conversation", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    await expect(save(a.projectId, a.conversationId, "someone_else")).rejects.toThrow("not_found");
  });
});

describe("match_chunks", () => {
  interface Match {
    content: string;
    similarity: number;
  }
  const match = (projectId: string, query: number[], count = 5) =>
    db.asService<Match>(
      "select content, similarity from public.match_chunks($1, $2::extensions.vector, $3)",
      [projectId, vectorLiteral(query), count],
    );

  async function addChunk(projectId: string, sourceId: string, content: string, head: number[]) {
    await db.asService(
      "insert into public.knowledge_chunks (project_id, source_id, content, embedding) values ($1, $2, $3, $4::extensions.vector)",
      [projectId, sourceId, content, vectorLiteral(head)],
    );
  }

  async function addSource(projectId: string, status: string) {
    const { rows } = await db.asService<{ id: string }>(
      "insert into public.knowledge_sources (project_id, title, type, status) values ($1, 'S', 'text', $2) returning id",
      [projectId, status],
    );
    return rows[0]?.id ?? "";
  }

  it("orders by cosine similarity and respects the count", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    await addChunk(a.projectId, a.sourceId, "exact", [1, 0]);
    await addChunk(a.projectId, a.sourceId, "close", [1, 0.2]);
    await addChunk(a.projectId, a.sourceId, "far", [0, 1]);
    const { rows } = await match(a.projectId, [1, 0], 2);
    expect(rows.map((r) => r.content)).toEqual(["exact", "close"]);
    expect(rows[0]?.similarity).toBeCloseTo(1, 5);
  });

  it("never returns another project's chunks", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    const b = await seedOwner(db, OWNER_B, "bbbb");
    await addChunk(b.projectId, b.sourceId, "secret of B", [1, 0]);
    await addChunk(a.projectId, a.sourceId, "A's own", [0, 1]);
    const { rows } = await match(a.projectId, [1, 0], 50);
    expect(rows.map((r) => r.content)).not.toContain("secret of B");
    expect(rows.map((r) => r.content)).toContain("A's own");
  });

  it.each(["uploading", "processing", "failed"])("skips chunks of %s sources", async (status) => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    const sourceId = await addSource(a.projectId, status);
    await addChunk(a.projectId, sourceId, "not ready", [1, 0]);
    const { rows } = await match(a.projectId, [1, 0], 50);
    expect(rows.map((r) => r.content)).not.toContain("not ready");
  });

  it("returns nothing for a count of 0", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    expect((await match(a.projectId, [1, 0], 0)).rows).toEqual([]);
  });
});

describe("owner_activity", () => {
  interface Activity {
    project_id: string;
    messages_used: number;
    knowledge_sources: number;
    conversations: number;
  }

  it("returns only the caller's projects with their counts", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    await seedOwner(db, OWNER_B, "bbbb");
    await consume(a.projectId);
    await consume(a.projectId);
    const { rows } = await db.asOwner<Activity>(
      OWNER_A,
      "select project_id, messages_used, knowledge_sources, conversations from public.owner_activity()",
    );
    expect(rows).toEqual([
      { project_id: a.projectId, messages_used: 2, knowledge_sources: 1, conversations: 1 },
    ]);
  });

  it("shows 0 messages used once the month has turned", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    await db.pg.query(
      "update public.projects set messages_used = 7, period_start = now() - interval '40 days' where id = $1",
      [a.projectId],
    );
    const { rows } = await db.asOwner<Activity>(
      OWNER_A,
      "select messages_used from public.owner_activity()",
    );
    expect(rows[0]?.messages_used).toBe(0);
  });

  it("is SECURITY INVOKER", async () => {
    const { rows } = await db.pg.query<{ prosecdef: boolean }>(
      "select prosecdef from pg_proc where proname = 'owner_activity'",
    );
    expect(rows[0]?.prosecdef).toBe(false);
  });
});

describe("function security", () => {
  const SERVICE_ONLY = [
    "public.create_project(text, text, integer)",
    "public.reserve_knowledge_source(uuid, text, text, text, integer)",
    "public.consume_message(uuid, integer)",
    "public.save_chat_turn(uuid, uuid, text, text, text)",
    "public.match_chunks(uuid, extensions.vector, integer)",
  ];

  const canExecute = async (role: string, fn: string) =>
    (
      await db.pg.query<{ ok: boolean }>("select has_function_privilege($1, $2, 'EXECUTE') as ok", [
        role,
        fn,
      ])
    ).rows[0]?.ok;

  it.each(SERVICE_ONLY)("only service_role may execute %s", async (fn) => {
    expect(await canExecute("service_role", fn)).toBe(true);
    expect(await canExecute("authenticated", fn)).toBe(false);
    expect(await canExecute("anon", fn)).toBe(false);
    expect(await canExecute("public", fn)).toBe(false);
  });

  it("only authenticated may execute owner_activity", async () => {
    const fn = "public.owner_activity()";
    expect(await canExecute("authenticated", fn)).toBe(true);
    expect(await canExecute("anon", fn)).toBe(false);
    expect(await canExecute("service_role", fn)).toBe(false);
    expect(await canExecute("public", fn)).toBe(false);
  });

  it("refuses an owner calling a service-only function", async () => {
    const a = await seedOwner(db, OWNER_A, "aaaa");
    await expect(
      db.asOwner(OWNER_A, "select * from public.consume_message($1, 1000000)", [a.projectId]),
    ).rejects.toThrow(/permission denied/);
    await expect(
      db.asOwner(OWNER_A, "select * from public.create_project($1, 'X', 100)", [OWNER_A]),
    ).rejects.toThrow(/permission denied/);
  });

  it("refuses anon calling any of the functions", async () => {
    await expect(db.asAnon("select * from public.owner_activity()")).rejects.toThrow(
      /permission denied/,
    );
    await expect(
      db.asAnon("select * from public.create_project('user_x', 'X', 100)"),
    ).rejects.toThrow(/permission denied/);
  });

  it("makes every new function SECURITY INVOKER with an empty search_path", async () => {
    const { rows } = await db.pg.query<{
      proname: string;
      prosecdef: boolean;
      proconfig: string[] | null;
    }>(
      `select proname, prosecdef, proconfig from pg_proc
       where proname in ('create_project', 'reserve_knowledge_source', 'consume_message',
                         'save_chat_turn', 'match_chunks', 'owner_activity', 'find_chat_turn')`,
    );
    // save_chat_turn has two overloads (5 and 6 args) until the 5-arg one is dropped.
    expect(rows).toHaveLength(8);
    for (const row of rows) {
      expect(row.prosecdef, row.proname).toBe(false);
      expect(row.proconfig, row.proname).toContain('search_path=""');
    }
  });
});
