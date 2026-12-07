// @vitest-environment node
// Security headers (P6H-T02, project.md §9): every response gets HSTS, nosniff,
// Referrer-Policy and Permissions-Policy; only /embed may be framed by other sites.
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import nextConfig, { PERMISSIONS_POLICY } from "../../next.config";

// The same path-to-regexp build Next uses to match `headers()` sources.
const { pathToRegexp } = createRequire(import.meta.url)("next/dist/compiled/path-to-regexp") as {
  pathToRegexp: (
    path: string,
    keys: unknown[],
    options: { strict: boolean; sensitive: boolean; delimiter: string },
  ) => RegExp;
};

/** The headers Next would send for a path: every matching rule, later rules winning. */
async function headersFor(pathname: string): Promise<Record<string, string>> {
  const rules = (await nextConfig.headers?.()) ?? [];
  const out: Record<string, string> = {};
  for (const rule of rules) {
    const re = pathToRegexp(rule.source, [], { strict: true, sensitive: false, delimiter: "/" });
    if (re.test(pathname)) for (const { key, value } of rule.headers) out[key] = value;
  }
  return out;
}

const PATHS = [
  "/",
  "/dashboard",
  "/dashboard/projects/x/knowledge",
  "/sign-in",
  "/embed",
  "/embed/anything",
  "/widget.js",
  "/api/projects",
  "/api/widget/chat",
];

describe("security headers", () => {
  it.each(PATHS)("%s gets HSTS, nosniff, Referrer-Policy and Permissions-Policy", async (path) => {
    const h = await headersFor(path);
    expect(h["Strict-Transport-Security"]).toBe("max-age=63072000; includeSubDomains");
    expect(h["X-Content-Type-Options"]).toBe("nosniff");
    expect(h["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["Permissions-Policy"]).toBe(PERMISSIONS_POLICY);
  });

  it("Permissions-Policy denies camera, microphone and geolocation", () => {
    for (const feature of ["camera", "microphone", "geolocation"]) {
      expect(PERMISSIONS_POLICY).toContain(`${feature}=()`);
    }
  });

  it("leaves payment, passkeys and the clipboard allowed (Clerk checkout, sign-in, copy button)", () => {
    expect(PERMISSIONS_POLICY).not.toMatch(/payment|publickey-credentials|clipboard/);
  });
});

describe("framing", () => {
  it.each(["/embed", "/embed/anything"])("%s may be framed by any site", async (path) => {
    const h = await headersFor(path);
    expect(h["Content-Security-Policy"]).toBe("frame-ancestors *");
    expect(h["X-Frame-Options"]).toBeUndefined();
  });

  it.each(["/", "/dashboard", "/sign-in", "/api/projects", "/embedded", "/x/embed"])(
    "%s may be framed only by this app",
    async (path) => {
      const h = await headersFor(path);
      expect(h["Content-Security-Policy"]).toBe("frame-ancestors 'self'");
      expect(h["X-Frame-Options"]).toBe("SAMEORIGIN");
    },
  );
});
