import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

const signIn = vi.hoisted(() => vi.fn());
const signUp = vi.hoisted(() => vi.fn());
vi.mock("@clerk/nextjs", () => ({
  SignIn: (props: Record<string, unknown>) => {
    signIn(props);
    return <form aria-label="Clerk sign in" />;
  },
  SignUp: (props: Record<string, unknown>) => {
    signUp(props);
    return <form aria-label="Clerk sign up" />;
  },
}));

const { default: SignInPage } = await import("../../app/sign-in/[[...sign-in]]/page");
const { default: SignUpPage } = await import("../../app/sign-up/[[...sign-up]]/page");
const { AUTH_APPEARANCE, clerkAppearance } = await import("../../lib/auth/clerk-appearance");

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe.each([
  ["sign-in", SignInPage, signIn, "Clerk sign in"],
  ["sign-up", SignUpPage, signUp, "Clerk sign up"],
] as const)("%s page", (_name, Page, clerk, form) => {
  it("is always dark, with the landing backdrop, whatever the dashboard theme", () => {
    document.documentElement.dataset.theme = "light"; // a light dashboard cookie
    render(<Page />);
    const shell = screen.getByTestId("auth-shell");
    expect(shell.classList.contains("dark")).toBe(true);
    expect(shell.className).toContain("bg-background");
    expect(shell.className).toContain("min-h-dvh");
    // The root's canvas (overscroll, wide-screen margins) is dark too: globals.css.
    expect(shell.dataset.canvas).toBe("dark");
    expect(shell.innerHTML).toContain("var(--aw-backdrop-1)");
    delete document.documentElement.dataset.theme;
  });

  it("shows the logo, linking to /, above the centred Clerk card", () => {
    render(<Page />);
    const main = screen.getByRole("main");
    expect(main.className).toContain("items-center");
    expect(main.className).toContain("justify-center");
    const logo = screen.getByRole("link", { name: /Askwell/ });
    expect(logo.getAttribute("href")).toBe("/");
    const card = screen.getByRole("form", { name: form });
    expect(logo.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("themes Clerk's component with the auth appearance, and passes no other props", () => {
    render(<Page />);
    expect(clerk).toHaveBeenCalledWith({ appearance: AUTH_APPEARANCE });
  });
});

describe("AUTH_APPEARANCE", () => {
  it("draws every colour from our tokens", () => {
    for (const [name, value] of Object.entries(AUTH_APPEARANCE.variables)) {
      if (name.startsWith("color")) expect(value).toMatch(/^var\(--aw-[a-z-]+\)$/);
    }
  });

  it("makes the primary button the accent with near-black text, and the ring the accent token", () => {
    expect(AUTH_APPEARANCE.variables.colorPrimary).toBe("var(--aw-accent)");
    expect(AUTH_APPEARANCE.variables.colorPrimaryForeground).toBe("var(--aw-accent-foreground)");
    expect(AUTH_APPEARANCE.variables.colorRing).toBe("var(--aw-ring)");
  });

  it("gives the card our raised edge and a dark colour scheme", () => {
    expect(AUTH_APPEARANCE.elements.cardBox).toMatchObject({
      border: "1px solid var(--aw-border-strong)",
      boxShadow: "var(--aw-shadow-elevated)",
      colorScheme: "dark",
    });
  });

  it("shares the dashboard's mapping; only the primary colour differs", () => {
    const { colorPrimary, colorPrimaryForeground, ...shared } = clerkAppearance("dark").variables;
    expect(colorPrimary).toBe("var(--aw-primary)");
    expect(colorPrimaryForeground).toBe("var(--aw-primary-foreground)");
    expect(AUTH_APPEARANCE.variables).toMatchObject(shared);
  });
});
