import type { Instrumentation } from "next";

/** Starts the posthog-node client on the Node.js runtime (no-op without a key). */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { getPostHogServer } = await import("./lib/posthog/server");
  getPostHogServer();
}

/**
 * Server Components, Route Handlers and Server Actions that throw: send the
 * error to PostHog error tracking, with the route but no request body.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  try {
    const { captureServerException } = await import("./lib/posthog/server");
    await captureServerException(error, {
      requestHeaders: request.headers,
      properties: {
        $current_url: request.path,
        method: request.method,
        router_kind: context.routerKind,
        route_path: context.routePath,
        route_type: context.routeType,
      },
    });
  } catch {
    // Reporting must never get in the way of Next handling the original error.
  }
};
