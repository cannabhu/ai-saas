"use client";

import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useState,
  type ReactNode,
} from "react";
import { otherTheme, themeCookie, type Theme } from "../../lib/theme/theme";

type ThemeContextValue = { theme: Theme; toggle: () => void };

const ThemeContext = createContext<ThemeContextValue | null>(null);

/**
 * The themed backdrop behind the whole dashboard: the same soft monochrome light as
 * the body's (globals.css), drawn from the theme's tokens.
 */
const BACKDROP =
  "bg-background bg-fixed text-foreground bg-[radial-gradient(60rem_40rem_at_10%_-10%,var(--aw-backdrop-1),transparent_70%),radial-gradient(50rem_36rem_at_110%_10%,var(--aw-backdrop-2),transparent_70%)]";

/**
 * Holds the dashboard theme. The server picks it from the cookie and renders it on
 * this full-height wrapper, which paints the page's background, so the first paint
 * is right with no script. After hydration the provider also puts the theme on
 * <html> (for the overscroll area and UI portaled to <body>, like the mobile drawer)
 * and removes it when the dashboard unmounts, so pages outside it keep their own look.
 * Setting it only after hydration keeps React from seeing an <html> it didn't render.
 * `data-canvas` paints the root (html/body, the overscroll area) in the theme from the
 * first paint with no script: globals.css keys the root's tokens on it with :has().
 */
export function ThemeProvider({ initial, children }: { initial: Theme; children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(initial);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    return () => {
      delete root.dataset.theme;
    };
  }, [theme]);

  const toggle = useCallback(() => {
    setTheme((current) => {
      const next = otherTheme(current);
      document.cookie = themeCookie(next);
      return next;
    });
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, toggle }}>
      <div data-theme={theme} data-canvas={theme} className={`min-h-dvh ${BACKDROP}`}>
        {children}
      </div>
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useTheme must be used inside ThemeProvider");
  return value;
}
