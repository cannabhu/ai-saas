// @vitest-environment node
// §9 audit (P6H-T01): every API route on disk is either an owner route (401 for a
// signed-out caller, no CORS) or on the explicit public list below. A new route can't
// ship without landing in one of the two.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { routeAccess } from "../../../lib/auth/routes";
import { unauthorizedResponse } from "../../../lib/auth/unauthorized";

const API_ROOT = path.resolve(import.meta.dirname, "../../../app/api");

/** Public by design (project.md §8): the widget's two routes, the webhook, PostHog's public config. */
const PUBLIC_ROUTES = new Map([
  ["/api/widget/config", { cors: true }],
  ["/api/widget/chat", { cors: true }],
  ["/api/clerk/webhook", { cors: false }],
  ["/api/posthog-config", { cors: false }],
]);

function routeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return routeFiles(full);
    return name === "route.ts" ? [full] : [];
  });
}

/** app/api/projects/[id]/route.ts → /api/projects/x (a sample id for each segment). */
function urlPath(file: string): string {
  const rel = path.relative(API_ROOT, path.dirname(file)).split(path.sep);
  return `/api/${rel.map((s) => (s.startsWith("[") ? "x" : s)).join("/")}`;
}
const templatePath = (file: string) =>
  `/api/${path.relative(API_ROOT, path.dirname(file)).split(path.sep).join("/")}`.replace(
    /\[[^\]]+\]/g,
    "x",
  );

const routes = routeFiles(API_ROOT).map((file) => ({
  file,
  path: urlPath(file),
  source: readFileSync(file, "utf8"),
}));

describe("API route access", () => {
  it("finds the routes on disk", () => {
    expect(routes.length).toBeGreaterThanOrEqual(13);
  });

  it.each(routes.map((r) => [r.path, r] as const))(
    "%s is an owner route or on the public list",
    (pathname, route) => {
      const access = routeAccess(pathname);
      if (PUBLIC_ROUTES.has(templatePath(route.file))) expect(access).toBe("public");
      else expect(access).toBe("owner-api");
    },
  );

  it("the public list has no stale entries", () => {
    const onDisk = new Set(routes.map((r) => templatePath(r.file)));
    for (const route of PUBLIC_ROUTES.keys()) expect(onDisk.has(route), route).toBe(true);
  });

  it("owner routes send no CORS header, so other origins can't read them", () => {
    const owner = routes.filter((r) => !PUBLIC_ROUTES.has(templatePath(r.file)));
    expect(owner.length).toBeGreaterThan(0);
    for (const route of owner) {
      expect(route.source, route.path).not.toMatch(/Access-Control-Allow/);
    }
  });

  it("only the widget routes allow any origin", () => {
    for (const route of routes) {
      const allowsAny = /"Access-Control-Allow-Origin":\s*"\*"/.test(route.source);
      expect(allowsAny, route.path).toBe(
        PUBLIC_ROUTES.get(templatePath(route.file))?.cors ?? false,
      );
    }
  });

  it("a signed-out owner-route caller gets 401 { error: { code, message } }", async () => {
    const response = unauthorizedResponse();
    expect(response.status).toBe(401);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBeNull();
    expect(await response.json()).toEqual({
      error: { code: "unauthorized", message: expect.any(String) },
    });
  });
});
