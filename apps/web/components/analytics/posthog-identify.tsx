"use client";

import { useAuth } from "@clerk/nextjs";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { loadPostHog } from "../../lib/posthog/browser";

/**
 * Links PostHog to the signed-in owner by their Clerk user id, and resets it
 * on sign-out so the next person on this browser starts anonymous.
 * Renders nothing. Does nothing on /embed.
 */
export function PostHogIdentify() {
  const { isLoaded, userId } = useAuth();
  const pathname = usePathname();

  useEffect(() => {
    if (!isLoaded) return;
    let cancelled = false;
    void loadPostHog(pathname).then((posthog) => {
      if (!posthog || cancelled) return;
      if (userId) {
        if (posthog.get_distinct_id() !== userId) posthog.identify(userId);
      } else if (posthog.get_property("$user_state") === "identified") {
        posthog.reset();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isLoaded, userId, pathname]);

  return null;
}
