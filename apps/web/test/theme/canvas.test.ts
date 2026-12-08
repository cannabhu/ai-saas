// @vitest-environment node
// UPD-T07: the canvas behind every page (html/body: overscroll, wide-screen margins)
// matches the page's theme from the first paint, by CSS alone.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(path.resolve(import.meta.dirname, "../../app/globals.css"), "utf8");

/** The declarations of the first rule whose selector list is exactly `selector`. */
function rule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s*");
  const match = new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`).exec(css);
  if (!match?.[1]) throw new Error(`No rule for ${selector}`);
  return match[1];
}

describe("page canvas", () => {
  it("gives the root the dark tokens when the page asks for a dark canvas", () => {
    const dark = rule('.dark,\n:root:has([data-canvas="dark"]),\n[data-theme="dark"]');
    expect(dark).toContain("--aw-background: #050505");
    expect(dark).toContain("color-scheme: dark");
  });

  it("paints html with the root's background, so overscroll shows the page's color", () => {
    expect(rule("html")).toContain("background-color: var(--aw-background)");
    expect(rule("body")).toContain("background-color: var(--aw-background)");
  });

  it("stops rubber-banding on pages with a canvas only (not /embed)", () => {
    expect(rule(":root:has([data-canvas]),\n:root:has([data-canvas]) body")).toContain(
      "overscroll-behavior-y: none",
    );
    expect(css).not.toMatch(/(^|\n)(html|:root|body)\s*\{[^}]*overscroll-behavior/);
  });

  it("keeps the light set as the root default (/embed and the light dashboard)", () => {
    const light = rule(":root");
    expect(light).toContain("--aw-background: #f5f5f5");
    expect(light).toContain("color-scheme: light");
  });

  it("uses no inline script for the theme (UPD-T01: hydration warning)", () => {
    const layout = readFileSync(path.resolve(import.meta.dirname, "../../app/layout.tsx"), "utf8");
    expect(layout).not.toMatch(/<script|dangerouslySetInnerHTML/);
  });
});
