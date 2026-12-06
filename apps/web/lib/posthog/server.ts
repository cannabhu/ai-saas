import "server-only";
import { PostHog } from "posthog-node";
import { readPostHogConfig } from "./config";

type Properties = Record<string, unknown>;

let cached: { client: PostHog; key: string; host: string } | null = null;

/**
 * The shared posthog-node client, or null when PostHog isn't configured
 * (tests, local dev): every helper below is then a no-op.
 * flushAt 1 / flushInterval 0: serverless functions freeze once they respond,
 * so nothing waits in a batch. The helpers also await each send.
 */
export function getPostHogServer(): PostHog | null {
  const config = readPostHogConfig();
  if (!config) return null;
  if (cached && cached.key === config.key && cached.host === config.host) return cached.client;
  const client = new PostHog(config.key, { host: config.host, flushAt: 1, flushInterval: 0 });
  cached = { client, ...config };
  return client;
}

/**
 * Sends one event as the owner (their Clerk user id) and waits for the upload,
 * so it's done before the function returns. Never throws: analytics must not
 * break a request.
 */
export async function captureServerEvent(input: {
  distinctId: string;
  event: string;
  properties?: Properties;
}): Promise<void> {
  const client = getPostHogServer();
  if (!client) return;
  try {
    await client.captureImmediate({
      distinctId: input.distinctId,
      event: input.event,
      properties: input.properties,
    });
  } catch (error) {
    console.error("PostHog: capture failed", input.event, error);
  }
}

/** Sends a server error to error tracking and waits for the upload. Never throws. */
export async function captureServerException(
  error: unknown,
  input: { distinctId?: string; properties?: Properties } = {},
): Promise<void> {
  const client = getPostHogServer();
  if (!client) return;
  try {
    await client.captureExceptionImmediate(error, {
      distinctId: input.distinctId,
      properties: input.properties,
    });
  } catch (sendError) {
    console.error("PostHog: exception capture failed", sendError);
  }
}
