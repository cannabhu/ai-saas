import type { GetPostHogConfigResponse } from "@askwell/shared";
import { readPostHogConfig } from "../../../lib/posthog";

// Read on every request, never at build time: a preview and production use
// different PostHog projects, and the client inits only from this response.
export const dynamic = "force-dynamic";

/** GET /api/posthog-config: PostHog's public key and host. Public route; both values are public. */
export function GET(): Response {
  const body: GetPostHogConfigResponse = { config: readPostHogConfig() };
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
}
