"use client";

import { useSyncExternalStore } from "react";

export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
export const FINE_POINTER_QUERY = "(hover: hover) and (pointer: fine)";

type MediaWindow = Pick<Window, "matchMedia"> | undefined;

function currentWindow(): MediaWindow {
  return typeof window === "undefined" ? undefined : window;
}

/** Whether a media query matches. False with no window or no matchMedia (SSR, old jsdom). */
export function matches(query: string, win: MediaWindow = currentWindow()): boolean {
  if (!win || typeof win.matchMedia !== "function") return false;
  return win.matchMedia(query).matches;
}

/** True when the user asked the OS for less motion. */
export function prefersReducedMotion(win: MediaWindow = currentWindow()): boolean {
  return matches(REDUCED_MOTION_QUERY, win);
}

/**
 * True only where pointer effects make sense: a precise pointer that can hover
 * (mouse, trackpad), and no reduced-motion request. Touch screens get false.
 */
export function pointerEffectsAllowed(win: MediaWindow = currentWindow()): boolean {
  return matches(FINE_POINTER_QUERY, win) && !prefersReducedMotion(win);
}

/** True when motion may run at all (no reduced-motion request). */
export function motionAllowed(win: MediaWindow = currentWindow()): boolean {
  return !prefersReducedMotion(win);
}

function subscribe(onChange: () => void): () => void {
  const win = currentWindow();
  if (!win || typeof win.matchMedia !== "function") return () => {};
  const lists = [win.matchMedia(REDUCED_MOTION_QUERY), win.matchMedia(FINE_POINTER_QUERY)];
  for (const list of lists) list.addEventListener("change", onChange);
  return () => {
    for (const list of lists) list.removeEventListener("change", onChange);
  };
}

/** Live `pointerEffectsAllowed()`: updates when the OS setting or the pointer changes. False on the server. */
export function usePointerEffects(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => pointerEffectsAllowed(),
    () => false,
  );
}

/** Live `motionAllowed()`. False on the server, so the first paint never animates in. */
export function useMotionAllowed(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => motionAllowed(),
    () => false,
  );
}
