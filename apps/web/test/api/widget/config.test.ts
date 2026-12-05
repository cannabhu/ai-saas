// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_WIDGET_CONFIG } from "@askwell/shared";
import type { ProtectResult } from "../../../lib/arcjet";

type Result = { data: unknown; error: { message: string } | null };

const calls: unknown[][] = [];
const result: { next: Result } = { next: { data: null, error: null } };
const maybeSingle = vi.fn(async () => result.next);
const service = {
  from: vi.fn((table: string) => {
    calls.push(["from", table]);
    const query = {
      select: (columns: string) => (calls.push(["select", columns]), query),
      eq: (column: string, value: string) => (calls.push(["eq", column, value]), query),
      maybeSingle,
    };
    return query;
  }),
};

vi.mock("server-only", () => ({}));
vi.mock("../../../lib/supabase", () => ({ createServiceClient: vi.fn(() => service) }));
const protectConfig = vi.fn<(req: Request, input: { key: string }) => Promise<ProtectResult>>(
  async () => ({ allowed: true }),
);
vi.mock("../../../lib/arcjet", () => ({ protectConfig }));

const { GET, OPTIONS } = await import("../../../app/api/widget/config/route");

const KEY = `pk_${"c".repeat(64)}`;
const STORED = {
  button_color: "#ff0066",
  position: "top-left",
  label: "Questions?",
  animation: "slide",
  header_text: "Ask Acme",
  show_badge: false,
};
const CUSTOM = {
  buttonColor: "#ff0066",
  position: "top-left",
  label: "Questions?",
  animation: "slide",
  headerText: "Ask Acme",
  showBadge: false,
};

const get = (query: string) => GET(new Request(`https://app.test/api/widget/config${query}`));
const row = (plan: string, config: typeof STORED | null = STORED) => ({
  data: { widget_configs: config, accounts: { plan } },
  error: null,
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  calls.length = 0;
  result.next = { data: null, error: null };
});

describe("GET /api/widget/config", () => {
  it("Free: defaults with the badge, even when the stored config differs", async () => {
    result.next = row("free");
    const response = await get(`?key=${KEY}`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ config: DEFAULT_WIDGET_CONFIG });
  });

  it("Pro: the stored config, badge hidden", async () => {
    result.next = row("pro");
    const response = await get(`?key=${KEY}`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ config: CUSTOM });
  });

  it("looks the project up by public key only", async () => {
    result.next = row("pro");
    await get(`?key=${KEY}`);
    expect(calls).toContainEqual(["from", "projects"]);
    expect(calls).toContainEqual(["eq", "public_key", KEY]);
    expect(calls.filter((c) => c[0] === "eq")).toHaveLength(1);
  });

  it("returns only widget config fields: no ids, owner or counts", async () => {
    result.next = {
      data: {
        widget_configs: STORED,
        accounts: { plan: "pro" },
        id: "3f1c2b6e-8a4d-4c1e-9b7a-2d5e6f708192",
        owner_id: "user_a",
        messages_used: 42,
      },
      error: null,
    };
    const response = await get(`?key=${KEY}`);
    const body = (await response.json()) as { config: Record<string, unknown> };
    expect(Object.keys(body)).toEqual(["config"]);
    expect(Object.keys(body.config).sort()).toEqual(Object.keys(CUSTOM).sort());
    const text = JSON.stringify(body);
    for (const leak of ["3f1c2b6e", "user_a", "42", "plan", KEY]) {
      expect(text).not.toContain(leak);
    }
    // And the query never asks for them.
    const select = calls.find((c) => c[0] === "select")?.[1] as string;
    expect(select).not.toMatch(/\bid\b|owner_id|messages_used|public_key/);
  });

  it("falls back to the defaults if the project has no config row", async () => {
    result.next = row("pro", null);
    const response = await get(`?key=${KEY}`);
    expect(await response.json()).toEqual({ config: DEFAULT_WIDGET_CONFIG });
  });

  it("returns 404 for an unknown key", async () => {
    result.next = { data: null, error: null };
    const response = await get(`?key=${KEY}`);
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: { code: "not_found", message: "Unknown widget key." },
    });
  });

  it.each([
    ["missing key", ""],
    ["empty key", "?key="],
    ["wrong prefix", `?key=sk_${"c".repeat(64)}`],
    ["too short", "?key=pk_abc"],
    ["bad characters", `?key=pk_${"c".repeat(20)}%3Cscript%3E`],
  ])("returns 400 for a %s, without a database call", async (_case, query) => {
    const response = await get(query);
    expect(response.status).toBe(400);
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe(
      "validation_failed",
    );
    expect(service.from).not.toHaveBeenCalled();
  });

  it("ignores other query parameters (cache busting)", async () => {
    result.next = row("free");
    const response = await get(`?key=${KEY}&v=123`);
    expect(response.status).toBe(200);
  });

  it("hides database errors behind a 500", async () => {
    result.next = { data: null, error: { message: "connection to secret-host refused" } };
    const response = await get(`?key=${KEY}`);
    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).not.toContain("secret-host");
  });

  it("returns 500 for an unknown plan or an invalid stored config", async () => {
    result.next = row("enterprise");
    expect((await get(`?key=${KEY}`)).status).toBe(500);
    result.next = row("pro", { ...STORED, position: "center" });
    expect((await get(`?key=${KEY}`)).status).toBe(500);
  });
});

describe("rate limit (Arcjet)", () => {
  it("checks the limit with the request and the public key, before the database", async () => {
    result.next = row("free");
    const request = new Request(`https://app.test/api/widget/config?key=${KEY}`);
    await GET(request);
    expect(protectConfig).toHaveBeenCalledWith(request, { key: KEY });
  });

  it("over the limit: 429 rate_limited with CORS headers, no database call, not cached", async () => {
    protectConfig.mockResolvedValueOnce({ allowed: false, reason: "rate_limit" });
    const response = await get(`?key=${KEY}`);
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({
      error: { code: "rate_limited", message: expect.any(String) },
    });
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(service.from).not.toHaveBeenCalled();
  });

  it("an invalid key is rejected before Arcjet is called", async () => {
    const response = await get("?key=nope");
    expect(response.status).toBe(400);
    expect(protectConfig).not.toHaveBeenCalled();
  });
});

describe("CORS and caching", () => {
  it("allows any origin, without credentials, and caches for 60 s", async () => {
    result.next = row("free");
    const response = await get(`?key=${KEY}`);
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(response.headers.get("access-control-allow-credentials")).toBeNull();
    expect(response.headers.get("cache-control")).toBe("public, max-age=60");
  });

  it("sends CORS headers on errors too, and doesn't cache them", async () => {
    const response = await get("?key=bad");
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("answers the preflight", () => {
    const response = OPTIONS();
    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(response.headers.get("access-control-allow-methods")).toBe("GET, OPTIONS");
    expect(response.headers.get("access-control-allow-credentials")).toBeNull();
  });
});

describe("proxy", () => {
  it("leaves the widget config route public", async () => {
    const { routeAccess } = await import("../../../lib/auth/routes");
    expect(routeAccess("/api/widget/config")).toBe("public");
  });
});
