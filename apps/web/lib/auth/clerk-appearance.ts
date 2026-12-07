import type { Theme } from "../theme/theme";

/**
 * Clerk's `appearance`, drawn from our design tokens (CSS variables), so Clerk's
 * components look like the rest of the app. The variables resolve wherever Clerk
 * renders: inside a `dark` wrapper (sign-in, sign-up), or under <html data-theme>
 * (the dashboard, whose ThemeProvider sets it; Clerk portals popovers to <body>).
 * One mapping for both; only the primary colour differs.
 */
function clerkVariables(primary: "monochrome" | "accent") {
  return {
    colorBackground: "var(--aw-background)",
    colorForeground: "var(--aw-foreground)",
    colorMutedForeground: "var(--aw-muted)",
    colorMuted: "var(--aw-surface)",
    colorNeutral: "var(--aw-foreground)",
    colorPrimary: primary === "accent" ? "var(--aw-accent)" : "var(--aw-primary)",
    colorPrimaryForeground:
      primary === "accent" ? "var(--aw-accent-foreground)" : "var(--aw-primary-foreground)",
    colorInput: "var(--aw-surface)",
    colorInputForeground: "var(--aw-foreground)",
    colorBorder: "var(--aw-border-strong)",
    colorRing: "var(--aw-ring)",
  };
}

/**
 * The dashboard's account button, its popover and the Manage account modal, following
 * the dashboard theme.
 */
export function clerkAppearance(theme: Theme) {
  return {
    variables: clerkVariables("monochrome"),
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

/**
 * Sign-in and sign-up (docs/project.md §13): always dark, like the landing page. A dark
 * glass card, and the primary button (Continue) in the accent with near-black text,
 * like every primary button in the app. Render it inside a `dark` wrapper so the
 * variables resolve to the dark set whatever the dashboard theme cookie says.
 */
export const AUTH_APPEARANCE = {
  variables: { ...clerkVariables("accent"), borderRadius: "0.625rem" },
  elements: {
    // Full width up to Clerk's own 25rem, inside the page's side padding, so the card
    // never touches the screen edges at 375 px.
    rootBox: { width: "100%", maxWidth: "25rem" },
    cardBox: {
      width: "100%",
      maxWidth: "100%",
      border: "1px solid var(--aw-border-strong)",
      boxShadow: "var(--aw-shadow-elevated)",
      colorScheme: "dark",
    },
  },
};
