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
  const client = new PostHog(config.key, {
    host: config.host,
    flushAt: 1,
    flushInterval: 0,
    // Don't hold a serverless function open for long if PostHog is slow.
    requestTimeout: 2000,
    fetchRetryCount: 0,
    // Uncaught exceptions and unhandled rejections. The edge runtime can't
    // register process listeners, so Node.js only.
    enableExceptionAutocapture: process.env.NEXT_RUNTIME === "nodejs",
  });
  cached = { client, ...config };
  return client;
}

type RequestHeaders = Record<string, string | string[] | undefined>;

/** The browser's PostHog distinct id, if posthog-js sent it (tracing headers). */
function browserDistinctId(headers: RequestHeaders | undefined): string | undefined {
  const value = headers?.["x-posthog-distinct-id"];
  if (typeof value !== "string") return undefined;
  const id = value.trim();
  return id && id.length <= 200 ? id : undefined;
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

/**
 * Sends a server error to error tracking and waits for the upload. Never throws.
 * The distinct id is the one given, else the browser's from the request headers,
 * else PostHog's personless id.
 */
export async function captureServerException(
  error: unknown,
  input: { distinctId?: string; properties?: Properties; requestHeaders?: RequestHeaders } = {},
): Promise<void> {
  const client = getPostHogServer();
  if (!client) return;
  try {
    await client.captureExceptionImmediate(error, {
      distinctId: input.distinctId ?? browserDistinctId(input.requestHeaders),
      properties: input.properties,
    });
  } catch (sendError) {
    console.error("PostHog: exception capture failed", sendError);
  }
}
