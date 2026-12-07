import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { ProjectTabBar } from "../../components/dashboard/project-tab-bar";
import {
  PROJECT_TABS,
  isTabActive,
  projectTabHref,
  type ProjectTab,
} from "../../components/dashboard/project-tabs";

const pathname = vi.hoisted(() => ({ value: "/dashboard" }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname.value }));

const A = "3f1c2b6e-8a4d-4c1e-9b7a-2d5e6f708192";
const B = "b7d1f0aa-2c3e-4f50-8a61-7b8c9d0e1f23";
const tab = (label: string) => PROJECT_TABS.find((t) => t.label === label) as ProjectTab;

afterEach(cleanup);

describe("PROJECT_TABS", () => {
  it("lists the hub's tabs in order, with links into the project", () => {
    expect(PROJECT_TABS.map((t) => [t.label, projectTabHref(A, t)])).toEqual([
      ["Overview", `/dashboard/projects/${A}`],
      ["Knowledge", `/dashboard/projects/${A}/knowledge`],
      ["Conversations", `/dashboard/projects/${A}/conversations`],
      ["Customize", `/dashboard/projects/${A}/customize`],
      ["Install", `/dashboard/projects/${A}/install`],
      ["Usage", `/dashboard/projects/${A}/usage`],
    ]);
  });
});

describe("isTabActive", () => {
  it("marks Overview on the project's own page only", () => {
    expect(isTabActive(tab("Overview"), A, `/dashboard/projects/${A}`)).toBe(true);
    expect(isTabActive(tab("Overview"), A, `/dashboard/projects/${A}/install`)).toBe(false);
  });

  it("marks a section on its page and on deeper pages (one conversation)", () => {
    expect(isTabActive(tab("Install"), A, `/dashboard/projects/${A}/install`)).toBe(true);
    expect(isTabActive(tab("Conversations"), A, `/dashboard/projects/${A}/conversations/c1`)).toBe(
      true,
    );
    expect(isTabActive(tab("Usage"), A, `/dashboard/projects/${A}/knowledge`)).toBe(false);
  });

  it("is false for another project, outside projects, or with no path", () => {
    expect(isTabActive(tab("Install"), A, `/dashboard/projects/${B}/install`)).toBe(false);
    expect(isTabActive(tab("Overview"), A, "/dashboard")).toBe(false);
    expect(isTabActive(tab("Overview"), A, null)).toBe(false);
  });

  it("marks exactly one tab on every tab's page", () => {
    for (const current of PROJECT_TABS) {
      const path = projectTabHref(A, current);
      expect(PROJECT_TABS.filter((t) => isTabActive(t, A, path))).toEqual([current]);
    }
  });
});

describe("ProjectTabBar", () => {
  it("renders every tab as a link and marks the current one with aria-current", () => {
    pathname.value = `/dashboard/projects/${A}/customize`;
    render(<ProjectTabBar projectId={A} />);
    const nav = screen.getByRole("navigation", { name: "Project sections" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(PROJECT_TABS.map((t) => t.label));
    expect(links.filter((l) => l.getAttribute("aria-current") === "page")).toEqual([
      within(nav).getByRole("link", { name: "Customize" }),
    ]);
    expect(nav.className).toContain("overflow-x-auto"); // scrolls sideways at 375 px
  });

  it("marks the active tab with the accent, and only that tab", () => {
    pathname.value = `/dashboard/projects/${A}/customize`;
    render(<ProjectTabBar projectId={A} />);
    const nav = screen.getByRole("navigation", { name: "Project sections" });
    const accented = within(nav)
      .getAllByRole("link")
      .filter((l) => l.className.includes("bg-accent"));
    expect(accented).toEqual([within(nav).getByRole("link", { name: "Customize" })]);
    expect(accented[0]?.className).toContain("text-accent-foreground");
  });

  it("gives inactive tabs hover feedback: a background and an underline that grows in", () => {
    pathname.value = `/dashboard/projects/${A}`;
    render(<ProjectTabBar projectId={A} />);
    const knowledge = screen.getByRole("link", { name: "Knowledge" });
    expect(knowledge.className).toContain("hover:bg-surface-hover");
    expect(knowledge.className).toContain("hover:after:scale-x-100");
    expect(knowledge.className).toContain("motion-safe:after:transition-[transform,opacity]");
    const overview = screen.getByRole("link", { name: "Overview" });
    expect(overview.className).not.toContain("hover:after:scale-x-100"); // the active tab stays put
  });
});
