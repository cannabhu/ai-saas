import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { BackToTop } from "./back-to-top";
import { StickyNav, STICKY_NAV_THRESHOLD } from "./sticky-nav";
import { mockMedia, syncAnimationFrames } from "./test-utils";

const scrollTo = (y: number) => {
  Object.defineProperty(window, "scrollY", { value: y, configurable: true });
  act(() => {
    window.dispatchEvent(new Event("scroll"));
  });
};

beforeEach(() => {
  syncAnimationFrames();
  Object.defineProperty(window, "innerHeight", { value: 800, configurable: true });
  scrollTo(0);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("StickyNav", () => {
  it("turns solid glass once scrolled, without changing its height class", () => {
    render(<StickyNav innerClassName="h-16">nav</StickyNav>);
    const header = screen.getByRole("banner");
    expect(header.dataset.scrolled).toBe("false");
    scrollTo(STICKY_NAV_THRESHOLD + 1);
    expect(header.dataset.scrolled).toBe("true");
    expect(header.className).toContain("bg-glass-strong");
    expect(header.firstElementChild?.className).toContain("h-16");
  });
});

describe("BackToTop", () => {
  it("is hidden and inert until one screen down", () => {
    mockMedia();
    render(<BackToTop />);
    const button = screen.getByRole("button", { name: "Back to top", hidden: true });
    expect(button.hasAttribute("inert")).toBe(true);
    scrollTo(500);
    expect(button.hasAttribute("inert")).toBe(true);
    scrollTo(801);
    expect(button.hasAttribute("inert")).toBe(false);
    expect(button.dataset.visible).toBe("true");
  });

  it("scrolls smoothly to the top", () => {
    mockMedia({ reduced: false });
    const spy = vi.fn();
    vi.stubGlobal("scrollTo", spy);
    window.scrollTo = spy;
    render(<BackToTop />);
    scrollTo(2000);
    fireEvent.click(screen.getByRole("button", { name: "Back to top" }));
    expect(spy).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
  });

  it("jumps without animation under reduced motion", () => {
    mockMedia({ reduced: true });
    const spy = vi.fn();
    window.scrollTo = spy;
    render(<BackToTop />);
    scrollTo(2000);
    fireEvent.click(screen.getByRole("button", { name: "Back to top" }));
    expect(spy).toHaveBeenCalledWith({ top: 0, behavior: "auto" });
  });
});
