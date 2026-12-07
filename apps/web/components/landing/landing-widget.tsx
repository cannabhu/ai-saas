"use client";

import { useEffect } from "react";

/** The attribute the widget's host element carries (apps/widget/src/button.ts). */
export const WIDGET_HOST_SELECTOR = "[data-askwell-widget]";
/** How long after the landing unmounts a late-rendering widget is still removed. */
const LATE_RENDER_MS = 10_000;

// One watcher for the page: while the landing is mounted it keeps a single widget (a
// remount can start a second load); after it unmounts it removes any widget that
// finishes loading late, so the button never follows the visitor to another page.
let watcher: MutationObserver | null = null;
let stopTimer: ReturnType<typeof setTimeout> | null = null;

function watch(keep: 0 | 1, stopAfterMs?: number): void {
  watcher?.disconnect();
  if (stopTimer) clearTimeout(stopTimer);
  stopTimer = null;
  const prune = () => {
    document.querySelectorAll(WIDGET_HOST_SELECTOR).forEach((host, index) => {
      if (index >= keep) host.remove();
    });
  };
  prune();
  watcher = new MutationObserver(prune);
  watcher.observe(document.body, { childList: true });
  if (stopAfterMs !== undefined) {
    stopTimer = setTimeout(() => {
      watcher?.disconnect();
      watcher = null;
    }, stopAfterMs);
  }
}

/**
 * Loads the app's own widget on the landing page: `/widget.js` from this origin with
 * the landing project's public key. Added from an effect, not as a plain <script> in
 * the HTML, so it also runs after client-side navigation, and is taken away again when
 * the visitor leaves the landing page.
 */
export function LandingWidget({ widgetKey }: { widgetKey: string }) {
  useEffect(() => {
    watch(1);
    const script = document.createElement("script");
    script.src = "/widget.js";
    script.defer = true;
    script.dataset.key = widgetKey;
    document.body.appendChild(script);
    return () => {
      script.remove();
      watch(0, LATE_RENDER_MS);
    };
  }, [widgetKey]);

  return null;
}
