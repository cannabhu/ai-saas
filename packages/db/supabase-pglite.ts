// Test helper: an in-memory Postgres (pglite) that looks enough like Supabase
// to run our migrations and test RLS, grants and functions.
//
//   const db = await createTestDb();
//   await db.asService("insert into public.accounts (clerk_user_id) values ($1)", ["user_a"]);
//   const { rows } = await db.asOwner("user_a", "select * from public.projects");
//   await db.close();
//
// Never point this at a real Supabase project; it is for Vitest only.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import type { Results } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";

export type ApiRole = "anon" | "authenticated" | "service_role";

/** Bind parameters for a query. */
export type QueryParams = readonly unknown[];

export interface TestDb {
  /** The raw database, connected as the superuser `postgres` (like a migration). */
  readonly pg: PGlite;
  /**
   * Runs one statement as `role`, with `request.jwt.claims` set to `{ role, sub }`
   * (no `sub` when `sub` is null), inside its own transaction. Errors roll back and throw.
   */
  asRole<T = Record<string, unknown>>(
    role: ApiRole,
    sub: string | null,
    sql: string,
    params?: QueryParams,
  ): Promise<Results<T>>;
  /** Runs as `authenticated` with the given Clerk user id as `sub`. */
  asOwner<T = Record<string, unknown>>(
    sub: string,
    sql: string,
    params?: QueryParams,
  ): Promise<Results<T>>;
  /** Runs as `anon`, with no `sub`. */
  asAnon<T = Record<string, unknown>>(sql: string, params?: QueryParams): Promise<Results<T>>;
  /** Runs as `service_role` (bypasses RLS, like the server's secret key). */
  asService<T = Record<string, unknown>>(sql: string, params?: QueryParams): Promise<Results<T>>;
  close(): Promise<void>;
}

export const MIGRATIONS_DIR = fileURLToPath(new URL("../../supabase/migrations/", import.meta.url));

// What a fresh Supabase project has before our migrations: the API roles,
// the `auth`, `extensions` and `storage` schemas, `auth.jwt()`, and default privileges
// that grant API roles everything on new objects in `public`.
const SUPABASE_STUB = `
  create role anon nologin noinherit;
  create role authenticated nologin noinherit;
  create role service_role nologin noinherit bypassrls;

  create schema extensions;
  grant usage on schema extensions to anon, authenticated, service_role;

  create schema auth;
  grant usage on schema auth to anon, authenticated, service_role;

  create function auth.jwt() returns jsonb
  language sql stable
  as $$
    select coalesce(
      nullif(current_setting('request.jwt.claim', true), ''),
      nullif(current_setting('request.jwt.claims', true), '')
    )::jsonb
  $$;
  grant execute on function auth.jwt() to anon, authenticated, service_role;

  -- Storage: the columns our migrations use, and objects with RLS on and no
  -- policies (a fresh project: only service_role, which bypasses RLS, gets in).
  create schema storage;
  grant usage on schema storage to anon, authenticated, service_role;
  create table storage.buckets (
    id text primary key,
    name text not null,
    owner uuid,
    public boolean default false,
    file_size_limit bigint,
    allowed_mime_types text[],
    created_at timestamptz default now(),
    updated_at timestamptz default now()
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets (id),
    name text,
    owner_id text,
    created_at timestamptz default now()
  );
  alter table storage.objects enable row level security;
  grant all on storage.buckets, storage.objects to anon, authenticated, service_role;

  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`;

/** Migration files in apply order (their names start with a UTC timestamp). */
export async function listMigrations(dir: string = MIGRATIONS_DIR): Promise<string[]> {
  const names = await readdir(dir);
  return names.filter((name) => name.endsWith(".sql")).sort();
}

/** Starts a fresh in-memory database with the Supabase stub and every migration applied. */
export async function createTestDb(options: { migrationsDir?: string } = {}): Promise<TestDb> {
  const dir = options.migrationsDir ?? MIGRATIONS_DIR;
  const pg = await PGlite.create({ extensions: { vector } });
  await pg.exec(SUPABASE_STUB);

  for (const name of await listMigrations(dir)) {
    const sql = await readFile(path.join(dir, name), "utf8");
    try {
      await pg.exec(sql);
    } catch (error) {
      throw new Error(
        `Migration ${name} failed: ${error instanceof Error ? error.message : String(error)}`,
        {
          cause: error,
        },
      );
    }
  }

  const asRole: TestDb["asRole"] = (role, sub, sql, params = []) => {
    const claims = JSON.stringify(sub === null ? { role } : { role, sub });
    return pg.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claims', $1, true)", [claims]);
      // `role` is one of three fixed names, never user input.
      await tx.exec(`set local role ${role}`);
      return tx.query(sql, [...params]);
    });
  };

  return {
    pg,
    asRole,
    asOwner: (sub, sql, params) => asRole("authenticated", sub, sql, params),
    asAnon: (sql, params) => asRole("anon", null, sql, params),
    asService: (sql, params) => asRole("service_role", null, sql, params),
    close: () => pg.close(),
  };
}
