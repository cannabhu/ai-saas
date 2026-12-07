import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

const ensureAccount = vi.fn();
const redirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT ${url}`);
});

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/navigation", async () => {
  const actual = await vi.importActual<typeof import("next/navigation")>("next/navigation");
  return { usePathname: () => "/dashboard", redirect, unstable_rethrow: actual.unstable_rethrow };
});
vi.mock("@clerk/nextjs", () => ({
  UserButton: () => <button type="button">User menu</button>,
  ClerkProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  useAuth: () => ({ isLoaded: false, userId: null }),
  useUser: () => ({ user: null }),
}));
vi.mock("../../lib/accounts/ensure-account", () => ({ ensureAccount }));
vi.mock("../../lib/supabase", async () => vi.importActual("../../lib/supabase/errors"));

const { default: DashboardLayout } = await import("../../app/dashboard/layout");
const { NotSignedInError } = await import("../../lib/supabase/errors");

async function renderLayout() {
  render(await DashboardLayout({ children: <p>page content</p> }));
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(cleanup);

describe("dashboard layout and the account", () => {
  it("ensures the account, then shows the page and the user menu in the sidebar", async () => {
    ensureAccount.mockResolvedValue({ clerkUserId: "user_1", plan: "free", createdAt: "x" });
    await renderLayout();
    expect(ensureAccount).toHaveBeenCalledTimes(1);
    expect(screen.getByText("page content")).toBeTruthy();
    const slot = document.querySelector('aside [data-slot="user-menu"]');
    expect(slot?.textContent).toBe("User menu");
  });

  it("shows the error state, not the page, when the account can't be loaded", async () => {
    ensureAccount.mockRejectedValue(new Error("db down"));
    await renderLayout();
    expect(screen.getByRole("alert").textContent).toContain("We couldn't load your account");
    expect(screen.queryByText("page content")).toBeNull();
  });

  it("re-throws Next's internal signals instead of showing the error state", async () => {
    // What Next throws when a request API is used during prerendering.
    const signal = Object.assign(new Error("Dynamic server usage: headers"), {
      digest: "DYNAMIC_SERVER_USAGE",
    });
    ensureAccount.mockRejectedValue(signal);
    await expect(renderLayout()).rejects.toBe(signal);
    expect(console.error).not.toHaveBeenCalled();
  });

  it("redirects to /sign-in if nobody is signed in", async () => {
    ensureAccount.mockRejectedValue(new NotSignedInError());
    await expect(renderLayout()).rejects.toThrow("NEXT_REDIRECT /sign-in");
  });
});
