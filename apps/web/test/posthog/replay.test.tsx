import { act, render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const nav = { pathname: "/" };
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname }));

const ph = { id: "posthog" };
const syncReplay = vi.fn();
const loadPostHog = vi.fn(async (pathname: string) => (pathname.startsWith("/embed") ? null : ph));
vi.mock("../../lib/posthog/browser", () => ({ loadPostHog, syncReplay }));

const { PostHogReplay } = await import("../../components/analytics");

beforeEach(() => {
  vi.clearAllMocks();
  nav.pathname = "/";
});

async function flush() {
  await act(async () => {});
}

describe("PostHogReplay", () => {
  it("syncs replay for the page that has rendered, and again after each navigation", async () => {
    const view = render(<PostHogReplay />);
    await flush();
    expect(syncReplay).toHaveBeenLastCalledWith(ph, "/");

    nav.pathname = "/sign-in";
    view.rerender(<PostHogReplay />);
    await flush();
    expect(syncReplay).toHaveBeenLastCalledWith(ph, "/sign-in");
    expect(syncReplay).toHaveBeenCalledTimes(2);
  });

  it("ignores a page that was left before PostHog finished loading", async () => {
    let finish: (value: typeof ph) => void = () => {};
    loadPostHog.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    nav.pathname = "/dashboard";
    const view = render(<PostHogReplay />);
    nav.pathname = "/sign-in";
    view.rerender(<PostHogReplay />);
    await flush();
    finish(ph);
    await flush();
    expect(syncReplay.mock.calls.map(([, path]) => path)).toEqual(["/sign-in"]);
  });

  it("does nothing on /embed", async () => {
    nav.pathname = "/embed";
    render(<PostHogReplay />);
    await flush();
    expect(syncReplay).not.toHaveBeenCalled();
  });
});
