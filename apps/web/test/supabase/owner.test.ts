// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const createClient = vi.fn<(...args: unknown[]) => unknown>(() => ({ from: vi.fn() }));
const auth = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("@supabase/supabase-js", () => ({ createClient }));
vi.mock("@clerk/nextjs/server", () => ({ auth }));

const { createOwnerClient } = await import("../../lib/supabase/owner");
const { MissingEnvError, NotSignedInError } = await import("../../lib/supabase/errors");
const { uncachedFetch } = await import("../../lib/supabase/fetch");

interface OwnerOptions {
  accessToken: () => Promise<string>;
  auth?: unknown;
  global?: { fetch?: unknown };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://dev.supabase.test");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_must_not_be_used");
});

describe("createOwnerClient", () => {
  it("opts every request out of Next's fetch memoization", async () => {
    auth.mockResolvedValue({ userId: "user_123", getToken: vi.fn() });
    await createOwnerClient();
    const [, , options] = createClient.mock.calls[0] as [string, string, OwnerOptions];
    expect(options.global?.fetch).toBe(uncachedFetch);
  });

  it("uses the publishable key and passes the Clerk session token", async () => {
    const getToken = vi.fn().mockResolvedValue("clerk.jwt.token");
    auth.mockResolvedValue({ userId: "user_123", getToken });

    await createOwnerClient();

    expect(createClient).toHaveBeenCalledTimes(1);
    const [url, key, options] = createClient.mock.calls[0] as [string, string, OwnerOptions];
    expect(url).toBe("https://dev.supabase.test");
    expect(key).toBe("sb_publishable_test");
    expect(key).not.toBe("sb_secret_must_not_be_used");
    await expect(options.accessToken()).resolves.toBe("clerk.jwt.token");
    expect(getToken).toHaveBeenCalled();
  });

  it("asks Clerk for the token on every request", async () => {
    const getToken = vi.fn().mockResolvedValueOnce("first").mockResolvedValueOnce("refreshed");
    auth.mockResolvedValue({ userId: "user_123", getToken });

    await createOwnerClient();
    const [, , options] = createClient.mock.calls[0] as [string, string, OwnerOptions];
    await expect(options.accessToken()).resolves.toBe("first");
    await expect(options.accessToken()).resolves.toBe("refreshed");
  });

  it("throws NotSignedInError when nobody is signed in", async () => {
    auth.mockResolvedValue({ userId: null, getToken: vi.fn().mockResolvedValue(null) });
    await expect(createOwnerClient()).rejects.toBeInstanceOf(NotSignedInError);
    expect(createClient).not.toHaveBeenCalled();
  });

  it("fails the request with NotSignedInError if the session ends", async () => {
    auth.mockResolvedValue({ userId: "user_123", getToken: vi.fn().mockResolvedValue(null) });
    await createOwnerClient();
    const [, , options] = createClient.mock.calls[0] as [string, string, OwnerOptions];
    await expect(options.accessToken()).rejects.toBeInstanceOf(NotSignedInError);
  });

  it("fails fast when the Supabase URL or publishable key is missing", async () => {
    auth.mockResolvedValue({ userId: "user_123", getToken: vi.fn() });
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    await expect(createOwnerClient()).rejects.toThrow(MissingEnvError);
    await expect(createOwnerClient()).rejects.toThrow(/NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/);

    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    await expect(createOwnerClient()).rejects.toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
  });
});
