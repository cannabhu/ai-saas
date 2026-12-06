// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const trackServerEvent = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("../../lib/posthog/track", () => ({ trackServerEvent }));

const lookup = { row: null as null | { id: string; owner_id: string }, error: null as unknown };
const eq = vi.fn(() => ({ maybeSingle: async () => ({ data: lookup.row, error: lookup.error }) }));
const select = vi.fn(() => ({ eq }));
const from = vi.fn(() => ({ select }));
vi.mock("../../lib/supabase", () => ({ createServiceClient: () => ({ from }) }));

const { trackMessageBlocked } = await import("../../lib/arcjet/track-blocked");
const KEY = `pk_${"a".repeat(64)}`;

beforeEach(() => {
  vi.clearAllMocks();
  lookup.row = { id: "proj_1", owner_id: "user_owner" };
  lookup.error = null;
});

type Resolve = () => Promise<unknown>;

describe("trackMessageBlocked", () => {
  it("sends message_blocked as the project's owner with the project id and reason only", async () => {
    trackMessageBlocked(KEY, "injection");
    expect(trackServerEvent).toHaveBeenCalledTimes(1);
    const [event, resolve] = trackServerEvent.mock.calls[0] as [string, Resolve];
    expect(event).toBe("message_blocked");
    // The lookup happens in the deferred work, not before the response.
    expect(from).not.toHaveBeenCalled();
    expect(await resolve()).toEqual({
      distinctId: "user_owner",
      properties: { projectId: "proj_1", reason: "injection" },
    });
    expect(from).toHaveBeenCalledWith("projects");
    expect(select).toHaveBeenCalledWith("id, owner_id");
    expect(eq).toHaveBeenCalledWith("public_key", KEY);
  });

  it("skips an unknown key", async () => {
    lookup.row = null;
    trackMessageBlocked(KEY, "rate_limit");
    const [, resolve] = trackServerEvent.mock.calls[0] as [string, Resolve];
    expect(await resolve()).toBeNull();
  });

  it("lets a lookup error reach trackServerEvent, which logs it", async () => {
    lookup.error = { message: "db down" };
    trackMessageBlocked(KEY, "rate_limit");
    const [, resolve] = trackServerEvent.mock.calls[0] as [string, Resolve];
    await expect(resolve()).rejects.toEqual({ message: "db down" });
  });
});
