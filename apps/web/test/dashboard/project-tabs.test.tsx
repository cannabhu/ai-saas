import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import {
  ProjectTabBar,
  TAB_REVEAL_MARGIN,
  scrollLeftToReveal,
} from "../../components/dashboard/project-tab-bar";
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

describe("scrollLeftToReveal (active tab in view at 375 px)", () => {
  const scroller = { scrollLeft: 0, clientWidth: 350, scrollWidth: 640 };

  it("leaves a tab that's already fully visible alone", () => {
    expect(scrollLeftToReveal(scroller, { left: 120, width: 110 })).toBeNull();
  });

  it("scrolls right just enough to show a tab past the right edge, plus a margin", () => {
    // Usage: 520–600, view 0–350 → 600 + 24 − 350.
    expect(scrollLeftToReveal(scroller, { left: 520, width: 80 })).toBe(
      600 + TAB_REVEAL_MARGIN - 350,
    );
  });

  it("scrolls back left for a tab before the left edge", () => {
    expect(scrollLeftToReveal({ ...scroller, scrollLeft: 290 }, { left: 4, width: 100 })).toBe(0);
    expect(scrollLeftToReveal({ ...scroller, scrollLeft: 290 }, { left: 200, width: 100 })).toBe(
      200 - TAB_REVEAL_MARGIN,
    );
  });

  it("never scrolls past the end", () => {
    expect(scrollLeftToReveal(scroller, { left: 600, width: 60 })).toBe(640 - 350);
  });
});

describe("ProjectTabBar scrolls the active tab into view", () => {
  it("sets the bar's scrollLeft (not the page's) when the active tab is off the right edge", () => {
    pathname.value = `/dashboard/projects/${A}/usage`;
    const rect = (left: number, width: number) =>
      ({
        left,
        right: left + width,
        width,
        top: 0,
        bottom: 36,
        height: 36,
        x: left,
        y: 0,
      }) as DOMRect;
    const spy = vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: HTMLElement) {
        if (this.tagName === "NAV") return rect(16, 343);
        if (this.getAttribute("aria-current") === "page") return rect(536, 92);
        return rect(0, 0);
      });
    Object.defineProperty(HTMLElement.prototype, "clientWidth", {
      configurable: true,
      get: () => 343,
    });
    Object.defineProperty(HTMLElement.prototype, "scrollWidth", {
      configurable: true,
      get: () => 640,
    });
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    render(<ProjectTabBar projectId={A} />);
    const nav = screen.getByRole("navigation", { name: "Project sections" });
    // Usage spans 520–612 in the bar's content → 612 + 24 − 343.
    expect(nav.scrollLeft).toBe(612 + TAB_REVEAL_MARGIN - 343);
    expect(scrollTo).not.toHaveBeenCalled();
    spy.mockRestore();
    scrollTo.mockRestore();
    delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
    delete (HTMLElement.prototype as { scrollWidth?: number }).scrollWidth;
  });
});
