"use client";

import { useEffect, useRef, type RefObject } from "react";

/** The pointer relative to the element: px from its top-left, and 0–1 across its box. */
export type PointerPoint = {
  x: number;
  y: number;
  /** 0 at the left edge, 1 at the right. */
  px: number;
  /** 0 at the top edge, 1 at the bottom. */
  py: number;
  width: number;
  height: number;
};

export function pointerPoint(
  rect: Pick<DOMRect, "left" | "top" | "width" | "height">,
  clientX: number,
  clientY: number,
): PointerPoint {
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  return {
    x,
    y,
    px: rect.width ? x / rect.width : 0.5,
    py: rect.height ? y / rect.height : 0.5,
    width: rect.width,
    height: rect.height,
  };
}

/** Why `onLeave` ran. */
export type LeaveReason = "leave" | "disable";

type Handlers = {
  /** At most once per animation frame while the pointer moves over the element. */
  onMove: (point: PointerPoint, element: HTMLElement) => void;
  /**
   * Reset to rest. `reason` is "leave" when the pointer left (ease back), or
   * "disable" when the effect turned off (reduced motion switched on, touch,
   * unmount): reset at once, with no animation.
   */
  onLeave: (element: HTMLElement, reason: LeaveReason) => void;
};

/**
 * Calls `onMove` once per animation frame with the latest pointer position over
 * `ref`, and `onLeave` when it leaves. Does nothing unless `enabled` (callers pass
 * `usePointerEffects()`), so touch devices and reduced motion attach no listeners.
 * Handlers should write styles directly (transforms, CSS variables): no React state.
 */
export function usePointerFrame(
  ref: RefObject<HTMLElement | null>,
  enabled: boolean,
  handlers: Handlers,
): void {
  // The latest handlers, without re-binding listeners on every render.
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });

  useEffect(() => {
    const element = ref.current;
    if (!element || !enabled) return;

    let frame = 0;
    let last: PointerEvent | null = null;

    const flush = () => {
      frame = 0;
      if (!last) return;
      latest.current.onMove(
        pointerPoint(element.getBoundingClientRect(), last.clientX, last.clientY),
        element,
      );
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType && event.pointerType !== "mouse" && event.pointerType !== "pen") return;
      last = event;
      if (!frame) frame = requestAnimationFrame(flush);
    };
    const leave = (reason: LeaveReason) => {
      last = null;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      latest.current.onLeave(element, reason);
    };

    element.addEventListener("pointermove", move, { passive: true });
    const onPointerLeave = () => leave("leave");
    element.addEventListener("pointerleave", onPointerLeave);
    return () => {
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerleave", onPointerLeave);
      leave("disable");
    };
  }, [ref, enabled]);
}
