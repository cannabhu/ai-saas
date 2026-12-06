// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "../../app/api/posthog-config/route";
import { readPostHogConfig } from "../../lib/posthog";

afterEach(() => vi.unstubAllEnvs());

describe("GET /api/posthog-config", () => {
  it("returns the key and host from env, uncached", async () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_test123");
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", "https://eu.i.posthog.com");
    const res = GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({
      config: { key: "phc_test123", host: "https://eu.i.posthog.com" },
    });
  });

  it("reads env at request time, not once", async () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_first");
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", "https://us.i.posthog.com");
    expect((await GET().json()).config.key).toBe("phc_first");
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_second");
    expect((await GET().json()).config.key).toBe("phc_second");
  });

  it("returns config: null when PostHog isn't set up", async () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", "");
    const res = GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ config: null });
  });
});

describe("readPostHogConfig", () => {
  it("trims values and a trailing slash on the host", () => {
    expect(
      readPostHogConfig({
        NEXT_PUBLIC_POSTHOG_KEY: " phc_x ",
        NEXT_PUBLIC_POSTHOG_HOST: "https://us.i.posthog.com/",
      }),
    ).toEqual({ key: "phc_x", host: "https://us.i.posthog.com" });
  });

  it.each([
    [{}],
    [{ NEXT_PUBLIC_POSTHOG_KEY: "phc_x" }],
    [{ NEXT_PUBLIC_POSTHOG_HOST: "https://us.i.posthog.com" }],
    [{ NEXT_PUBLIC_POSTHOG_KEY: "phc_x", NEXT_PUBLIC_POSTHOG_HOST: "not a url" }],
    [{ NEXT_PUBLIC_POSTHOG_KEY: "phc_x", NEXT_PUBLIC_POSTHOG_HOST: "javascript:alert(1)" }],
  ])("returns null for incomplete or invalid env %#", (env) => {
    expect(readPostHogConfig(env)).toBeNull();
  });
});

describe("readPostHogConfig warnings", () => {
  it("is quiet when neither is set, and warns once, by name, when half-set or invalid", async () => {
    const { resetPostHogConfigWarningsForTests } = await import("../../lib/posthog/config");
    resetPostHogConfigWarningsForTests();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    readPostHogConfig({});
    expect(warn).not.toHaveBeenCalled();

    readPostHogConfig({ NEXT_PUBLIC_POSTHOG_KEY: "phc_secretish" });
    readPostHogConfig({ NEXT_PUBLIC_POSTHOG_KEY: "phc_secretish" });
    readPostHogConfig({ NEXT_PUBLIC_POSTHOG_HOST: "https://eu.i.posthog.com" });
    readPostHogConfig({
      NEXT_PUBLIC_POSTHOG_KEY: "phc_secretish",
      NEXT_PUBLIC_POSTHOG_HOST: "eu.i.posthog.com",
    });
    const messages = warn.mock.calls.map(([m]) => String(m));
    expect(messages).toEqual([
      "PostHog is off: NEXT_PUBLIC_POSTHOG_KEY is set but NEXT_PUBLIC_POSTHOG_HOST is missing.",
      "PostHog is off: NEXT_PUBLIC_POSTHOG_HOST is set but NEXT_PUBLIC_POSTHOG_KEY is missing.",
      "PostHog is off: NEXT_PUBLIC_POSTHOG_HOST must be a full http(s) URL, e.g. https://eu.i.posthog.com.",
    ]);
    expect(messages.join(" ")).not.toContain("phc_secretish");
    warn.mockRestore();
  });
});

describe("only a public project token is ever served", () => {
  it.each(["phs_projectsecret", "phx_personalkey", "sk_live_other"])(
    "refuses %s, returns config: null and never echoes it",
    async (key) => {
      const { resetPostHogConfigWarningsForTests } = await import("../../lib/posthog/config");
      resetPostHogConfigWarningsForTests();
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", key);
      vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", "https://eu.i.posthog.com");
      const text = await GET().text();
      expect(JSON.parse(text)).toEqual({ config: null });
      expect(text).not.toContain(key);
      expect(warn).toHaveBeenCalledWith(
        "PostHog is off: NEXT_PUBLIC_POSTHOG_KEY must be the public project token (phc_…). PostHog stays off.",
      );
      expect(String(warn.mock.calls)).not.toContain(key);
      warn.mockRestore();
    },
  );
});

describe("PostHog regions", () => {
  it.each(["https://us.i.posthog.com", "https://eu.i.posthog.com"])("accepts %s", (host) => {
    expect(
      readPostHogConfig({ NEXT_PUBLIC_POSTHOG_KEY: "phc_x", NEXT_PUBLIC_POSTHOG_HOST: host }),
    ).toEqual({
      key: "phc_x",
      host,
    });
  });
});
