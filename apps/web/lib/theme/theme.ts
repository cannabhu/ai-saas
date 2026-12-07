/**
 * Dashboard theme (docs/project.md §13): dark by default, light via the toggle.
 * The choice lives in a cookie so the server renders the right theme on the first
 * paint, with no flash. Pure helpers: safe on the server and in the browser.
 */
export const THEMES = ["dark", "light"] as const;
export type Theme = (typeof THEMES)[number];

export const DEFAULT_THEME: Theme = "dark";
export const THEME_COOKIE = "aw-theme";
/** One year, in seconds. */
export const THEME_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** A cookie value as a theme; anything unknown (or missing) is the default. */
export function parseTheme(value: string | null | undefined): Theme {
  return value === "light" || value === "dark" ? value : DEFAULT_THEME;
}

export function otherTheme(theme: Theme): Theme {
  return theme === "dark" ? "light" : "dark";
}

/** The `document.cookie` string that remembers `theme`. */
export function themeCookie(theme: Theme): string {
  return `${THEME_COOKIE}=${theme}; Path=/; Max-Age=${THEME_COOKIE_MAX_AGE}; SameSite=Lax`;
}

/**
 * A tiny inline script, run before the dashboard paints, that puts the theme on
 * <html>: the body's background and anything portaled to <body> read their tokens
 * from there. `theme` comes from `parseTheme`, so it is one of two fixed words.
 */
export function themeInitScript(theme: Theme): string {
  return `document.documentElement.dataset.theme=${JSON.stringify(parseTheme(theme))};`;
}
