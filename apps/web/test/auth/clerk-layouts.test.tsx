import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";

const clerkProvider = vi.hoisted(() => vi.fn());
const useAuth = vi.hoisted(() => vi.fn(() => ({ isLoaded: false, userId: null })));
vi.mock("@clerk/nextjs", () => ({
  ClerkProvider: (props: { children: ReactNode }) => {
    clerkProvider(props);
    return <div data-testid="clerk-provider">{props.children}</div>;
  },
  useAuth,
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/sign-in" }));

const { default: SignInLayout } = await import("../../app/sign-in/layout");
const { default: SignUpLayout } = await import("../../app/sign-up/layout");

const PROPS = {
  signInUrl: "/sign-in",
  signUpUrl: "/sign-up",
  signInFallbackRedirectUrl: "/dashboard",
  signUpFallbackRedirectUrl: "/dashboard",
  afterSignOutUrl: "/sign-in",
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe.each([
  ["sign-in", SignInLayout],
  ["sign-up", SignUpLayout],
])("%s layout", (_name, Layout) => {
  it("wraps the page in ClerkProvider with the app's URLs", () => {
    render(<Layout>{<p>clerk form</p>}</Layout>);
    expect(clerkProvider).toHaveBeenCalledWith(expect.objectContaining(PROPS));
    expect(screen.getByTestId("clerk-provider").textContent).toContain("clerk form");
  });

  it("renders PostHogIdentify inside it (resets PostHog after sign-out)", () => {
    render(<Layout>{<p>clerk form</p>}</Layout>);
    expect(useAuth).toHaveBeenCalled();
  });
});
