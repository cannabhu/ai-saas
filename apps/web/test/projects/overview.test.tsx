import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { PLAN_LIMITS } from "@askwell/shared";

type Filters = Record<string, unknown>;
type Read = { table: string; columns: string; options: unknown; filters: Filters };

const db = vi.hoisted(() => ({
  reads: [] as Read[],
  counts: {} as Record<string, number>,
  error: null as null | { message: string },
}));
const ensureAccount = vi.hoisted(() => vi.fn());
const getOwnedProject = vi.hoisted(() => vi.fn());
const createOwnerClient = vi.hoisted(() => vi.fn());
const notFound = vi.hoisted(() =>
  vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
);

/** A fake owner client: records each read; a read resolves to the count for "table" or "table:status". */
function fakeOwner() {
  return {
    from: (table: string) => ({
      select: (columns: string, options: unknown) => {
        const read: Read = { table, columns, options, filters: {} };
        db.reads.push(read);
        const chain = {
          eq: (column: string, value: unknown) => {
            read.filters[column] = value;
            return chain;
          },
          then: (resolve: (r: unknown) => void) => {
            const key = read.filters.status ? `${table}:${String(read.filters.status)}` : table;
            resolve({ count: db.error ? null : (db.counts[key] ?? 0), error: db.error });
          },
        };
        return chain;
      },
    }),
  };
}

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ notFound, unstable_rethrow: vi.fn() }));
vi.mock("../../lib/accounts/ensure-account", () => ({ ensureAccount }));
vi.mock("../../lib/projects/get-owned-project", () => ({ getOwnedProject }));
vi.mock("../../lib/supabase", () => ({ createOwnerClient }));

const { default: ProjectPage } = await import("../../app/dashboard/projects/[id]/page");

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
  db.reads = [];
  db.counts = { knowledge_sources: 4, "knowledge_sources:failed": 1, conversations: 27 };
  db.error = null;
  ensureAccount.mockResolvedValue({ clerkUserId: "user_a", plan: "free", createdAt: "x" });
  getOwnedProject.mockReset().mockResolvedValue(acme());
  createOwnerClient.mockReset().mockImplementation(async () => fakeOwner());
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const renderPage = async (id = A) => render(await ProjectPage({ params: Promise.resolve({ id }) }));
const stat = (label: string) => screen.getByRole("article", { name: label });

describe("project overview", () => {
  it("shows this month's messages against the plan limit", async () => {
    await renderPage();
    const messages = stat("Messages this month");
    expect(messages.textContent).toContain(`12 / ${FREE_LIMIT}`);
    expect(messages.textContent).toContain(`${FREE_LIMIT - 12} left`);
    expect(within(messages).getByRole("link", { name: "View usage" }).getAttribute("href")).toBe(
      `/dashboard/projects/${A}/usage`,
    );
  });

  it("shows the source count with failed ones, and the conversation count", async () => {
    await renderPage();
    expect(stat("Knowledge sources").textContent).toContain("4");
    expect(stat("Knowledge sources").textContent).toContain("1 failed");
    expect(stat("Conversations").textContent).toContain("27");
  });

  it("counts through the owner client (RLS), scoped to this project, without fetching rows", async () => {
    await renderPage();
    expect(createOwnerClient).toHaveBeenCalled();
    expect(db.reads).toHaveLength(3);
    for (const read of db.reads) {
      expect(read.filters.project_id).toBe(A);
      expect(read.options).toEqual({ count: "exact", head: true });
    }
    expect(db.reads.map((r) => [r.table, r.filters.status ?? null])).toEqual([
      ["knowledge_sources", null],
      ["knowledge_sources", "failed"],
      ["conversations", null],
    ]);
  });

  it("shows the plan from the server-side account, and Pro's limit on Pro", async () => {
    ensureAccount.mockResolvedValue({ clerkUserId: "user_a", plan: "pro", createdAt: "x" });
    await renderPage();
    expect(stat("Plan").textContent).toContain("Pro");
    expect(stat("Messages this month").textContent).toContain(
      PLAN_LIMITS.pro.messagesPerMonth.toLocaleString("en-US"),
    );
  });

  it("makes the main CTA subtly magnetic and reveals the stat cards in a short stagger", async () => {
    const { container } = await renderPage();
    const cta = screen.getByRole("link", { name: "Get the snippet" });
    expect(cta.closest("[data-magnetic]")?.getAttribute("data-magnetic")).toBe("subtle");
    const glance = screen.getByRole("list", { name: "At a glance" });
    const delays = [...glance.querySelectorAll<HTMLElement>(":scope > li > [data-visible]")].map(
      (el) => el.style.transitionDelay,
    );
    expect(delays).toEqual(["", "60ms", "120ms", "180ms"]);
    expect(container.querySelectorAll("[data-magnetic]")).toHaveLength(1);
  });

  it("links the snippet shortcut to Install and quick links to every tab", async () => {
    await renderPage();
    expect(screen.getByRole("link", { name: "Get the snippet" }).getAttribute("href")).toBe(
      `/dashboard/projects/${A}/install`,
    );
    const quick = screen.getByRole("region", { name: "Go to" });
    expect(
      within(quick)
        .getAllByRole("link")
        .map((l) => l.getAttribute("href")),
    ).toEqual(
      ["knowledge", "conversations", "customize", "install", "usage"].map(
        (s) => `/dashboard/projects/${A}/${s}`,
      ),
    );
  });

  it("shows Limit reached at the limit and plain empty notes with nothing yet", async () => {
    getOwnedProject.mockResolvedValue(acme({ messagesUsed: FREE_LIMIT }));
    db.counts = {};
    await renderPage();
    expect(stat("Messages this month").textContent).toContain("Limit reached");
    expect(stat("Knowledge sources").textContent).not.toContain("failed");
    expect(stat("Conversations").textContent).toContain("None yet");
  });

  it("is a 404 for a project the owner can't see, and for a malformed id", async () => {
    getOwnedProject.mockResolvedValue(null);
    await expect(renderPage()).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(renderPage("nope")).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("shows an error state without details when a read fails", async () => {
    db.error = { message: "secret db detail" };
    vi.spyOn(console, "error").mockImplementation(() => {});
    await renderPage();
    expect(screen.getByText("We couldn't load this project's overview")).toBeTruthy();
    expect(screen.queryByText(/secret db detail/)).toBeNull();
  });
});
