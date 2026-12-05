// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

const readFile = vi.fn<(file: string, encoding: string) => Promise<string>>(
  async () => "/*loader*/",
);
vi.mock("node:fs/promises", () => ({ readFile }));

const { GET, dynamic } = await import("./route");

describe("GET /widget.js", () => {
  it("serves the built loader as static JavaScript with CORS * and a short cache", async () => {
    const res = await GET();
    expect(dynamic).toBe("force-static");
    expect(await res.text()).toBe("/*loader*/");
    expect(res.headers.get("content-type")).toBe("application/javascript; charset=utf-8");
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    expect(res.headers.get("cache-control")).toMatch(/max-age=300/);
    expect(String(readFile.mock.calls[0]?.[0])).toMatch(/widget[\\/]dist[\\/]widget\.js$/);
  });
});
