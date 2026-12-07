"use client";

import { cn } from "../ui";
import { prefersReducedMotion } from "./media";
import { useScrolledPast } from "./use-scrolled-past";

const oneScreen = (viewportHeight: number) => viewportHeight;

/**
 * A floating glass button that appears after about one screen of scrolling and
 * scrolls back to the top (smoothly, unless reduced motion is on). While hidden
 * it's `inert`, so it can't be focused or clicked.
 */
export function BackToTop({ className }: { className?: string }) {
  const visible = useScrolledPast(oneScreen);

  const toTop = () => {
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
    // The button turns inert at the top: move keyboard focus to the page's first
    // link (the logo) so it isn't lost.
    document
      .querySelector<HTMLElement>("a[href], button:not([disabled])")
      ?.focus({ preventScroll: true });
  };

  return (
    <button
      type="button"
      aria-label="Back to top"
      onClick={toTop}
      inert={!visible}
      data-visible={visible}
      className={cn(
        "fixed right-4 bottom-4 z-30 flex size-11 items-center justify-center rounded-pill border border-border-strong bg-glass-strong text-foreground shadow-elevated backdrop-blur-glass-strong sm:right-6 sm:bottom-6",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        "hover:bg-surface-hover motion-safe:transition-[opacity,transform,background-color] motion-safe:duration-300",
        visible ? "opacity-100" : "pointer-events-none opacity-0 motion-safe:translate-y-3",
        className,
      )}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        className="size-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M10 16V4M4.5 9.5 10 4l5.5 5.5" />
      </svg>
    </button>
  );
}
