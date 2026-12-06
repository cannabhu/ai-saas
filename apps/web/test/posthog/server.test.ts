// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const instances: {
  key: string;
  options: unknown;
  captureImmediate: ReturnType<typeof vi.fn>;
  captureExceptionImmediate: ReturnType<typeof vi.fn>;
}[] = [];
vi.mock("server-only", () => ({}));
vi.mock("posthog-node", () => ({
  PostHog: vi.fn(function (this: unknown, key: string, options: unknown) {
    const instance = {
      key,
      options,
      captureImmediate: vi.fn(async () => {}),
      captureExceptionImmediate: vi.fn(async () => {}),
    };
    instances.push(instance);
    return instance;
  }),
}));

const { captureServerEvent, captureServerException, getPostHogServer } =
  await import("../../lib/posthog/server");

function configure(key = "phc_test") {
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", key);
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", "https://us.i.posthog.com");
}

beforeEach(() => {
  instances.length = 0;
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "");
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("PostHog server helper", () => {
  it("does nothing without a key: no client, no throw", async () => {
    expect(getPostHogServer()).toBeNull();
    await expect(
      captureServerEvent({ distinctId: "user_1", event: "project_created" }),
    ).resolves.toBeUndefined();
    await expect(captureServerException(new Error("boom"))).resolves.toBeUndefined();
    expect(instances).toHaveLength(0);
  });

  it("sends events right away with the owner's Clerk id and waits for them", async () => {
    configure();
    await captureServerEvent({
      distinctId: "user_1",
      event: "project_created",
      properties: { plan: "free" },
    });
    expect(instances).toHaveLength(1);
    expect(instances[0]?.options).toMatchObject({
      host: "https://us.i.posthog.com",
      flushAt: 1,
      flushInterval: 0,
      requestTimeout: 2000,
      fetchRetryCount: 0,
    });
    expect(instances[0]?.captureImmediate).toHaveBeenCalledWith({
      distinctId: "user_1",
      event: "project_created",
      properties: { plan: "free" },
    });
  });

  it("reuses one client while the config is the same, and makes a new one when it changes", () => {
    configure("phc_a");
    const first = getPostHogServer();
    expect(getPostHogServer()).toBe(first);
    configure("phc_b");
    expect(getPostHogServer()).not.toBe(first);
    expect(instances.map((i) => i.key)).toEqual(["phc_a", "phc_b"]);
  });

  it("sends exceptions with their distinct id and properties", async () => {
    configure("phc_exc");
    const error = new Error("boom");
    await captureServerException(error, { distinctId: "user_2", properties: { path: "/x" } });
    expect(instances.at(-1)?.captureExceptionImmediate).toHaveBeenCalledWith(error, {
      distinctId: "user_2",
      properties: { path: "/x" },
    });
  });

  it("uses the browser's distinct id from the request headers when none is given", async () => {
    configure("phc_hdr");
    const error = new Error("boom");
    await captureServerException(error, {
      requestHeaders: { "x-posthog-distinct-id": " user_9 " },
    });
    await captureServerException(error, {
      requestHeaders: { "x-posthog-distinct-id": ["a", "b"] },
    });
    await captureServerException(error, {
      distinctId: "user_explicit",
      requestHeaders: { "x-posthog-distinct-id": "user_9" },
    });
    const calls = instances.at(-1)?.captureExceptionImmediate.mock.calls as [
      unknown,
      { distinctId?: string },
    ][];
    expect(calls.map(([, o]) => o.distinctId)).toEqual(["user_9", undefined, "user_explicit"]);
  });

  it("never throws when PostHog fails; it logs instead", async () => {
    configure("phc_fail");
    const client = getPostHogServer() as unknown as (typeof instances)[number];
    client.captureImmediate.mockRejectedValueOnce(new Error("network"));
    client.captureExceptionImmediate.mockRejectedValueOnce(new Error("network"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(captureServerEvent({ distinctId: "user_1", event: "x" })).resolves.toBeUndefined();
    await expect(captureServerException(new Error("boom"))).resolves.toBeUndefined();
    expect(log).toHaveBeenCalledTimes(2);
  });
});
