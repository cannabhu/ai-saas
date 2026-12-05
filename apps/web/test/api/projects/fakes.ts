import { vi } from "vitest";

export type Call = [method: string, ...args: unknown[]];
export interface Result {
  data: unknown;
  error: { message: string; code?: string } | null;
}

/**
 * A supabase-js query builder fake: every method records its call and chains;
 * awaiting the chain (or `.maybeSingle()`) resolves to `result`.
 */
export function fakeQuery(result: Result, calls: Call[]) {
  const query: Record<string | symbol, unknown> = new Proxy(
    {},
    {
      get(_target, prop) {
        if (prop === "then") {
          return (resolve: (v: Result) => unknown, reject: (e: unknown) => unknown) =>
            Promise.resolve(result).then(resolve, reject);
        }
        return (...args: unknown[]) => {
          calls.push([String(prop), ...args]);
          return prop === "maybeSingle" ? Promise.resolve(result) : query;
        };
      },
    },
  );
  return query;
}

/** An owner or service client fake. Set `next` before each call; read `calls` after. */
export function fakeClient() {
  const state = {
    next: { data: null, error: null } as Result,
    calls: [] as Call[],
  };
  const client = {
    from: vi.fn((table: string) => {
      state.calls.push(["from", table]);
      return fakeQuery(state.next, state.calls);
    }),
    rpc: vi.fn(async (fn: string, args: unknown) => {
      state.calls.push(["rpc", fn, args]);
      return state.next;
    }),
  };
  return { client, state };
}

export const PROJECT_ID = "3f1c2b6e-8a4d-4c1e-9b7a-2d5e6f708192";

export const ROW = {
  id: PROJECT_ID,
  name: "Acme docs",
  public_key: `pk_${"a".repeat(64)}`,
  messages_used: 0,
  period_start: "2026-12-01T00:00:00+00:00",
  created_at: "2026-12-05T10:00:00+00:00",
};

export const PROJECT = {
  id: PROJECT_ID,
  name: "Acme docs",
  publicKey: `pk_${"a".repeat(64)}`,
  messagesUsed: 0,
  periodStart: "2026-12-01T00:00:00+00:00",
  createdAt: "2026-12-05T10:00:00+00:00",
};

export function jsonRequest(method: string, body: unknown): Request {
  return new Request("http://localhost/api/projects", {
    method,
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

export const params = (id: string) => ({ params: Promise.resolve({ id }) });
