import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const posthog = {
  init: vi.fn(),
  sessionRecordingStarted: vi.fn(() => false),
  startSessionRecording: vi.fn(),
  stopSessionRecording: vi.fn(),
};
const imported = vi.fn();
vi.mock("posthog-js", () => {
  imported();
  return { default: posthog };
});

const { loadPostHog, resetPostHogLoaderForTests, syncReplay } =
  await import("../../lib/posthog/browser");
type Loaded = NonNullable<Awaited<ReturnType<typeof loadPostHog>>>;
const fetchMock = vi.fn();

function respond(body: unknown, status = 200) {
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
}

beforeEach(() => {
  resetPostHogLoaderForTests();
  vi.clearAllMocks();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("loadPostHog", () => {
  it("makes no request and loads nothing on /embed", async () => {
    expect(await loadPostHog("/embed")).toBeNull();
    expect(await loadPostHog("/embed/x")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(posthog.init).not.toHaveBeenCalled();
  });

  it("inits from /api/posthog-config with masked inputs, exceptions and replay off until syncReplay", async () => {
    respond({ config: { key: "phc_live", host: "https://eu.i.posthog.com" } });
    expect(await loadPostHog("/")).toBe(posthog);
    expect(fetchMock).toHaveBeenCalledWith("/api/posthog-config", { cache: "no-store" });
    expect(posthog.init).toHaveBeenCalledWith(
      "phc_live",
      expect.objectContaining({
        api_host: "https://eu.i.posthog.com",
        capture_exceptions: true,
        disable_session_recording: true,
        session_recording: { maskAllInputs: true },
        person_profiles: "identified_only",
        // PostHog ids go only to our own API, never to other hosts.
        tracing_headers: [window.location.hostname],
      }),
    );
  });

  it("loads once for the whole page", async () => {
    respond({ config: { key: "phc_live", host: "https://eu.i.posthog.com" } });
    await Promise.all([loadPostHog("/"), loadPostHog("/dashboard")]);
    await loadPostHog("/sign-in");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(posthog.init).toHaveBeenCalledTimes(1);
  });

  it("stays off when PostHog isn't set up", async () => {
    respond({ config: null });
    expect(await loadPostHog("/")).toBeNull();
    expect(posthog.init).not.toHaveBeenCalled();
  });

  it.each([
    ["a server error", () => respond({ error: { code: "x", message: "x" } }, 500)],
    ["a network error", () => fetchMock.mockRejectedValueOnce(new TypeError("offline"))],
  ])("resolves to null on %s, never throws", async (_name, arrange) => {
    arrange();
    expect(await loadPostHog("/")).toBeNull();
    expect(posthog.init).not.toHaveBeenCalled();
  });
});

describe("syncReplay", () => {
  const ph = posthog as unknown as Loaded;

  it("starts recording on the landing page and the dashboard", () => {
    syncReplay(ph, "/");
    syncReplay(ph, "/dashboard/projects/1");
    expect(posthog.startSessionRecording).toHaveBeenCalledTimes(2);
  });

  it("doesn't restart a running recording", () => {
    posthog.sessionRecordingStarted.mockReturnValue(true);
    syncReplay(ph, "/dashboard");
    expect(posthog.startSessionRecording).not.toHaveBeenCalled();
    posthog.sessionRecordingStarted.mockReturnValue(false);
  });

  it("stops on a non-replay page even while a start is still loading (not yet reported as started)", () => {
    posthog.sessionRecordingStarted.mockReturnValue(false);
    syncReplay(ph, "/dashboard");
    syncReplay(ph, "/sign-in");
    expect(posthog.startSessionRecording).toHaveBeenCalledTimes(1);
    expect(posthog.stopSessionRecording).toHaveBeenCalledTimes(1);
  });

  it("stops recording elsewhere, e.g. sign-in", () => {
    posthog.sessionRecordingStarted.mockReturnValueOnce(true);
    syncReplay(ph, "/sign-in");
    expect(posthog.stopSessionRecording).toHaveBeenCalled();
    expect(posthog.startSessionRecording).not.toHaveBeenCalled();
  });
});
