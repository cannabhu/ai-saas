import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

const row = vi.hoisted(() => ({
  value: null as unknown,
  error: null as null | { message: string },
  table: "",
  eq: [] as unknown[],
}));
const ensureAccount = vi.hoisted(() => vi.fn());
const notFound = vi.hoisted(() =>
  vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
);

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  notFound,
  unstable_rethrow: (error: unknown) => {
    if (error instanceof Error && error.message === "NEXT_NOT_FOUND") throw error;
  },
}));
vi.mock("../../lib/accounts/ensure-account", () => ({ ensureAccount }));
vi.mock("../../lib/supabase", () => ({
  createOwnerClient: vi.fn(async () => ({
    from: (table: string) => {
      row.table = table;
      return {
        select: () => ({
          eq: (...args: unknown[]) => {
            row.eq = args;
            return { maybeSingle: async () => ({ data: row.value, error: row.error }) };
          },
        }),
      };
    },
  })),
}));

const { default: CustomizePage } = await import("../../app/dashboard/projects/[id]/customize/page");
const { default: CustomizeLoading } =
  await import("../../app/dashboard/projects/[id]/customize/loading");

const ID = "3f1c2b6e-8a4d-4c1e-9b7a-2d5e6f708192";
const CUSTOM_ROW = {
  button_color: "#2e86ab",
  position: "top-left",
  label: "Ask us",
  animation: "slide",
  header_text: "Hi there",
  show_badge: false,
};

const asPlan = (plan: "free" | "pro") =>
  ensureAccount.mockResolvedValue({ clerkUserId: "user_a", plan, createdAt: "x" });

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  row.value = CUSTOM_ROW;
  row.error = null;
  asPlan("pro");
});
afterEach(cleanup);

const renderPage = async (id = ID) =>
  render(await CustomizePage({ params: Promise.resolve({ id }) }));

describe("Customize page", () => {
  it("reads the stored config through the owner client and shows it on Pro", async () => {
    await renderPage();
    expect(row.table).toBe("widget_configs");
    expect(row.eq).toEqual(["project_id", ID]);
    expect((screen.getByLabelText("Button label") as HTMLInputElement).value).toBe("Ask us");
    expect((screen.getByLabelText("Button label") as HTMLInputElement).disabled).toBe(false);
    expect(screen.queryByRole("link", { name: "Upgrade to Pro" })).toBeNull();
  });

  it("on Free shows the look the widget really shows (defaults), locked", async () => {
    asPlan("free");
    await renderPage();
    const label = screen.getByLabelText("Button label") as HTMLInputElement;
    expect(label.value).toBe("Chat with us");
    expect(label.closest("fieldset")?.disabled).toBe(true);
    expect(screen.getByRole("link", { name: "Upgrade to Pro" })).toBeTruthy();
  });

  it("falls back to the defaults when the project has no config row", async () => {
    row.value = null;
    await renderPage();
    expect((screen.getByLabelText("Header text") as HTMLInputElement).value).toBe(
      "How can we help?",
    );
  });

  it("shows an error state when the load fails, with no detail", async () => {
    row.error = { message: "relation secret_table does not exist" };
    await renderPage();
    expect(screen.getByRole("alert").textContent).toContain(
      "We couldn't load your widget settings",
    );
    expect(document.body.textContent).not.toContain("secret_table");
  });

  it("404s a malformed project id", async () => {
    await expect(renderPage("nope")).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("has a loading state", () => {
    render(<CustomizeLoading />);
    expect(screen.getByRole("status").textContent).toContain("Loading widget settings");
  });
});
