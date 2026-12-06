// GET /api/posthog-config (no input)
/**
 * PostHog's public project key and ingestion host, read at request time.
 * `config` is null when this environment has no PostHog project: the client
 * then never loads PostHog.
 */
export interface GetPostHogConfigResponse {
  config: { key: string; host: string } | null;
}
