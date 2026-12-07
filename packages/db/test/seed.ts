import type { TestDb } from "../supabase-pglite";

export const OWNER_A = "user_a";
export const OWNER_B = "user_b";

/** Every table, child tables last (the order rows are seeded in). */
export const TABLES = [
  "accounts",
  "projects",
  "widget_configs",
  "knowledge_sources",
  "knowledge_chunks",
  "conversations",
  "messages",
] as const;
export type Table = (typeof TABLES)[number];

/** Server-only tables with no owner data (no owner rows to seed). */
export const SYSTEM_TABLES = ["storage_cleanup"] as const;

export interface SeededOwner {
  projectId: string;
  sourceId: string;
  conversationId: string;
}

const EMBEDDING = `array_fill(0.1::real, array[1536])::extensions.vector`;

async function one(db: TestDb, sql: string, params: unknown[]): Promise<string> {
  const { rows } = await db.asService<{ id: string }>(sql, params);
  const id = rows[0]?.id;
  if (!id) throw new Error(`Seed insert returned no id: ${sql}`);
  return id;
}

/** Seeds one row in every table for an owner, as the server would (service role). */
export async function seedOwner(
  db: TestDb,
  ownerId: string,
  keySuffix: string,
): Promise<SeededOwner> {
  await db.asService("insert into public.accounts (clerk_user_id) values ($1)", [ownerId]);
  const projectId = await one(
    db,
    "insert into public.projects (owner_id, name, public_key) values ($1, $2, $3) returning id",
    [ownerId, `Project of ${ownerId}`, `pk_test${keySuffix}12345678`],
  );
  await db.asService("insert into public.widget_configs (project_id) values ($1)", [projectId]);
  const sourceId = await one(
    db,
    `insert into public.knowledge_sources (project_id, title, type, status)
     values ($1, 'FAQ', 'text', 'ready') returning id`,
    [projectId],
  );
  await db.asService(
    `insert into public.knowledge_chunks (project_id, source_id, content, embedding)
     values ($1, $2, 'We ship worldwide.', ${EMBEDDING})`,
    [projectId, sourceId],
  );
  const conversationId = await one(
    db,
    "insert into public.conversations (project_id, visitor_id) values ($1, 'visitor_1234') returning id",
    [projectId],
  );
  await db.asService(
    `insert into public.messages (conversation_id, role, body)
     values ($1, 'visitor', 'Do you ship?'), ($1, 'bot', 'Yes, worldwide.')`,
    [conversationId],
  );
  return { projectId, sourceId, conversationId };
}

/** Row count per table as seen by the superuser (no RLS). */
export async function countAll(db: TestDb): Promise<Record<Table, number>> {
  const counts = {} as Record<Table, number>;
  for (const table of TABLES) {
    const { rows } = await db.pg.query<{ n: number }>(
      `select count(*)::int as n from public.${table}`,
    );
    counts[table] = rows[0]?.n ?? 0;
  }
  return counts;
}

/** Empties every table (as the superuser), so one database can serve a whole test file. */
export async function resetData(db: TestDb): Promise<void> {
  await db.pg.exec(
    `truncate ${[...TABLES, ...SYSTEM_TABLES].map((t) => `public.${t}`).join(", ")} cascade`,
  );
}
