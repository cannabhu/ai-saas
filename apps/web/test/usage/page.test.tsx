import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { PLAN_LIMITS } from "@askwell/shared";
import UsageLoading from "../../app/dashboard/usage/loading";

const rows = vi.hoisted(() => ({
  value: [] as unknown[],
  error: null as null | { message: string },
}));
const ensureAccount = vi.hoisted(() => vi.fn());

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ unstable_rethrow: vi.fn() }));
vi.mock("../../lib/accounts/ensure-account", () => ({ ensureAccount }));
vi.mock("../../lib/supabase", () => ({
  createOwnerClient: vi.fn(async () => ({
    from: (table: string) => {
      if (table !== "projects") throw new Error(`unexpected table ${table}`);
      return {
        select: () => ({ order: async () => ({ data: rows.value, error: rows.error }) }),
      };
    },
  })),
}));

const { default: UsagePage } = await import("../../app/dashboard/usage/page");

const FREE_LIMIT = PLAN_LIMITS.free.messagesPerMonth;
const row = (over: Partial<Record<string, unknown>> = {}) => ({
  id: "3f1c2b6e-8a4d-4c1e-9b7a-2d5e6f708192",
  name: "Acme docs",
  public_key: `pk_${"a".repeat(64)}`,
  messages_used: 12,
  period_start: "2026-12-01T00:00:00+00:00",
  created_at: "2026-12-05T10:00:00+00:00",
  ...over,
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-06T12:00:00Z"));
  rows.value = [];
  rows.error = null;
  ensureAccount.mockResolvedValue({ clerkUserId: "user_a", plan: "free", createdAt: "x" });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

async function renderPage() {
  return render(await UsagePage());
}

describe("usage page", () => {
  it("shows the empty state linking to /dashboard", async () => {
    await renderPage();
    expect(screen.getByRole("heading", { name: "No projects yet" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Go to projects" }).getAttribute("href")).toBe(
      "/dashboard",
    );
  });

  it("shows N / limit from PLAN_LIMITS for the plan, a progress bar and the reset date", async () => {
    rows.value = [row()];
    await renderPage();
    const card = screen.getByRole("article", { name: "Acme docs" });
    expect(card.textContent).toContain(`12 / ${FREE_LIMIT} messages`);
    const bar = within(card).getByRole("progressbar");
    expect(bar.getAttribute("aria-valuenow")).toBe("12");
    expect(bar.getAttribute("aria-valuemax")).toBe(String(FREE_LIMIT));
    expect(within(card).queryByText("Limit reached")).toBeNull();
    expect(screen.getAllByText(/1 January 2027/).length).toBeGreaterThan(0);
  });

  it("uses the Pro limit on Pro", async () => {
    ensureAccount.mockResolvedValue({ clerkUserId: "user_a", plan: "pro", createdAt: "x" });
    rows.value = [row()];
    await renderPage();
    expect(screen.getByRole("article", { name: "Acme docs" }).textContent).toContain(
      `12 / ${PLAN_LIMITS.pro.messagesPerMonth.toLocaleString("en-US")} messages`,
    );
  });

  it("shows Limit reached at the limit", async () => {
    rows.value = [row({ messages_used: FREE_LIMIT })];
    await renderPage();
    const card = screen.getByRole("article", { name: "Acme docs" });
    expect(within(card).getByText("Limit reached")).toBeTruthy();
    expect(card.textContent).toContain("quota message");
  });

  it("shows 0 for a project whose period_start is in a past month", async () => {
    rows.value = [row({ messages_used: FREE_LIMIT, period_start: "2026-11-01T00:00:00+00:00" })];
    await renderPage();
    const card = screen.getByRole("article", { name: "Acme docs" });
    expect(card.textContent).toContain(`0 / ${FREE_LIMIT} messages`);
    expect(within(card).queryByText("Limit reached")).toBeNull();
  });

  it("shows an error state without details when loading fails", async () => {
    rows.error = { message: "secret db detail" };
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
