/** PostHog's public project key and ingestion host for this environment. */
export type PostHogPublicConfig = { key: string; host: string };

/**
 * GET /api/posthog-config response. `config` is null when this environment has
 * no PostHog project: the client then never loads PostHog.
 * TODO(lead): move to packages/shared if approved (contract change).
 */
export type GetPostHogConfigResponse = { config: PostHogPublicConfig | null };

const KEY_VAR = "NEXT_PUBLIC_POSTHOG_KEY";
const HOST_VAR = "NEXT_PUBLIC_POSTHOG_HOST";

/**
 * Reads the key and host at call time. The names are looked up through a
 * variable on purpose: Next inlines `process.env.NEXT_PUBLIC_*` written out
 * literally at build time, and a deploy must never keep another build's project.
 * Returns null unless both are set and the host is an http(s) URL.
 */
export function readPostHogConfig(
  env: Record<string, string | undefined> = process.env,
): PostHogPublicConfig | null {
  const key = env[KEY_VAR]?.trim();
  const host = env[HOST_VAR]?.trim().replace(/\/+$/, "");
  if (!key || !host) return null;
  try {
    const { protocol } = new URL(host);
    if (protocol !== "https:" && protocol !== "http:") return null;
  } catch {
    return null;
  }
  return { key, host };
}
