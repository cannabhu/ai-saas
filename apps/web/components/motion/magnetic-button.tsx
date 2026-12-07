"use client";

import { useRef, type ReactNode } from "react";
import { cn } from "../ui";
import { usePointerEffects } from "./media";
import { usePointerFrame, type PointerPoint } from "./use-pointer-frame";

export type MagneticStrength = "subtle" | "strong";

/** How far (px) the child may drift at the edge of its box. */
export const MAGNETIC_MAX_PX: Record<MagneticStrength, number> = { subtle: 3, strong: 10 };

/** The drift toward the pointer: proportional to the offset from the centre, capped. */
export function magneticOffset(point: PointerPoint, maxPx: number): { x: number; y: number } {
  const clamp = (v: number) => Math.max(-1, Math.min(1, v));
  return {
    x: Math.round(clamp(point.px * 2 - 1) * maxPx * 10) / 10,
    y: Math.round(clamp(point.py * 2 - 1) * maxPx * 10) / 10,
  };
}

type MagneticButtonProps = {
  children: ReactNode;
  strength?: MagneticStrength;
  className?: string;
};

/**
 * Wraps one button or link: it drifts toward the pointer while hovered and
 * springs back on leave. The wrapper is inline-block with a little padding (8 px) so
 * the pull starts just outside the child; the padding is cancelled by a
 * negative margin, so nothing around it moves. Off on touch and reduced motion.
 */
export function MagneticButton({ children, strength = "strong", className }: MagneticButtonProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const enabled = usePointerEffects();
  const max = MAGNETIC_MAX_PX[strength];

  usePointerFrame(ref, enabled, {
    onMove: (point, el) => {
      const { x, y } = magneticOffset(point, max);
      const mover = el.firstElementChild as HTMLElement | null;
      if (!mover) return;
      mover.style.transition = "transform 120ms ease-out";
      mover.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    },
    onLeave: (el, reason) => {
      const mover = el.firstElementChild as HTMLElement | null;
      if (!mover) return;
      // A soft overshoot on the way back (the "spring"); none if the effect was turned off.
      mover.style.transition =
        reason === "leave" ? "transform 500ms cubic-bezier(0.34, 1.56, 0.64, 1)" : "none";
      mover.style.transform = "";
    },
  });

  return (
    <span ref={ref} data-magnetic={strength} className={cn("-m-2 inline-flex p-2", className)}>
      {/* Only this inner span moves: the child keeps its own transitions (e.g. the Button lift). */}
      <span data-magnetic-mover="" className="inline-flex">
        {children}
      </span>
    </span>
  );
}
