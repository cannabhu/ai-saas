"use client";

import { useRef, type ReactNode } from "react";
import { cn } from "../ui";
import { usePointerEffects } from "./media";
import { usePointerFrame, type PointerPoint } from "./use-pointer-frame";

/** Rotation toward the pointer: up to `maxDeg` at the edges, 0 at the centre. */
export function tiltAngles(
  point: PointerPoint,
  maxDeg: number,
): { rotateX: number; rotateY: number } {
  const clamp = (v: number) => Math.max(-1, Math.min(1, v));
  const round = (v: number) => Math.round(v * 100) / 100 || 0;
  return {
    // Pointer near the top tips the top edge toward the viewer.
    rotateX: round(clamp(0.5 - point.py) * 2 * maxDeg),
    rotateY: round(clamp(point.px - 0.5) * 2 * maxDeg),
  };
}

type TiltCardProps = {
  children: ReactNode;
  /** The most the card turns, in degrees. Landing ~6, dashboard ~2. */
  maxAngle?: number;
  className?: string;
};

/**
 * Tilts its child in 3D toward the pointer, with a glare highlight where the
 * pointer is (the --aw-glare token). Transforms and opacity only; resets on
 * leave. Off on touch and reduced motion (the card is then a plain block).
 */
export function TiltCard({ children, maxAngle = 6, className }: TiltCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const enabled = usePointerEffects();

  usePointerFrame(ref, enabled, {
    onMove: (point, el) => {
      const { rotateX, rotateY } = tiltAngles(point, maxAngle);
      el.style.transition = "transform 120ms ease-out";
      el.style.transform = `perspective(900px) rotateX(${rotateX}deg) rotateY(${rotateY}deg)`;
      el.style.setProperty("--gx", `${Math.round(point.px * 100)}%`);
      el.style.setProperty("--gy", `${Math.round(point.py * 100)}%`);
      el.dataset.tilt = "on";
    },
    onLeave: (el, reason) => {
      el.style.transition =
        reason === "leave" ? "transform 450ms cubic-bezier(0.22, 1, 0.36, 1)" : "none";
      el.style.transform = "";
      el.dataset.tilt = "off";
    },
  });

  return (
    <div
      ref={ref}
      data-tilt="off"
      className={cn("group/tilt relative h-full rounded-panel will-change-transform", className)}
    >
      {children}
      {enabled ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] opacity-0 transition-opacity duration-300 group-data-[tilt=on]/tilt:opacity-100"
          style={{
            background:
              "radial-gradient(18rem circle at var(--gx, 50%) var(--gy, 50%), var(--aw-glare), transparent 65%)",
          }}
        />
      ) : null}
    </div>
  );
}
