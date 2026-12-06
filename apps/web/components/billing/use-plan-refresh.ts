"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export const REFRESH_INTERVAL_MS = 3000;
export const REFRESH_TIMEOUT_MS = 60_000;

export type UpgradeState = "idle" | "updating" | "timed-out";

/**
 * After checkout the plan changes only when Clerk's webhook lands. While
 * `waiting`, reload the server data (router.refresh) every few seconds, so the
 * page shows the plan from `accounts` as soon as it changes. Stops after
 * REFRESH_TIMEOUT_MS and asks the owner to reload. The client never sets the plan.
 */
export function usePlanRefresh(waiting: boolean): UpgradeState {
  const router = useRouter();
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    if (!waiting) return;
    const interval = setInterval(() => router.refresh(), REFRESH_INTERVAL_MS);
    const timeout = setTimeout(() => {
      clearInterval(interval);
      setTimedOut(true);
    }, REFRESH_TIMEOUT_MS);
    return () => {
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, [waiting, router]);

  if (!waiting) return "idle";
  return timedOut ? "timed-out" : "updating";
}
