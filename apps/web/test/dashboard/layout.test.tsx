import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { APP_NAME } from "@askwell/shared";
import DashboardLayout from "../../app/dashboard/layout";
import { NAV_ITEMS, isActive, type NavItem } from "../../components/dashboard/nav-items";

const pathname = vi.hoisted(() => ({ value: "/dashboard" }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname.value, redirect: vi.fn() }));
vi.mock("server-only", () => ({}));
const clerkProvider = vi.hoisted(() => vi.fn());
vi.mock("@clerk/nextjs", () => ({
  UserButton: () => null,
  ClerkProvider: (props: { children: ReactNode }) => {
    clerkProvider(props);
    return <div data-testid="clerk-provider">{props.children}</div>;
  },
  useAuth: () => ({ isLoaded: false, userId: null }),
}));
vi.mock("../../lib/accounts/ensure-account", () => ({
  ensureAccount: vi.fn(async () => ({ clerkUserId: "user_1", plan: "free", createdAt: "x" })),
}));

const LABELS = [
  "Projects",
  "Knowledge",
  "Conversations",
  "Customize",
  "Install",
  "Usage",
  "Billing",
];

const PROJECT_ID = "3f1c2b6e-8a4d-4c1e-9b7a-2d5e6f708192";

beforeEach(() => {
  pathname.value = "/dashboard";
  // The switcher loads the project list from the API.
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ projects: [] })),
  );
});
afterEach(cleanup);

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

  it("lists every nav item in order", async () => {
    await renderLayout();
    const nav = screen.getByRole("navigation", { name: "Dashboard" });
    const items = within(nav)
      .getAllByRole("listitem")
      .map((li) => li.textContent?.replace("Soon", ""));
    expect(items).toEqual(LABELS);
  });

  it("links every section; with no project selected per-project links go to /dashboard", async () => {
    await renderLayout();
    const nav = screen.getByRole("navigation", { name: "Dashboard" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((l) => [l.textContent, l.getAttribute("href")])).toEqual([
      ["Projects", "/dashboard"],
      ["Knowledge", "/dashboard"],
      ["Conversations", "/dashboard"],
      ["Customize", "/dashboard"],
      ["Install", "/dashboard"],
      ["Usage", "/dashboard/usage"],
      ["Billing", "/dashboard/billing"],
    ]);
    expect(links[0]?.getAttribute("aria-current")).toBe("page");
    expect(links[1]?.getAttribute("aria-current")).toBeNull();
    expect(links[2]?.getAttribute("aria-current")).toBeNull();
    expect(links[3]?.getAttribute("aria-current")).toBeNull();
    expect(links[4]?.getAttribute("aria-current")).toBeNull();
  });

  it("points per-project links at the current project", async () => {
    pathname.value = `/dashboard/projects/${PROJECT_ID}/install`;
    await renderLayout();
    const nav = screen.getByRole("navigation", { name: "Dashboard" });
    const install = within(nav).getByRole("link", { name: "Install" });
    expect(install.getAttribute("href")).toBe(`/dashboard/projects/${PROJECT_ID}/install`);
    expect(install.getAttribute("aria-current")).toBe("page");
    expect(
      within(nav).getByRole("link", { name: "Projects" }).getAttribute("aria-current"),
    ).toBeNull();
  });

  it("links Customize to the current project and Billing to its page, with no Soon tag left", async () => {
    pathname.value = `/dashboard/projects/${PROJECT_ID}/customize`;
    await renderLayout();
    const nav = screen.getByRole("navigation", { name: "Dashboard" });
    const customize = within(nav).getByRole("link", { name: "Customize" });
    expect(customize.getAttribute("href")).toBe(`/dashboard/projects/${PROJECT_ID}/customize`);
    expect(customize.getAttribute("aria-current")).toBe("page");
    expect(within(nav).getByRole("link", { name: "Billing" }).getAttribute("href")).toBe(
      "/dashboard/billing",
    );
    expect(nav.textContent).not.toContain("Soon");
    expect(nav.querySelector('[aria-disabled="true"]')).toBeNull();
  });

  it("shows the project switcher in the header", async () => {
    const { container } = await renderLayout();
    const header = container.querySelector("header");
    expect(header?.textContent).toContain("Select a project");
  });

  it("leaves a slot in the header for the user menu", async () => {
    const { container } = await renderLayout();
    expect(container.querySelector('header [data-slot="user-menu"]')).not.toBeNull();
  });

  it("opens and closes the mobile drawer with the same nav", async () => {
    await renderLayout();
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    const drawer = screen.getByRole("dialog", { name: "Menu" });
    expect(within(drawer).getAllByRole("listitem")).toHaveLength(LABELS.length);
    expect(within(drawer).getAllByRole("link", { name: "Projects" })).toHaveLength(1);
    expect(within(drawer).getAllByRole("link", { name: "Install" })).toHaveLength(1);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("isActive", () => {
  const [projects] = NAV_ITEMS as [NavItem];
  const conversations = NAV_ITEMS.find((i) => i.label === "Conversations") as NavItem;
  it("matches the dashboard home and a project's own page only", () => {
    expect(isActive(projects, "/dashboard")).toBe(true);
    expect(isActive(projects, "/dashboard/projects/abc")).toBe(true);
    expect(isActive(projects, "/dashboard/billing")).toBe(false);
    expect(isActive(projects, null)).toBe(false);
  });
  it("is never true for a section without a link", () => {
    expect(isActive(conversations, "/dashboard")).toBe(false);
  });
});
