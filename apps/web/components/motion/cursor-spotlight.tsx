"use client";

import { useRef, type ComponentPropsWithoutRef } from "react";
import { cn } from "../ui";
import { usePointerEffects } from "./media";
import { usePointerFrame } from "./use-pointer-frame";

export type SpotlightIntensity = "subtle" | "strong";

const SIZE: Record<SpotlightIntensity, string> = { subtle: "22rem", strong: "36rem" };

type CursorSpotlightProps = ComponentPropsWithoutRef<"div"> & {
  intensity?: SpotlightIntensity;
};

/**
 * A soft radial glow that follows the pointer inside this container. The glow
 * is one absolutely-placed layer behind the children; the pointer only updates
 * the CSS variables --x / --y (once per frame), and the glow fades in on hover.
 * Colour comes from the --aw-spotlight token; a mask fades it out before the
 * container's edges, so it never shows a hard line. Off on touch and reduced motion.
 */
export function CursorSpotlight({
  intensity = "strong",
  className,
  children,
  ...props
}: CursorSpotlightProps) {
  const ref = useRef<HTMLDivElement>(null);
  const enabled = usePointerEffects();

  usePointerFrame(ref, enabled, {
    onMove: (point, el) => {
      el.style.setProperty("--x", `${Math.round(point.x)}px`);
      el.style.setProperty("--y", `${Math.round(point.y)}px`);
      el.dataset.spotlight = "on";
    },
    onLeave: (el) => {
      el.dataset.spotlight = "off";
    },
  });

  return (
    <div
      ref={ref}
      data-spotlight="off"
      className={cn("group/spotlight relative isolate", className)}
      {...props}
    >
      {enabled ? (
        <div
          aria-hidden="true"
          data-intensity={intensity}
          style={{
            background: `radial-gradient(${SIZE[intensity]} circle at var(--x, 50%) var(--y, 50%), var(--aw-spotlight${intensity === "strong" ? "-strong" : ""}), transparent 70%)`,
          }}
          className="pointer-events-none absolute inset-0 -z-10 [mask-image:radial-gradient(farthest-side,black_65%,transparent)] opacity-0 transition-opacity duration-500 group-data-[spotlight=on]/spotlight:opacity-100"
        />
      ) : null}
      {children}
    </div>
  );
}
