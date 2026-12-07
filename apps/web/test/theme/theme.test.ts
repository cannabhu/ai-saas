import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_THEME,
  THEME_COOKIE,
  otherTheme,
  parseTheme,
  themeCookie,
  themeInitScript,
} from "../../lib/theme";

vi.mock("server-only", () => ({}));
const cookieStore = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (cookieStore.has(name) ? { value: cookieStore.get(name) } : undefined),
  }),
}));

describe("parseTheme", () => {
  it("defaults to dark", () => {
    expect(DEFAULT_THEME).toBe("dark");
    expect(parseTheme(undefined)).toBe("dark");
    expect(parseTheme(null)).toBe("dark");
    expect(parseTheme("")).toBe("dark");
  });

  it("keeps the two known themes and drops anything else", () => {
    expect(parseTheme("light")).toBe("light");
    expect(parseTheme("dark")).toBe("dark");
    expect(parseTheme("LIGHT")).toBe("dark");
    expect(parseTheme('light";alert(1);//')).toBe("dark");
  });
});

describe("otherTheme", () => {
  it("flips between dark and light", () => {
    expect(otherTheme("dark")).toBe("light");
    expect(otherTheme("light")).toBe("dark");
  });
});

describe("themeCookie", () => {
  it("remembers the theme site-wide for a year", () => {
    expect(THEME_COOKIE).toBe("aw-theme");
    expect(themeCookie("light")).toBe("aw-theme=light; Path=/; Max-Age=31536000; SameSite=Lax");
  });
});

describe("themeInitScript", () => {
  it("sets the theme on <html> with a quoted fixed word", () => {
    expect(themeInitScript("dark")).toBe('document.documentElement.dataset.theme="dark";');
    expect(themeInitScript("light")).toBe('document.documentElement.dataset.theme="light";');
  });

  it("cannot be used to inject script, even if handed a bad value", () => {
    const bad = '"</script><script>alert(1)</script>' as unknown as "dark";
    expect(themeInitScript(bad)).toBe('document.documentElement.dataset.theme="dark";');
  });
});

describe("readTheme", () => {
  it("reads the cookie on the server, dark when unset or unknown", async () => {
    const { readTheme } = await import("../../lib/theme/server");
    expect(await readTheme()).toBe("dark");
    cookieStore.set("aw-theme", "light");
    expect(await readTheme()).toBe("light");
    cookieStore.set("aw-theme", "blue");
    expect(await readTheme()).toBe("dark");
  });
});
