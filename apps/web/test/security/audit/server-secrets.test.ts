// @vitest-environment node
// §9 audit (P6H-T01), Secrets: every server secret is read only in server-only code,
// and the widget source reads no environment at all.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const WEB_ROOT = path.resolve(import.meta.dirname, "../../..");
const WIDGET_SRC = path.resolve(WEB_ROOT, "../widget/src");
const SKIP = new Set(["node_modules", ".next", "test", "cache", "dist"]);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (SKIP.has(name)) return [];
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx|js|mjs)$/.test(name) && !/\.test\./.test(name) ? [full] : [];
  });
}

/** Secret variables from project.md §11. */
const SERVER_SECRETS = [
  "SUPABASE_SECRET_KEY",
  "CLERK_SECRET_KEY",
  "OPENAI_API_KEY",
  "CLERK_WEBHOOK_SIGNING_SECRET",
  "ARCJET_KEY",
];

/** Route handlers run on the server only; any other reader must import "server-only". */
const isServerOnly = (file: string, source: string) =>
  path.basename(file) === "route.ts" || /^import "server-only";$/m.test(source);

describe("server secrets", () => {
  const files = sourceFiles(WEB_ROOT).map((file) => ({ file, source: readFileSync(file, "utf8") }));

  it.each(SERVER_SECRETS)("%s is read only in server-only code", (name) => {
    const readers = files.filter(({ source }) => source.includes(`process.env.${name}`));
    for (const { file, source } of readers) {
      expect(isServerOnly(file, source), path.relative(WEB_ROOT, file)).toBe(true);
    }
  });

  it("no client component reads a server secret", () => {
    const offenders = files.filter(
      ({ source }) =>
        /^["']use client["'];?$/m.test(source) && SERVER_SECRETS.some((s) => source.includes(s)),
    );
    expect(offenders.map((f) => path.relative(WEB_ROOT, f.file))).toEqual([]);
  });

  it("the widget source reads no environment variables", () => {
    const offenders = sourceFiles(WIDGET_SRC).filter((file) =>
      /process\.env|import\.meta\.env/.test(readFileSync(file, "utf8")),
    );
    expect(offenders).toEqual([]);
  });
});
