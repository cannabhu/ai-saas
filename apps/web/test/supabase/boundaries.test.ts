// @vitest-environment node
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const WEB_ROOT = path.resolve(import.meta.dirname, "../..");
const SKIP = new Set(["node_modules", ".next", "test", "cache"]);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (SKIP.has(name)) return [];
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx|js|mjs)$/.test(name) ? [full] : [];
  });
}

describe("secret key boundary", () => {
  const files = sourceFiles(WEB_ROOT);

  it("reads SUPABASE_SECRET_KEY only in lib/supabase/service.ts", () => {
    const readers = files
      .filter((file) => readFileSync(file, "utf8").includes("SUPABASE_SECRET_KEY"))
      .map((file) => path.relative(WEB_ROOT, file));
    expect(readers).toEqual([path.join("lib", "supabase", "service.ts")]);
  });

  it("marks both clients server-only", () => {
    for (const name of ["service.ts", "owner.ts"]) {
      const source = readFileSync(path.join(WEB_ROOT, "lib", "supabase", name), "utf8");
      expect(source, name).toMatch(/^import "server-only";$/m);
    }
  });

  it("never exposes a secret through NEXT_PUBLIC_", () => {
    const offenders = files.filter((file) =>
      /NEXT_PUBLIC_[A-Z_]*(SECRET|SERVICE_ROLE)/.test(readFileSync(file, "utf8")),
    );
    expect(offenders).toEqual([]);
  });
});
