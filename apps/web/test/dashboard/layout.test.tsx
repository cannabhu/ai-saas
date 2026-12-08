import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { APP_NAME } from "@askwell/shared";
import DashboardLayout from "../../app/dashboard/layout";

const pathname = vi.hoisted(() => ({ value: "/dashboard" }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname.value, redirect: vi.fn() }));
vi.mock("server-only", () => ({}));
const themeCookie = vi.hoisted(() => ({ value: undefined as string | undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "aw-theme" && themeCookie.value ? { value: themeCookie.value } : undefined,
  }),
}));
const clerkProvider = vi.hoisted(() => vi.fn());
vi.mock("@clerk/nextjs", () => ({
  UserButton: () => <button type="button">Account</button>,
  useUser: () => ({
    user: { fullName: "Ada Owner", primaryEmailAddress: { emailAddress: "ada@example.com" } },
  }),
  ClerkProvider: (props: { children: ReactNode }) => {
    clerkProvider(props);
    return <div data-testid="clerk-provider">{props.children}</div>;
  },
  useAuth: () => ({ isLoaded: false, userId: null }),
}));
vi.mock("../../lib/accounts/ensure-account", () => ({
  ensureAccount: vi.fn(async () => ({ clerkUserId: "user_1", plan: "free", createdAt: "x" })),
}));

const LABELS = ["Projects", "Billing"];

const PROJECT_ID = "3f1c2b6e-8a4d-4c1e-9b7a-2d5e6f708192";

beforeEach(() => {
  pathname.value = "/dashboard";
  themeCookie.value = undefined;
  // The switcher loads the project list from the API.
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ projects: [] })),
  );
});
afterEach(() => {
  cleanup();
  delete document.documentElement.dataset.theme;
  document.cookie = "aw-theme=; Path=/; Max-Age=0";
});

async function renderLayout() {
  return render(await DashboardLayout({ children: <p>page content</p> }));
}

describe("dashboard layout", () => {
  it("renders its own ClerkProvider (the root layout has none) around the whole dashboard", async () => {
    await renderLayout();
    expect(clerkProvider).toHaveBeenCalledWith(
      expect.objectContaining({
        signInUrl: "/sign-in",
        signUpUrl: "/sign-up",
        signInFallbackRedirectUrl: "/dashboard",
        signUpFallbackRedirectUrl: "/dashboard",
        afterSignOutUrl: "/sign-in",
      }),
    );
    const provider = screen.getByTestId("clerk-provider");
    expect(provider.contains(screen.getByText("page content"))).toBe(true);
    expect(provider.contains(screen.getByRole("navigation", { name: "Dashboard" }))).toBe(true);
  });

  it("shows APP_NAME and the page content", async () => {
    await renderLayout();
    expect(screen.getAllByText(APP_NAME).length).toBeGreaterThan(0);
    expect(screen.getByText("page content")).toBeTruthy();
  });

  it("lists only Projects and Billing in the sidebar", async () => {
    await renderLayout();
    const nav = screen.getByRole("navigation", { name: "Dashboard" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((l) => [l.textContent, l.getAttribute("href")])).toEqual([
      ["Projects", "/dashboard"],
      ["Billing", "/dashboard/billing"],
    ]);
    expect(links[0]?.getAttribute("aria-current")).toBe("page");
    expect(links[1]?.getAttribute("aria-current")).toBeNull();
    for (const gone of ["Knowledge", "Conversations", "Customize", "Install", "Usage"]) {
      expect(within(nav).queryByText(gone)).toBeNull();
    }
  });

  it("keeps Projects active inside a project", async () => {
    pathname.value = `/dashboard/projects/${PROJECT_ID}/install`;
    await renderLayout();
    const nav = screen.getByRole("navigation", { name: "Dashboard" });
    expect(within(nav).getByRole("link", { name: "Projects" }).getAttribute("aria-current")).toBe(
      "page",
    );
  });

  it("shows the project switcher in the header, and no account button there", async () => {
    const { container } = await renderLayout();
    const header = container.querySelector("header");
    expect(header?.textContent).toContain("Select a project");
    expect(header?.querySelector('[data-slot="user-menu"]')).toBeNull();
  });

  it("pins the theme toggle and the account (name and email) at the bottom of the sidebar", async () => {
    const { container } = await renderLayout();
    const aside = container.querySelector("aside");
    if (!aside) throw new Error("no sidebar");
    const toggle = within(aside).getByRole("button", { name: "Switch to light theme" });
    const menu = aside.querySelector('[data-slot="user-menu"]');
    expect(menu?.textContent).toContain("Ada Owner");
    expect(menu?.textContent).toContain("ada@example.com");
    const nav = within(aside).getByRole("navigation", { name: "Dashboard" });
    // Document order: nav, then toggle, then the account.
    expect(nav.compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      toggle.compareDocumentPosition(menu as Node) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("opens the mobile drawer with the same nav, the toggle and the account; Escape closes it", async () => {
    await renderLayout();
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    const drawer = screen.getByRole("dialog", { name: "Menu" });
    expect(
      within(drawer)
        .getAllByRole("link")
        .map((l) => l.textContent),
    ).toEqual([
      expect.any(String), // the brand
      ...LABELS,
    ]);
    expect(within(drawer).getByRole("button", { name: "Switch to light theme" })).toBeTruthy();
    expect(drawer.querySelector('[data-slot="user-menu"]')?.textContent).toContain("Ada Owner");

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("dashboard polish", () => {
  it("has a back-to-top button, hidden and inert until the page is scrolled", async () => {
    await renderLayout();
    const back = screen.getByRole("button", { name: "Back to top", hidden: true });
    expect(back.getAttribute("data-visible")).toBe("false");
    expect(back.hasAttribute("inert")).toBe(true);
  });

  it("gives sidebar links hover feedback: a background and a growing edge bar", async () => {
    await renderLayout();
    const nav = screen.getByRole("navigation", { name: "Dashboard" });
    const billing = within(nav).getByRole("link", { name: "Billing" });
    expect(billing.className).toContain("hover:bg-surface-hover");
    expect(billing.className).toContain("hover:before:scale-y-100");
    // The bar animates only when motion is allowed.
    expect(billing.className).toContain("motion-safe:before:transition-[transform,opacity]");
  });

  it("marks the active sidebar item with the accent, and only that item", async () => {
    await renderLayout();
    const nav = screen.getByRole("navigation", { name: "Dashboard" });
    const active = within(nav).getByRole("link", { name: "Projects" });
    expect(active.className).toContain("bg-accent");
    expect(active.className).toContain("text-accent-foreground");
    expect(within(nav).getByRole("link", { name: "Billing" }).className).not.toContain("bg-accent");
  });
});

describe("dashboard theme", () => {
  const themed = (container: HTMLElement) =>
    container.querySelector("[data-theme]")?.getAttribute("data-theme");

  it("is dark with no cookie: on the full-height wrapper and on <html>, with no inline script", async () => {
    const { container } = await renderLayout();
    expect(themed(container)).toBe("dark");
    expect(container.querySelector("[data-theme]")?.className).toContain("min-h-dvh");
    expect(container.querySelector("[data-theme]")?.className).toContain("bg-background");
    // The root's canvas follows the theme from the server render, with no script.
    expect(container.querySelector("[data-canvas]")?.getAttribute("data-canvas")).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(container.querySelector("script")).toBeNull();
  });

  it("renders light on the server when the cookie says light", async () => {
    themeCookie.value = "light";
    const { container } = await renderLayout();
    expect(themed(container)).toBe("light");
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(container.querySelector("[data-canvas]")?.getAttribute("data-canvas")).toBe("light");
  });

  it("toggles, writes the cookie, and removes the <html> theme when the dashboard unmounts", async () => {
    const { container, unmount } = await renderLayout();
    const aside = container.querySelector("aside") as HTMLElement;
    fireEvent.click(within(aside).getByRole("button", { name: "Switch to light theme" }));
    expect(themed(container)).toBe("light");
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.cookie).toContain("aw-theme=light");
    expect(container.querySelector("[data-canvas]")?.getAttribute("data-canvas")).toBe("light");
    fireEvent.click(within(aside).getByRole("button", { name: "Switch to dark theme" }));
    expect(container.querySelector("[data-canvas]")?.getAttribute("data-canvas")).toBe("dark");
    fireEvent.click(within(aside).getByRole("button", { name: "Switch to light theme" }));
    expect(within(aside).getByRole("button", { name: "Switch to dark theme" })).toBeTruthy();

    unmount();
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });
});
