"use client";

import type { ReactNode } from "react";
import { cn } from "../ui";
import { useScrolledPast } from "./use-scrolled-past";

/** How far (px) the page scrolls before the header turns solid glass. */
export const STICKY_NAV_THRESHOLD = 24;

type StickyNavProps = {
  children: ReactNode;
  className?: string;
  /** Classes for the inner row; it shrinks slightly (a transform, no layout change) once scrolled. */
  innerClassName?: string;
};

/**
 * A sticky header. At the top of the page it's light glass; once scrolled it
 * gets stronger glass, a stronger border and a shadow, and its content shrinks
 * slightly. The height never changes, so nothing below shifts. Colour and blur
 * changes are instant under reduced motion (the transition is motion-safe only).
 */
export function StickyNav({ children, className, innerClassName }: StickyNavProps) {
  const scrolled = useScrolledPast(STICKY_NAV_THRESHOLD);
  return (
    <header
      data-scrolled={scrolled}
      className={cn(
        "group/nav sticky top-0 z-20 border-b motion-safe:transition-[background-color,border-color,box-shadow,backdrop-filter] motion-safe:duration-300",
        scrolled
          ? "border-border-strong bg-glass-strong shadow-glass backdrop-blur-glass-strong"
          : "border-border bg-background/60 backdrop-blur-glass",
        className,
      )}
    >
      <div
        className={cn(
          "motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-data-[scrolled=true]/nav:scale-[0.97]",
          innerClassName,
        )}
      >
        {children}
      </div>
    </header>
  );
}
