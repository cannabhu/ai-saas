import type { Theme } from "../../lib/theme/theme";

/**
 * Clerk's `appearance` for the account button and its popover (and the Manage account
 * modal it opens), following the dashboard theme. Colours are our design tokens as CSS
 * variables: Clerk portals the popover to <body>, and <html data-theme> (set by the
 * ThemeProvider) makes the variables resolve to the current theme. The sign-in and
 * sign-up pages don't use this: they keep Clerk's default look (docs/project.md §13).
 */
export function clerkAppearance(theme: Theme) {
  return {
    variables: {
      colorBackground: "var(--aw-background)",
      colorForeground: "var(--aw-foreground)",
      colorMutedForeground: "var(--aw-muted)",
      colorMuted: "var(--aw-surface)",
      colorNeutral: "var(--aw-foreground)",
      colorPrimary: "var(--aw-primary)",
      colorPrimaryForeground: "var(--aw-primary-foreground)",
      colorInput: "var(--aw-surface)",
      colorInputForeground: "var(--aw-foreground)",
      colorBorder: "var(--aw-border-strong)",
      colorRing: "var(--aw-ring)",
    },
    elements: {
      // Our raised-panel edge and shadow, so the popover stands off the page in both
      // themes; the browser's own controls and scrollbars follow the theme too. A style
      // object, not class names: Clerk's own card styles would win over our utilities.
      userButtonPopoverCard: {
        border: "1px solid var(--aw-border-strong)",
        boxShadow: "var(--aw-shadow-elevated)",
        colorScheme: theme,
      },
    },
  };
}
