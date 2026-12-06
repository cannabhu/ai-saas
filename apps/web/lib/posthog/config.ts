import type { GetPostHogConfigResponse } from "@askwell/shared";

/** PostHog's public project key and ingestion host for this environment. */
export type PostHogPublicConfig = NonNullable<GetPostHogConfigResponse["config"]>;

const KEY_VAR = "NEXT_PUBLIC_POSTHOG_KEY";
const HOST_VAR = "NEXT_PUBLIC_POSTHOG_HOST";

const warned = new Set<string>();

/** Logs a half-set or invalid PostHog env once per problem. Names the variable, never its value. */
function warnOnce(problem: string): void {
  if (warned.has(problem)) return;
  warned.add(problem);
  console.warn(`PostHog is off: ${problem}`);
}

/**
 * Reads the key and host at call time. The names are looked up through a
 * variable on purpose: Next inlines `process.env.NEXT_PUBLIC_*` written out
 * literally at build time, and a deploy must never keep another build's project.
 * Returns null unless both are set and the host is an http(s) URL. Neither set
 * is normal (tests, local dev) and stays quiet; anything in between warns.
 */
export function readPostHogConfig(
  env: Record<string, string | undefined> = process.env,
): PostHogPublicConfig | null {
  const key = env[KEY_VAR]?.trim();
  const host = env[HOST_VAR]?.trim().replace(/\/+$/, "");
  if (!key && !host) return null;
  if (!key) {
    warnOnce(`${HOST_VAR} is set but ${KEY_VAR} is missing.`);
    return null;
  }
  if (!host) {
    warnOnce(`${KEY_VAR} is set but ${HOST_VAR} is missing.`);
    return null;
  }
  // This key is served to every browser. Only a public project token (phc_)
  // may ever go out: never a personal (phx_) or project secret (phs_) key.
  if (!key.startsWith("phc_")) {
    warnOnce(`${KEY_VAR} must be the public project token (phc_…). PostHog stays off.`);
    return null;
  }
  if (!isHttpUrl(host)) {
    warnOnce(`${HOST_VAR} must be a full http(s) URL, e.g. https://eu.i.posthog.com.`);
    return null;
  }
  return { key, host };
}

function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === "https:" || protocol === "http:";
  } catch {
    return false;
  }
}

/** Test hook: forget which problems were already logged. */
export function resetPostHogConfigWarningsForTests(): void {
  warned.clear();
}
