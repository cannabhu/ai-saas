// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const afterTasks: (() => Promise<unknown>)[] = [];
const scope = { inRequest: true };
const captureServerEvent = vi.fn(async () => {});
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({
  after: (task: () => Promise<unknown>) => {
    if (!scope.inRequest) throw new Error("`after` was called outside a request scope");
    afterTasks.push(task);
  },
}));
vi.mock("../../lib/posthog/server", () => ({ captureServerEvent }));

const { trackServerEvent, TRACK_TIMEOUT_MS } = await import("../../lib/posthog/track");

let log: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.clearAllMocks();
  afterTasks.length = 0;
  scope.inRequest = true;
  log = vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("trackServerEvent", () => {
  it("sends nothing during the request, only after the response", async () => {
    const resolve = vi.fn(() => ({ distinctId: "user_1", properties: { projectId: "p1" } }));
    trackServerEvent("project_created", resolve);
    expect(resolve).not.toHaveBeenCalled();
    expect(captureServerEvent).not.toHaveBeenCalled();
    expect(afterTasks).toHaveLength(1);
    await afterTasks[0]?.();
    expect(captureServerEvent).toHaveBeenCalledWith({
      distinctId: "user_1",
      event: "project_created",
      properties: { projectId: "p1" },
    });
  });

  it("skips the event when resolve returns null", async () => {
    trackServerEvent("first_chat", async () => null);
    await afterTasks[0]?.();
    expect(captureServerEvent).not.toHaveBeenCalled();
  });

  it("never throws: a failing resolve or send is logged, by event name", async () => {
    trackServerEvent("message_blocked", async () => {
      throw new Error("db down");
    });
    captureServerEvent.mockRejectedValueOnce(new Error("posthog down"));
    trackServerEvent("signed_up", () => ({ distinctId: "user_1", properties: {} }));
    await expect(Promise.all(afterTasks.map((t) => t()))).resolves.toBeDefined();
    expect(log.mock.calls.map((call: unknown[]) => call[1])).toEqual([
      "message_blocked",
      "signed_up",
    ]);
  });

  it("gives up on a hung send after the timeout, and logs it", async () => {
    vi.useFakeTimers();
    try {
      captureServerEvent.mockImplementationOnce(() => new Promise(() => {}));
      trackServerEvent("signed_up", () => ({ distinctId: "user_1", properties: {} }));
      const done = afterTasks[0]?.();
      await vi.advanceTimersByTimeAsync(TRACK_TIMEOUT_MS);
      await expect(done).resolves.toBeUndefined();
      expect(log).toHaveBeenCalledWith(
        "PostHog: event failed",
        "signed_up",
        expect.stringContaining("timed out"),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("outside a request scope it sends in the background instead of throwing", async () => {
    scope.inRequest = false;
    expect(() =>
      trackServerEvent("signed_up", () => ({ distinctId: "user_1", properties: {} })),
    ).not.toThrow();
    await vi.waitFor(() => expect(captureServerEvent).toHaveBeenCalledTimes(1));
  });
});
