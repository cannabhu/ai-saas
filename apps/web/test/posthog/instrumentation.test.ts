// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const captureServerException = vi.fn(async () => {});
const getPostHogServer = vi.fn(() => null);
vi.mock("../../lib/posthog/server", () => ({ captureServerException, getPostHogServer }));

const { onRequestError, register } = await import("../../instrumentation");

const request = {
  path: "/api/projects",
  method: "POST",
  headers: { "x-posthog-distinct-id": "user_1" },
};
const context = {
  routerKind: "App Router",
  routePath: "/api/projects",
  routeType: "route",
  renderSource: undefined,
  revalidateReason: undefined,
} as const;

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.unstubAllEnvs());

describe("instrumentation", () => {
  it("sends request errors to PostHog with the route, on Node.js", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    const error = new Error("boom");
    await onRequestError(error, request, context);
    expect(captureServerException).toHaveBeenCalledWith(error, {
      requestHeaders: request.headers,
      properties: {
        $current_url: "/api/projects",
        method: "POST",
        router_kind: "App Router",
        route_path: "/api/projects",
        route_type: "route",
      },
    });
  });

  it("skips the edge runtime", async () => {
    vi.stubEnv("NEXT_RUNTIME", "edge");
    await onRequestError(new Error("boom"), request, context);
    await register();
    expect(captureServerException).not.toHaveBeenCalled();
    expect(getPostHogServer).not.toHaveBeenCalled();
  });

  it("never throws if reporting fails", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    captureServerException.mockRejectedValueOnce(new Error("down"));
    await expect(onRequestError(new Error("boom"), request, context)).resolves.toBeUndefined();
  });

  it("starts the server client on Node.js", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    await register();
    expect(getPostHogServer).toHaveBeenCalled();
  });
});
