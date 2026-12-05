// @vitest-environment node
//
// Regression test for P3K-T09: a new user's first /dashboard load failed.
// Next.js memoizes identical GET fetches during one server render unless the
// request carries an AbortController signal (node_modules/next/dist/docs/app/
// api-reference/functions/fetch.md, "Memoization"). ensureAccount reads the
// account, inserts it, then reads it again with an identical GET, which got the
// memoized empty answer. This runs the real ensureAccount and real supabase-js
// clients over a fetch that memoizes the way Next documents.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const USER = "user_new_owner";
const auth = vi.fn(async () => ({ userId: USER, getToken: async () => "clerk.jwt" }));

vi.mock("server-only", () => ({}));
vi.mock("@clerk/nextjs/server", () => ({ auth }));

const { ensureAccount } = await import("../../lib/accounts/ensure-account");

type Row = { clerk_user_id: string; plan: string; created_at: string };

/** A tiny PostgREST for `accounts`, behind a fetch that memoizes like a Next render pass. */
function renderPassFetch() {
  const rows: Row[] = [];
  const memo = new Map<string, Response>();
  const network = vi.fn();

  function respond(method: string, url: URL, init?: RequestInit): Response {
    network(method, url.pathname);
    if (url.pathname !== "/rest/v1/accounts") return new Response("{}", { status: 404 });
    if (method === "POST") {
      const body = JSON.parse(String(init?.body)) as { clerk_user_id: string; plan: string };
      const input = Array.isArray(body) ? (body[0] as typeof body) : body;
      if (!rows.some((r) => r.clerk_user_id === input.clerk_user_id)) {
        rows.push({ ...input, created_at: "2026-12-05T20:00:00Z" });
      }
      return new Response(null, { status: 201 });
    }
    const id = url.searchParams.get("clerk_user_id")?.replace(/^eq\./, "");
    const found = rows.filter((r) => r.clerk_user_id === id);
    const headers = new Headers(init?.headers);
    if (headers.get("accept")?.includes("vnd.pgrst.object")) {
      return found[0]
        ? Response.json(found[0])
        : Response.json({ code: "PGRST116", message: "0 rows" }, { status: 406 });
    }
    return Response.json(found, { headers: { "content-range": `0-${found.length - 1}/*` } });
  }

  const fetchImpl = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const method = (init?.method ?? "GET").toUpperCase();
    // Next: GETs with the same URL and options are shared within a render,
    // unless they carry an AbortController signal.
    if (method === "GET" && !init?.signal) {
      const key = JSON.stringify([url.href, [...new Headers(init?.headers)].sort()]);
      const hit = memo.get(key);
      if (hit) return hit.clone();
      const response = respond(method, url, init);
      memo.set(key, response.clone());
      return response;
    }
    return respond(method, url, init);
  };

  return { fetchImpl, rows, network };
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://dev.supabase.test");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_test");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("a new owner's first dashboard load", () => {
  it("the render-pass fetch reproduces the bug: an identical GET after a write is stale", async () => {
    const { fetchImpl, rows } = renderPassFetch();
    const url = `https://dev.supabase.test/rest/v1/accounts?clerk_user_id=eq.${USER}`;
    const first = await (await fetchImpl(url)).json();
    rows.push({ clerk_user_id: USER, plan: "free", created_at: "x" });
    const second = await (await fetchImpl(url)).json();
    expect(first).toEqual([]);
    expect(second).toEqual([]); // memoized: the new row is invisible without an opt-out
  });

  it("creates the account and reads it back in the same render pass", async () => {
    const { fetchImpl, rows, network } = renderPassFetch();
    vi.stubGlobal("fetch", fetchImpl);

    const account = await ensureAccount();

    expect(account).toEqual({
      clerkUserId: USER,
      plan: "free",
      createdAt: "2026-12-05T20:00:00Z",
    });
    expect(rows).toHaveLength(1);
    // read (empty) → insert → read again, each one reaching the database.
    expect(network.mock.calls).toEqual([
      ["GET", "/rest/v1/accounts"],
      ["POST", "/rest/v1/accounts"],
      ["GET", "/rest/v1/accounts"],
    ]);
  });

  it("layout and page calling it at once both succeed", async () => {
    const { fetchImpl, rows } = renderPassFetch();
    vi.stubGlobal("fetch", fetchImpl);

    const [a, b] = await Promise.all([ensureAccount(), ensureAccount()]);
    expect(a.clerkUserId).toBe(USER);
    expect(b.clerkUserId).toBe(USER);
    expect(rows).toHaveLength(1);
  });
});
