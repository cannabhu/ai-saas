import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import DashboardLoading from "../../app/dashboard/loading";
import DashboardError from "../../app/dashboard/error";

const rows = vi.hoisted(() => ({
  value: [] as unknown[],
  error: null as null | { message: string },
}));
const ensureAccount = vi.hoisted(() => vi.fn());

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  unstable_rethrow: vi.fn(),
}));
vi.mock("../../lib/accounts/ensure-account", () => ({ ensureAccount }));
vi.mock("../../lib/supabase", () => ({
  createOwnerClient: vi.fn(async () => ({
    from: () => ({
      select: () => ({ order: async () => ({ data: rows.value, error: rows.error }) }),
    }),
  })),
}));

const { default: ProjectsPage } = await import("../../app/dashboard/page");

const ROW = {
  id: "3f1c2b6e-8a4d-4c1e-9b7a-2d5e6f708192",
  name: "Acme docs",
  public_key: `pk_${"a".repeat(64)}`,
  messages_used: 12,
  period_start: "2026-12-01T00:00:00+00:00",
  created_at: "2026-12-05T10:00:00+00:00",
};

beforeEach(() => {
  rows.value = [];
  rows.error = null;
  ensureAccount.mockResolvedValue({ clerkUserId: "user_a", plan: "free", createdAt: "x" });
});
afterEach(cleanup);

async function renderPage(search: { new?: string } = {}) {
  return render(await ProjectsPage({ searchParams: Promise.resolve(search) }));
}

describe("dashboard projects page", () => {
  it("shows the empty state with an enabled Create project button", async () => {
    await renderPage();
    expect(screen.getByRole("heading", { name: "Create your first project" })).toBeTruthy();
    expect(screen.getByRole("list", { name: "How it works" }).children).toHaveLength(3);
    const button = screen.getByRole("button", { name: "Create project" }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
  });

  it("lists the owner's projects with open, rename and delete", async () => {
    rows.value = [ROW];
    await renderPage();
    expect(screen.getByRole("heading", { name: "Acme docs" })).toBeTruthy();
    const card = screen.getByRole("article", { name: "Acme docs" });
    expect(card.textContent).toContain("12 messages this month");
    expect(card.textContent).toContain("Created5 Dec 2026");
    expect(screen.getByRole("link", { name: "Open Acme docs" }).getAttribute("href")).toBe(
      `/dashboard/projects/${ROW.id}`,
    );
    expect(screen.getByRole("button", { name: "Rename Acme docs" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Delete Acme docs" })).toBeTruthy();
  });

  it("keeps New project visible on Free with one project (the server decides the limit)", async () => {
    rows.value = [ROW];
    await renderPage();
    const button = screen.getByRole("button", { name: "New project" }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
  });

  it("opens the create dialog from the switcher's New project link (?new=1)", async () => {
    await renderPage({ new: "1" });
    expect(screen.getByRole("dialog", { name: "Create project" })).toBeTruthy();
  });

  it("shows an error state without details when loading fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    rows.error = { message: "secret detail" };
    await renderPage();
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("We couldn't load your projects");
    expect(alert.textContent).not.toContain("secret detail");
  });
});

describe("dashboard loading and error states", () => {
  it("shows a loading status", () => {
    render(<DashboardLoading />);
    expect(screen.getByRole("status").textContent).toContain("Loading");
  });

  it("shows an error and retries", () => {
    const retry = vi.fn();
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<DashboardError error={new Error("secret detail")} retry={retry} />);
    const alert = screen.getByRole("alert");
    expect(alert.textContent).not.toContain("secret detail");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledOnce();
  });
});
