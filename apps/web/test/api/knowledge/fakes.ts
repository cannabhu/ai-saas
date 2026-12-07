import { vi } from "vitest";

export type Op = [method: string, ...args: unknown[]];
export interface Query {
  table: string;
  ops: Op[];
  /** The first op: select, insert, update or delete. */
  kind: string;
  /** `.eq(column, value)` filters, by column. */
  eq: Record<string, unknown>;
}
export interface Result {
  data: unknown;
  error: { message: string; code?: string } | null;
}
export type Responder = (query: Query) => Result;

/** A supabase-js query builder fake: records its chain, then asks `respond` for the result. */
function fakeQuery(table: string, respond: Responder, log: Query[]) {
  const query: Query = { table, ops: [], kind: "", eq: {} };
  log.push(query);
  const resolve = () => Promise.resolve(respond(query));
  const builder: Record<string | symbol, unknown> = new Proxy(
    {},
    {
      get(_t, prop) {
        if (prop === "then") {
          return (ok: (v: Result) => unknown, fail: (e: unknown) => unknown) =>
            resolve().then(ok, fail);
        }
        return (...args: unknown[]) => {
          const name = String(prop);
          query.ops.push([name, ...args]);
          if (!query.kind) query.kind = name;
          if (name === "eq") query.eq[String(args[0])] = args[1];
          return name === "maybeSingle" || name === "single" ? resolve() : builder;
        };
      },
    },
  );
  return builder;
}

export interface StorageState {
  /** Objects in the knowledge bucket: key → bytes. */
  files: Map<string, Uint8Array>;
  removed: string[];
  signed: string[];
  failSignedUrl: boolean;
  /** Storage outages (not a missing file) for info, download and remove. */
  failInfo: boolean;
  failDownload: boolean;
  failRemove: boolean;
}

/** What Storage answers for a missing object: HTTP 400 with `statusCode: "404"`. */
const missingObject = () =>
  Object.assign(new Error("Object not found"), { status: 400, statusCode: "404" });
/** A Storage outage. */
const storageDown = () =>
  Object.assign(new Error("storage down"), { status: 503, statusCode: "503" });

/**
 * A Supabase client fake (tables, rpc and Storage) driven by `respond`. `rpcResult`
 * answers every rpc but claim_storage_cleanup, which `claimResult` answers (no rows
 * queued by default).
 */
export function fakeClient(
  respond: Responder,
  rpcResult: () => Result = () => ({ data: null, error: null }),
  claimResult: () => Result = () => ({ data: [], error: null }),
) {
  const queries: Query[] = [];
  /** Every rpc but claim_storage_cleanup, which goes to `claimCalls`. */
  const rpcCalls: [string, Record<string, unknown>][] = [];
  const claimCalls: Record<string, unknown>[] = [];
  const storage: StorageState = {
    files: new Map(),
    removed: [],
    signed: [],
    failSignedUrl: false,
    failInfo: false,
    failDownload: false,
    failRemove: false,
  };
  const client = {
    from: vi.fn((table: string) => fakeQuery(table, respond, queries)),
    rpc: vi.fn(async (fn: string, args: Record<string, unknown>) => {
      if (fn === "claim_storage_cleanup") {
        claimCalls.push(args);
        return claimResult();
      }
      rpcCalls.push([fn, args]);
      return rpcResult();
    }),
    storage: {
      from: (bucket: string) => ({
        createSignedUploadUrl: async (key: string) => {
          if (storage.failSignedUrl) return { data: null, error: new Error("storage down") };
          storage.signed.push(`${bucket}/${key}`);
          return {
            data: {
              signedUrl: `https://storage.test/upload/${key}?token=t`,
              path: key,
              token: "t",
            },
            error: null,
          };
        },
        info: async (key: string) => {
          if (storage.failInfo) return { data: null, error: storageDown() };
          const file = storage.files.get(key);
          return file
            ? { data: { size: file.byteLength }, error: null }
            : { data: null, error: missingObject() };
        },
        download: async (key: string) => {
          if (storage.failDownload) return { data: null, error: storageDown() };
          const file = storage.files.get(key);
          return file
            ? { data: new Blob([file.slice().buffer as ArrayBuffer]), error: null }
            : { data: null, error: missingObject() };
        },
        remove: async (keys: string[]) => {
          if (storage.failRemove) return { data: null, error: storageDown() };
          storage.removed.push(...keys);
          for (const key of keys) storage.files.delete(key);
          return { data: [], error: null };
        },
      }),
    },
  };
  return { client, queries, rpcCalls, claimCalls, storage };
}

export const PROJECT_ID = "3f1c2b6e-8a4d-4c1e-9b7a-2d5e6f708192";
export const SOURCE_ID = "8b0d2e4a-1c3f-4a5b-9d7e-0f1a2b3c4d5e";
export const PROJECT = {
  id: PROJECT_ID,
  name: "Acme docs",
  publicKey: `pk_${"a".repeat(64)}`,
  messagesUsed: 0,
  periodStart: "2026-12-01T00:00:00+00:00",
  createdAt: "2026-12-05T10:00:00+00:00",
};
export const sourceRow = (overrides: Record<string, unknown> = {}) => ({
  id: SOURCE_ID,
  project_id: PROJECT_ID,
  title: "FAQ",
  type: "text",
  status: "processing",
  created_at: "2026-12-05T11:00:00+00:00",
  ...overrides,
});

export function jsonRequest(body: unknown, method = "POST"): Request {
  return new Request("http://localhost/api/x", {
    method,
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

export const params = (id: string) => ({ params: Promise.resolve({ id }) });
