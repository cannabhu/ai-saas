// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import nextConfig from "../../next.config";

// The same path-to-regexp build Next uses to match `headers()` sources (it ships no types).
const { pathToRegexp } = createRequire(import.meta.url)("next/dist/compiled/path-to-regexp") as {
  pathToRegexp: (
    path: string,
    keys: unknown[],
    options: { strict: boolean; sensitive: boolean; delimiter: string },
  ) => RegExp;
};

/** The headers Next would send for a path, applying rules in order (later wins). */
async function headersFor(pathname: string): Promise<Record<string, string>> {
  const rules = (await nextConfig.headers?.()) ?? [];
  const out: Record<string, string> = {};
  for (const rule of rules) {
    if (
      pathToRegexp(rule.source, [], { strict: true, sensitive: false, delimiter: "/" }).test(
        pathname,
      )
    ) {
      for (const { key, value } of rule.headers) out[key] = value;
    }
  }
  return out;
}

describe("framing headers", () => {
  it.each(["/embed", "/embed/anything"])("%s may be framed by any site", async (path) => {
    const h = await headersFor(path);
    expect(h["Content-Security-Policy"]).toBe("frame-ancestors *");
    expect(h["X-Frame-Options"]).toBeUndefined();
  });

  it.each([
    "/",
    "/dashboard",
    "/dashboard/billing",
    "/sign-in",
    "/api/projects",
    "/embedded",
    "/x/embed",
  ])("%s may be framed only by this app", async (path) => {
    const h = await headersFor(path);
    expect(h["Content-Security-Policy"]).toBe("frame-ancestors 'self'");
    expect(h["X-Frame-Options"]).toBe("SAMEORIGIN");
  });
});
