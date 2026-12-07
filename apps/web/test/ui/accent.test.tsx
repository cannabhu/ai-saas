import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Button, buttonClasses } from "../../components/ui";

const css = readFileSync(resolve(__dirname, "../../app/globals.css"), "utf8");

/** The token block for one theme: light is `:root`, dark is `[data-theme="dark"]`. */
function tokens(theme: "light" | "dark"): (name: string) => string {
  const start = theme === "light" ? css.indexOf(":root {") : css.indexOf('[data-theme="dark"] {');
  const block = css.slice(start, css.indexOf("}", start));
  const map = new Map<string, string>();
  for (const m of block.matchAll(/(--aw-[a-z-]+):\s*([^;]+);/g))
    map.set(m[1] ?? "", (m[2] ?? "").trim());
  return (name) => {
    const value = map.get(name);
    if (value === undefined) throw new Error(`${name} missing from the ${theme} set`);
    return value;
  };
}

function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}
function contrast(a: string, b: string): number {
  const [la, lb] = [luminance(a), luminance(b)];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

afterEach(cleanup);

describe("accent tokens", () => {
  for (const theme of ["light", "dark"] as const) {
    it(`${theme}: #6A7EFC with near-black text at AA contrast or better`, () => {
      const t = tokens(theme);
      expect(t("--aw-accent").toLowerCase()).toBe("#6a7efc");
      expect(t("--aw-accent-foreground").toLowerCase()).toBe("#0a0a0a");
      expect(contrast(t("--aw-accent"), t("--aw-accent-foreground"))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t("--aw-accent-hover"), t("--aw-accent-foreground"))).toBeGreaterThanOrEqual(
        4.5,
      );
    });

    it(`${theme}: the focus ring is the accent and stands out from the page (≥ 3:1)`, () => {
      const t = tokens(theme);
      expect(t("--aw-ring")).toBe(t("--aw-accent"));
      expect(contrast(t("--aw-ring"), t("--aw-background"))).toBeGreaterThanOrEqual(3);
    });
  }

  it("keeps primary monochrome for the rest of the UI", () => {
    expect(tokens("light")("--aw-primary")).toBe("#0a0a0a");
    expect(tokens("dark")("--aw-primary")).toBe("#fafafa");
  });

  it("exposes the accent to Tailwind", () => {
    expect(css).toContain("--color-accent: var(--aw-accent);");
    expect(css).toContain("--color-accent-foreground: var(--aw-accent-foreground);");
  });
});

describe("Button colours", () => {
  it("primary uses the accent with near-black text and an accent hover", () => {
    render(<Button>Save</Button>);
    const cls = screen.getByRole("button", { name: "Save" }).className;
    expect(cls).toContain("bg-accent");
    expect(cls).toContain("text-accent-foreground");
    expect(cls).toContain("enabled:hover:bg-accent-hover");
    expect(cls).not.toContain("bg-primary");
  });

  it("links styled as primary buttons get the accent too", () => {
    expect(buttonClasses("primary")).toContain("bg-accent");
  });

  it("secondary and ghost stay monochrome", () => {
    for (const variant of ["secondary", "ghost"] as const) {
      expect(buttonClasses(variant)).not.toMatch(/accent/);
    }
  });

  it("keeps the focus ring and the hover/press motion", () => {
    const cls = buttonClasses("primary");
    expect(cls).toContain("focus-visible:outline-ring");
    expect(cls).toContain("motion-safe:not-disabled:active:scale-[0.97]");
  });
});
