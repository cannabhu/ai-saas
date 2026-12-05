import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { PROJECT_ID } from "./helpers";

const ensureAccount = vi.hoisted(() => vi.fn());
const query = vi.hoisted(() => ({
  result: { data: [] as unknown[] | null, error: null as unknown },
  calls: [] as [string, ...unknown[]][],
}));
const notFound = vi.hoisted(() =>
  vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
);

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  notFound,
  unstable_rethrow: () => {},
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("../../lib/accounts/ensure-account", () => ({ ensureAccount }));
vi.mock("../../lib/supabase", () => {
  const builder: Record<string, unknown> = {};
  for (const name of ["from", "select", "eq"]) {
    builder[name] = (...args: unknown[]) => {
      query.calls.push([name, ...args]);
      return builder;
    };
  }
  builder.order = async (...args: unknown[]) => {
    query.calls.push(["order", ...args]);
    return query.result;
  };
  return { createOwnerClient: async () => builder };
});

const { default: KnowledgePage } = await import("../../app/dashboard/projects/[id]/knowledge/page");
const page = (id: string) => KnowledgePage({ params: Promise.resolve({ id }) });

beforeEach(() => {
  ensureAccount.mockReset();
  ensureAccount.mockResolvedValue({ clerkUserId: "user_a", plan: "free", createdAt: "x" });
  query.result = { data: [], error: null };
  query.calls = [];
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Knowledge page", () => {
  it("reads the project's sources with the owner client, newest first", async () => {
    query.result = {
      data: [
        {
          id: "8b0d2e4a-1c3f-4a5b-9d7e-0f1a2b3c4d5e",
          project_id: PROJECT_ID,
          title: "FAQ",
          type: "text",
          status: "ready",
          created_at: "2026-12-05T11:00:00+00:00",
        },
      ],
      error: null,
    };
    render(await page(PROJECT_ID));
    expect(screen.getByText("FAQ")).toBeTruthy();
    expect(screen.getByText("1 of 3 sources used")).toBeTruthy();
    expect(query.calls).toContainEqual(["from", "knowledge_sources"]);
    expect(query.calls).toContainEqual(["eq", "project_id", PROJECT_ID]);
    expect(query.calls).toContainEqual(["order", "created_at", { ascending: false }]);
  });

  it("uses the plan read on the server for the limit", async () => {
    ensureAccount.mockResolvedValue({ clerkUserId: "user_a", plan: "pro", createdAt: "x" });
    render(await page(PROJECT_ID));
    expect(screen.getByText("0 of 25 sources used")).toBeTruthy();
  });

  it("shows an error state when the list can't load", async () => {
    query.result = { data: null, error: new Error("db down") };
    render(await page(PROJECT_ID));
    expect(screen.getByRole("alert").textContent).toContain("We couldn't load your knowledge");
  });

  it("is a 404 for a malformed id", async () => {
    await expect(page("nope")).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
