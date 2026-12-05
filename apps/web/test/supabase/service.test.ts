// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const createClient = vi.fn<(...args: unknown[]) => unknown>(() => ({ rpc: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@supabase/supabase-js", () => ({ createClient }));

const { createServiceClient } = await import("../../lib/supabase/service");
const { MissingEnvError } = await import("../../lib/supabase/errors");
const { uncachedFetch } = await import("../../lib/supabase/fetch");

interface ServiceOptions {
  auth: { persistSession: boolean; autoRefreshToken: boolean; detectSessionInUrl: boolean };
  accessToken?: unknown;
  global?: { fetch?: unknown };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://dev.supabase.test");
  vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_test");
});

describe("createServiceClient", () => {
  it("opts every request out of Next's fetch memoization", () => {
    createServiceClient();
    const [, , options] = createClient.mock.calls[0] as [string, string, ServiceOptions];
    expect(options.global?.fetch).toBe(uncachedFetch);
  });

  it("uses the secret key with no session persistence", () => {
    createServiceClient();
    const [url, key, options] = createClient.mock.calls[0] as [string, string, ServiceOptions];
    expect(url).toBe("https://dev.supabase.test");
    expect(key).toBe("sb_secret_test");
    expect(options.auth).toEqual({
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    });
    expect(options.accessToken).toBeUndefined();
  });

  it("fails fast when SUPABASE_SECRET_KEY is missing", () => {
    vi.stubEnv("SUPABASE_SECRET_KEY", "");
    expect(() => createServiceClient()).toThrow(MissingEnvError);
    expect(() => createServiceClient()).toThrow(/SUPABASE_SECRET_KEY/);
    expect(createClient).not.toHaveBeenCalled();
  });

  it("fails fast when the Supabase URL is missing", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    expect(() => createServiceClient()).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
  });
});
