"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { loadPostHog, syncReplay } from "../../lib/posthog/browser";

/**
 * Starts or stops session replay for the page on screen. It runs after the
 * route has rendered (committed pathname), so a navigation never records the
 * previous page. Renders nothing. Does nothing on /embed.
 */
export function PostHogReplay() {
  const pathname = usePathname();

  useEffect(() => {
    let cancelled = false;
    void loadPostHog(pathname).then((posthog) => {
      if (posthog && !cancelled) syncReplay(posthog, pathname);
    });
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  return null;
}
