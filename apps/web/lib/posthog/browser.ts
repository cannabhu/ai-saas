import type { GetPostHogConfigResponse } from "@askwell/shared";
import type { PostHog } from "posthog-js";
import { isEmbedPath, isReplayPath } from "./paths";

export const POSTHOG_CONFIG_PATH = "/api/posthog-config";

let loading: Promise<PostHog | null> | null = null;

/**
 * Loads and initialises posthog-js once, from GET /api/posthog-config, so a
 * deploy never keeps another build's project. Resolves to null on /embed (no
 * request at all), when PostHog isn't set up, or when anything fails:
 * analytics must never break the page.
 */
export function loadPostHog(pathname: string): Promise<PostHog | null> {
  if (isEmbedPath(pathname)) return Promise.resolve(null);
  loading ??= init().catch(() => null);
  return loading;
}

async function init(): Promise<PostHog | null> {
  const res = await fetch(POSTHOG_CONFIG_PATH, { cache: "no-store" });
  if (!res.ok) return null;
  const { config } = (await res.json()) as GetPostHogConfigResponse;
  if (!config) return null;
  const { default: posthog } = await import("posthog-js");
  posthog.init(config.key, {
    api_host: config.host,
    defaults: "2026-08-30",
    person_profiles: "identified_only",
    capture_exceptions: true,
    // Same-origin API calls carry the PostHog ids, so server errors link to this person.
    tracing_headers: [window.location.hostname],
    // Replay is started per page by syncReplay: landing and dashboard only.
    disable_session_recording: true,
    session_recording: { maskAllInputs: true },
  });
  return posthog;
}

/**
 * Records only on replay pages. Off them it always stops: stopping also
 * cancels a start whose recorder script is still loading, which
 * sessionRecordingStarted() doesn't report yet.
 */
export function syncReplay(posthog: PostHog, pathname: string): void {
  if (!isReplayPath(pathname)) {
    posthog.stopSessionRecording();
    return;
  }
  if (!posthog.sessionRecordingStarted()) posthog.startSessionRecording();
}

/** Test hook: forget the loaded instance. */
export function resetPostHogLoaderForTests(): void {
  loading = null;
}
