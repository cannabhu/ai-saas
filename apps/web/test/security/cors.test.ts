// @vitest-environment node
// CORS (P6H-T02, project.md §8, §9): the public widget routes allow any origin,
// preflight included; owner routes send no Access-Control-Allow-Origin and answer no
// cross-origin preflight.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { OWNER_API_PREFIXES, routeAccess } from "../../lib/auth/routes";
import { unauthorizedResponse } from "../../lib/auth/unauthorized";

vi.mock("server-only", () => ({}));
vi.mock("node:fs/promises", () => ({ readFile: async () => "/*loader*/" }));
vi.mock("../../lib/chat", () => ({ handleChat: vi.fn() }));
vi.mock("../../lib/arcjet", () => ({ protectConfig: vi.fn() }));
vi.mock("../../lib/widget/get-widget-config", () => ({ getWidgetConfigByKey: vi.fn() }));

const config = await import("../../app/api/widget/config/route");
const chat = await import("../../app/api/widget/chat/route");
const loader = await import("../../app/widget.js/route");

describe("public widget routes allow any origin", () => {
  it.each([
    ["GET /api/widget/config", config.OPTIONS, "GET, OPTIONS"],
    ["POST /api/widget/chat", chat.OPTIONS, "POST, OPTIONS"],
    ["GET /widget.js", loader.OPTIONS, "GET, OPTIONS"],
  ])("%s: the preflight succeeds for any origin", (_name, preflight, methods) => {
    const res = preflight();
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    expect(res.headers.get("access-control-allow-methods")).toBe(methods);
    // No credentials: `*` and credentials can't go together, and the widget sends none.
    expect(res.headers.get("access-control-allow-credentials")).toBeNull();
  });

  it("GET /widget.js allows any origin", async () => {
    const res = await loader.GET();
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
  });

  it("errors from the widget routes keep the CORS header, so the widget can read them", async () => {
    const res = await chat.POST(
      new Request("http://localhost/api/widget/chat", { method: "POST", body: "not json" }),
    );
    expect(res.status).toBe(400);
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
  });
});

// --- owner routes ---------------------------------------------------------------
const API_ROOT = path.resolve(import.meta.dirname, "../../app/api");

function routeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return routeFiles(full);
    return name === "route.ts" ? [full] : [];
  });
}

const ownerRoutes = routeFiles(API_ROOT)
  .map((file) => ({
    file,
    url: `/api/${path
      .relative(API_ROOT, path.dirname(file))
      .split(path.sep)
      .map((s) => (s.startsWith("[") ? "x" : s))
      .join("/")}`,
  }))
  .filter(({ url }) => routeAccess(url) === "owner-api");

describe("owner routes allow no other origin", () => {
  it("covers every owner prefix", () => {
    for (const prefix of OWNER_API_PREFIXES) {
      expect(
        ownerRoutes.some((r) => r.url.startsWith(prefix)),
        prefix,
      ).toBe(true);
    }
  });

  it.each(ownerRoutes.map((r) => [r.url, r.file] as const))(
    "%s sets no CORS header and handles no preflight",
    (_url, file) => {
      const source = readFileSync(file, "utf8");
      expect(source).not.toMatch(/Access-Control-Allow/i);
      // No OPTIONS handler: a signed-out preflight gets the proxy's 401 below, and a
      // signed-in one Next's default 204, neither with Access-Control-Allow-Origin, so
      // the browser refuses the cross-origin request.
      expect(source).not.toMatch(/export (async )?function OPTIONS/);
    },
  );

  it("the proxy's 401 for an owner route (a preflight carries no session) has no CORS header", () => {
    expect(routeAccess("/api/projects")).toBe("owner-api");
    const res = unauthorizedResponse();
    expect(res.status).toBe(401);
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });
});
