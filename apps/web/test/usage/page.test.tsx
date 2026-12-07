import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { PLAN_LIMITS } from "@askwell/shared";
import UsageLoading from "../../app/dashboard/projects/[id]/usage/loading";

const project = vi.hoisted(() => ({ value: null as unknown, error: null as Error | null }));
const ensureAccount = vi.hoisted(() => vi.fn());
const getOwnedProject = vi.hoisted(() =>
  vi.fn(async () => {
    if (project.error) throw project.error;
    return project.value;
  }),
);
const notFound = vi.hoisted(() =>
  vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
);
const redirect = vi.hoisted(() =>
  vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  }),
);

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ unstable_rethrow: vi.fn(), notFound, redirect }));
vi.mock("../../lib/accounts/ensure-account", () => ({ ensureAccount }));
vi.mock("../../lib/projects/get-owned-project", () => ({ getOwnedProject }));

const { default: ProjectUsagePage } = await import("../../app/dashboard/projects/[id]/usage/page");
const { default: OldUsagePage } = await import("../../app/dashboard/usage/page");

const A = "3f1c2b6e-8a4d-4c1e-9b7a-2d5e6f708192";
const FREE_LIMIT = PLAN_LIMITS.free.messagesPerMonth;
const acme = (over: Record<string, unknown> = {}) => ({
  id: A,
  name: "Acme docs",
  publicKey: `pk_${"a".repeat(64)}`,
  messagesUsed: 12,
  periodStart: "2026-12-01T00:00:00+00:00",
  createdAt: "2026-12-05T10:00:00+00:00",
  ...over,
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-06T12:00:00Z"));
  project.value = acme();
  project.error = null;
  getOwnedProject.mockClear();
  ensureAccount.mockResolvedValue({ clerkUserId: "user_a", plan: "free", createdAt: "x" });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

async function renderPage(id = A) {
  return render(await ProjectUsagePage({ params: Promise.resolve({ id }) }));
}

describe("project usage page", () => {
  it("shows this project's N / limit from PLAN_LIMITS, a progress bar and the reset date", async () => {
    await renderPage();
    expect(getOwnedProject).toHaveBeenCalledWith(A);
    expect(screen.getAllByRole("article")).toHaveLength(1);
    const card = screen.getByRole("article", { name: "Acme docs" });
    expect(card.textContent).toContain(`12 / ${FREE_LIMIT} messages`);
    const bar = within(card).getByRole("progressbar");
    expect(bar.getAttribute("aria-valuenow")).toBe("12");
    expect(bar.getAttribute("aria-valuemax")).toBe(String(FREE_LIMIT));
    expect((bar.firstElementChild as HTMLElement).className).toContain("bg-accent"); // the fill
    expect(within(card).queryByText("Limit reached")).toBeNull();
    expect(screen.getAllByText(/1 January 2027/).length).toBeGreaterThan(0);
  });

  it("uses the Pro limit on Pro", async () => {
    ensureAccount.mockResolvedValue({ clerkUserId: "user_a", plan: "pro", createdAt: "x" });
    await renderPage();
    expect(screen.getByRole("article", { name: "Acme docs" }).textContent).toContain(
      `12 / ${PLAN_LIMITS.pro.messagesPerMonth.toLocaleString("en-US")} messages`,
    );
  });

  it("shows Limit reached at the limit", async () => {
    project.value = acme({ messagesUsed: FREE_LIMIT });
    await renderPage();
    const card = screen.getByRole("article", { name: "Acme docs" });
    expect(within(card).getByText("Limit reached")).toBeTruthy();
    expect(card.textContent).toContain("quota message");
  });

  it("warns from 80% of the limit, with an upgrade link on Free", async () => {
    project.value = acme({ messagesUsed: Math.ceil(FREE_LIMIT * 0.8) });
    await renderPage();
    const card = screen.getByRole("article", { name: "Acme docs" });
    expect(card.dataset.level).toBe("warning");
    expect(within(card).getByText("Nearly at your limit")).toBeTruthy();
    expect(within(card).queryByText("Limit reached")).toBeNull();
    expect(within(card).getByRole("link", { name: "Upgrade to Pro" }).getAttribute("href")).toBe(
      "/dashboard/billing",
    );
  });

  it("doesn't warn just under 80%, and never offers the upgrade on Pro", async () => {
    project.value = acme({ messagesUsed: Math.ceil(FREE_LIMIT * 0.8) - 1 });
    await renderPage();
    expect(screen.getByRole("article", { name: "Acme docs" }).dataset.level).toBe("ok");
    cleanup();

    ensureAccount.mockResolvedValue({ clerkUserId: "user_a", plan: "pro", createdAt: "x" });
    project.value = acme({ messagesUsed: PLAN_LIMITS.pro.messagesPerMonth - 1 });
    await renderPage();
    const card = screen.getByRole("article", { name: "Acme docs" });
    expect(card.dataset.level).toBe("warning");
    expect(within(card).queryByRole("link", { name: "Upgrade to Pro" })).toBeNull();
  });

  it("is an h2 under the project's h1", async () => {
    await renderPage();
    expect(screen.getByRole("heading", { level: 2, name: "Usage" })).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  });

  it("shows 0 when period_start is in a past month", async () => {
    project.value = acme({ messagesUsed: FREE_LIMIT, periodStart: "2026-11-01T00:00:00+00:00" });
    await renderPage();
    expect(screen.getByRole("article", { name: "Acme docs" }).textContent).toContain(
      `0 / ${FREE_LIMIT} messages`,
    );
  });

  it("is a 404 for a project the owner can't see, and for a malformed id", async () => {
    project.value = null;
    await expect(renderPage()).rejects.toThrow("NEXT_NOT_FOUND");
    getOwnedProject.mockClear();
    await expect(renderPage("nope")).rejects.toThrow("NEXT_NOT_FOUND");
    expect(getOwnedProject).not.toHaveBeenCalled();
  });

  it("shows an error state without details when loading fails", async () => {
    project.error = new Error("secret db detail");
    vi.spyOn(console, "error").mockImplementation(() => {});
    await renderPage();
    expect(screen.getByText("We couldn't load your usage")).toBeTruthy();
    expect(screen.queryByText(/secret db detail/)).toBeNull();
  });

  it("has a loading state", () => {
    render(<UsageLoading />);
    expect(screen.getByRole("status").textContent).toContain("Loading usage");
  });
});

describe("/dashboard/usage", () => {
  it("redirects to /dashboard so old links keep working", () => {
    expect(() => OldUsagePage()).toThrow("NEXT_REDIRECT /dashboard");
    expect(redirect).toHaveBeenCalledWith("/dashboard");
  });
});
