import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { clerkAppearance } from "../../components/dashboard/clerk-appearance";
import { ThemeProvider } from "../../components/dashboard/theme-provider";
import { ThemeToggle } from "../../components/dashboard/theme-toggle";
import { UserMenu } from "../../components/dashboard/user-menu";

const userButton = vi.hoisted(() => vi.fn());
vi.mock("@clerk/nextjs", () => ({
  UserButton: (props: { appearance?: unknown }) => {
    userButton(props);
    return <button type="button">Account</button>;
  },
  useUser: () => ({ user: null }),
}));

afterEach(() => {
  cleanup();
  userButton.mockClear();
  delete document.documentElement.dataset.theme;
});

describe("clerkAppearance", () => {
  it("draws every colour from our tokens (CSS variables), never a fixed colour", () => {
    for (const theme of ["dark", "light"] as const) {
      const { variables } = clerkAppearance(theme);
      for (const value of Object.values(variables)) expect(value).toMatch(/^var\(--aw-[a-z-]+\)$/);
      expect(variables.colorBackground).toBe("var(--aw-background)");
      expect(variables.colorForeground).toBe("var(--aw-foreground)");
    }
  });

  it("gives the popover our raised edge (tokens) and the theme's colour scheme", () => {
    for (const theme of ["dark", "light"] as const) {
      expect(clerkAppearance(theme).elements.userButtonPopoverCard).toEqual({
        border: "1px solid var(--aw-border-strong)",
        boxShadow: "var(--aw-shadow-elevated)",
        colorScheme: theme,
      });
    }
  });
});

describe("UserMenu", () => {
  const wrap = (children: ReactNode) => (
    <ThemeProvider initial="dark">
      {children}
      <ThemeToggle />
    </ThemeProvider>
  );

  it("gives the UserButton the current theme's appearance, and follows the toggle", () => {
    render(wrap(<UserMenu />));
    expect(userButton).toHaveBeenLastCalledWith({ appearance: clerkAppearance("dark") });
    fireEvent.click(screen.getByRole("button", { name: "Switch to light theme" }));
    expect(userButton).toHaveBeenLastCalledWith({ appearance: clerkAppearance("light") });
  });
});
