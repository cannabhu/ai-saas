// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { uncachedFetch } from "../../lib/supabase/fetch";

const fetchMock = vi.fn(async () => new Response("[]"));

beforeEach(() => {
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const initOf = (call: number) => (fetchMock.mock.calls[call] as unknown[])[1] as RequestInit;

describe("uncachedFetch", () => {
  it("adds no-store and a signal to every request, keeping the caller's options", async () => {
    await uncachedFetch("https://db.test/rest/v1/accounts", {
      method: "GET",
      headers: { apikey: "k" },
    });
    const init = initOf(0);
    expect(init.cache).toBe("no-store");
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(init.method).toBe("GET");
    expect(init.headers).toEqual({ apikey: "k" });
  });

  it("uses a fresh signal per request", async () => {
    await uncachedFetch("https://db.test/a");
    await uncachedFetch("https://db.test/a");
    expect(initOf(0).signal).not.toBe(initOf(1).signal);
  });

  it("keeps a caller's own signal (which opts out too)", async () => {
    const own = new AbortController().signal;
    await uncachedFetch("https://db.test/a", { signal: own });
    expect(initOf(0).signal).toBe(own);
  });

  it("overrides a cache option that would store the response", async () => {
    await uncachedFetch("https://db.test/a", { cache: "force-cache" });
    expect(initOf(0).cache).toBe("no-store");
  });

  it("calls the current global fetch (Next's patched one), not a copy taken at import", async () => {
    const later = vi.fn(async () => new Response("[]"));
    vi.stubGlobal("fetch", later);
    await uncachedFetch("https://db.test/a");
    expect(later).toHaveBeenCalledOnce();
  });
});
