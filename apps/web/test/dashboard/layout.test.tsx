import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { APP_NAME } from "@askwell/shared";
import DashboardLayout from "../../app/dashboard/layout";
import { NAV_ITEMS, isActive, type NavItem } from "../../components/dashboard/nav-items";

const pathname = vi.hoisted(() => ({ value: "/dashboard" }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname.value, redirect: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@clerk/nextjs", () => ({ UserButton: () => null }));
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

beforeEach(() => {
  pathname.value = "/dashboard";
});
afterEach(cleanup);

async function renderLayout() {
  return render(await DashboardLayout({ children: <p>page content</p> }));
}

describe("dashboard layout", () => {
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

  it("makes only Projects a link, to /dashboard, marked current", async () => {
    await renderLayout();
    const nav = screen.getByRole("navigation", { name: "Dashboard" });
    const links = within(nav).getAllByRole("link");
    expect(links).toHaveLength(1);
    const [projects] = links as [HTMLElement];
    expect(projects.textContent).toBe("Projects");
    expect(projects.getAttribute("href")).toBe("/dashboard");
    expect(projects.getAttribute("aria-current")).toBe("page");
  });

  it("marks every other item disabled with a Soon tag", async () => {
    await renderLayout();
    const nav = screen.getByRole("navigation", { name: "Dashboard" });
    for (const label of LABELS.slice(1)) {
      const item = within(nav).getByText(label).closest("li");
      expect(item?.querySelector("a")).toBeNull();
      expect(item?.querySelector('[aria-disabled="true"]')).not.toBeNull();
      expect(item?.textContent).toContain("Soon");
    }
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

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("isActive", () => {
  const [projects, knowledge] = NAV_ITEMS as [NavItem, NavItem];
  it("matches the dashboard home and project pages only", () => {
    expect(isActive(projects, "/dashboard")).toBe(true);
    expect(isActive(projects, "/dashboard/projects/abc")).toBe(true);
    expect(isActive(projects, "/dashboard/billing")).toBe(false);
    expect(isActive(projects, null)).toBe(false);
  });
  it("is never true for a section without a link", () => {
    expect(isActive(knowledge, "/dashboard")).toBe(false);
  });
});
