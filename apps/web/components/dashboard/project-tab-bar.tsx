"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { cn } from "../ui/cn";
import { NavIcon } from "./nav-icon";
import { PROJECT_TABS, isTabActive, projectTabHref } from "./project-tabs";

/** Room left beside the active tab when it's scrolled into view, so its neighbour peeks in. */
export const TAB_REVEAL_MARGIN = 24;

/**
 * The scrollLeft that brings a tab fully into its scroller, or null when it's already
 * in view. Positions are in the scroller's content coordinates (0 = its left edge
 * at scrollLeft 0).
 */
export function scrollLeftToReveal(
  scroller: { scrollLeft: number; clientWidth: number; scrollWidth: number },
  tab: { left: number; width: number },
  margin = TAB_REVEAL_MARGIN,
): number | null {
  const viewStart = scroller.scrollLeft;
  const viewEnd = viewStart + scroller.clientWidth;
  const maxScroll = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
  if (tab.left >= viewStart && tab.left + tab.width <= viewEnd) return null;
  const target =
    tab.left < viewStart ? tab.left - margin : tab.left + tab.width + margin - scroller.clientWidth;
  return Math.min(maxScroll, Math.max(0, Math.round(target)));
}

/**
 * A project's sections as tabs. Links, so each tab is its own page; the active one
 * carries aria-current. Scrolls sideways when it doesn't fit (375 px), and scrolls the
 * active tab into view, so Customize, Install or Usage isn't hidden off the edge.
 */
export function ProjectTabBar({ projectId }: { projectId: string }) {
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const nav = navRef.current;
    const active = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !active) return;
    const navBox = nav.getBoundingClientRect();
    const tabBox = active.getBoundingClientRect();
    const left = scrollLeftToReveal(nav, {
      left: tabBox.left - navBox.left + nav.scrollLeft,
      width: tabBox.width,
    });
    // Only the tab bar scrolls (never the page), at once: no motion to opt out of.
    if (left !== null) nav.scrollLeft = left;
  }, [pathname]);

  return (
    <nav ref={navRef} aria-label="Project sections" className="-mx-1 overflow-x-auto px-1 pb-1">
      <ul className="flex w-max min-w-full gap-1 rounded-panel border border-border bg-glass p-1 shadow-glass backdrop-blur-glass">
        {PROJECT_TABS.map((tab) => {
          const active = isTabActive(tab, projectId, pathname);
          return (
            <li key={tab.label}>
              <Link
                href={projectTabHref(projectId, tab)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex h-9 items-center gap-2 whitespace-nowrap rounded-control px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                  // An underline grows from the centre on hover (transform only, motion-safe).
                  "after:absolute after:inset-x-3 after:bottom-1 after:h-px after:scale-x-0 after:rounded-pill after:bg-foreground after:opacity-0 motion-safe:after:transition-[transform,opacity] motion-safe:after:duration-200",
                  active
                    ? "bg-accent text-accent-foreground shadow-glass"
                    : "text-muted hover:bg-surface-hover hover:text-foreground hover:after:scale-x-100 hover:after:opacity-50",
                )}
              >
                <NavIcon name={tab.icon} />
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
