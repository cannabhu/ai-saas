import { act, render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = { isLoaded: true, userId: null as string | null };
const nav = { pathname: "/dashboard" };
vi.mock("@clerk/nextjs", () => ({ useAuth: () => auth }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname }));

const ph = {
  distinctId: "anon_1",
  identified: false,
  get_distinct_id: vi.fn(() => ph.distinctId),
  get_property: vi.fn((name: string) =>
    name === "$user_state" ? (ph.identified ? "identified" : "anonymous") : undefined,
  ),
  identify: vi.fn((id: string) => {
    ph.distinctId = id;
    ph.identified = true;
  }),
  reset: vi.fn(() => {
    ph.distinctId = "anon_2";
    ph.identified = false;
  }),
};
const loadPostHog = vi.fn(async (pathname: string) => (pathname.startsWith("/embed") ? null : ph));
vi.mock("../../lib/posthog/browser", () => ({ loadPostHog }));

const { PostHogIdentify } = await import("../../components/analytics");

async function mount() {
  const view = render(<PostHogIdentify />);
  await act(async () => {});
  return view;
}

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(auth, { isLoaded: true, userId: null });
  Object.assign(ph, { distinctId: "anon_1", identified: false });
  nav.pathname = "/dashboard";
});

describe("PostHogIdentify", () => {
  it("identifies the signed-in owner by Clerk user id, once", async () => {
    auth.userId = "user_abc";
    const view = await mount();
    expect(ph.identify).toHaveBeenCalledWith("user_abc");
    view.rerender(<PostHogIdentify />);
    await act(async () => {});
    expect(ph.identify).toHaveBeenCalledTimes(1);
  });

  it("resets on sign-out", async () => {
    auth.userId = "user_abc";
    const view = await mount();
    auth.userId = null;
    view.rerender(<PostHogIdentify />);
    await act(async () => {});
    expect(ph.reset).toHaveBeenCalledTimes(1);
  });

  it("resets a leftover identity when the page loads signed out (e.g. signed out in another tab)", async () => {
    Object.assign(ph, { distinctId: "user_old", identified: true });
    await mount();
    expect(ph.reset).toHaveBeenCalledTimes(1);
    expect(ph.identify).not.toHaveBeenCalled();
  });

  it("leaves an anonymous visitor alone", async () => {
    await mount();
    expect(ph.identify).not.toHaveBeenCalled();
    expect(ph.reset).not.toHaveBeenCalled();
  });

  it("waits for Clerk to load", async () => {
    Object.assign(auth, { isLoaded: false, userId: null });
    ph.identified = true;
    await mount();
    expect(loadPostHog).not.toHaveBeenCalled();
    expect(ph.reset).not.toHaveBeenCalled();
  });

  it("does nothing on /embed", async () => {
    nav.pathname = "/embed";
    auth.userId = "user_abc";
    await mount();
    expect(ph.identify).not.toHaveBeenCalled();
  });
});
