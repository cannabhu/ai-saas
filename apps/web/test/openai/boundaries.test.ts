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

describe("OpenAI key boundary", () => {
  const files = sourceFiles(WEB_ROOT);

  it("reads OPENAI_API_KEY only in lib/openai/client.ts", () => {
    const readers = files
      .filter((file) => readFileSync(file, "utf8").includes("OPENAI_API_KEY"))
      .map((file) => path.relative(WEB_ROOT, file));
    expect(readers).toEqual([path.join("lib", "openai", "client.ts")]);
  });

  it("imports the openai SDK only inside lib/openai", () => {
    const importers = files
      .filter((file) => /from\s+["']openai["']/.test(readFileSync(file, "utf8")))
      .map((file) => path.relative(WEB_ROOT, file));
    for (const file of importers)
      expect(file.startsWith(path.join("lib", "openai")), file).toBe(true);
  });

  it("marks lib/openai server-only", () => {
    for (const name of ["client.ts", "embeddings.ts"]) {
      const source = readFileSync(path.join(WEB_ROOT, "lib", "openai", name), "utf8");
      expect(source, name).toMatch(/^import "server-only";$/m);
    }
  });
});
