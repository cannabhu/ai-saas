import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";

const getOwnedProject = vi.hoisted(() => vi.fn());
const notFound = vi.hoisted(() =>
  vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
);

vi.mock("server-only", () => ({}));
const pathname = vi.hoisted(() => ({ value: "" }));
vi.mock("next/navigation", () => ({ notFound, usePathname: () => pathname.value }));
vi.mock("../../lib/projects/get-owned-project", () => ({ getOwnedProject }));

const { default: ProjectLayout } = await import("../../app/dashboard/projects/[id]/layout");

const A = "3f1c2b6e-8a4d-4c1e-9b7a-2d5e6f708192";
const layout = (id: string) =>
  ProjectLayout({ children: <p>section</p>, params: Promise.resolve({ id }) });

beforeEach(() => {
  getOwnedProject.mockReset();
  notFound.mockClear();
});
afterEach(cleanup);

describe("project layout", () => {
  it("shows the owner's project and its page", async () => {
    getOwnedProject.mockResolvedValue({ id: A, name: "Acme docs" });
    render(await layout(A));
    expect(screen.getByRole("heading", { name: "Acme docs" })).toBeTruthy();
    expect(screen.getByText("section")).toBeTruthy();
    expect(getOwnedProject).toHaveBeenCalledWith(A);
  });

  it("shows the hub's tabs under the header, with the current tab marked", async () => {
    getOwnedProject.mockResolvedValue({ id: A, name: "Acme docs" });
    pathname.value = `/dashboard/projects/${A}/knowledge`;
    render(await layout(A));
    const tabs = screen.getByRole("navigation", { name: "Project sections" });
    expect(
      within(tabs)
        .getAllByRole("link")
        .map((l) => l.textContent),
    ).toEqual(["Overview", "Knowledge", "Conversations", "Customize", "Install", "Usage"]);
    const current = within(tabs).getByRole("link", { name: "Knowledge" });
    expect(current.getAttribute("href")).toBe(`/dashboard/projects/${A}/knowledge`);
    expect(current.getAttribute("aria-current")).toBe("page");
    expect(
      within(tabs).getByRole("link", { name: "Overview" }).getAttribute("aria-current"),
    ).toBeNull();
  });

  it("is a 404 for another owner's project (RLS hides it)", async () => {
    getOwnedProject.mockResolvedValue(null);
    await expect(layout(A)).rejects.toThrow("NEXT_NOT_FOUND");
    expect(notFound).toHaveBeenCalled();
  });

  it("is a 404 for a malformed id, without a database call", async () => {
    await expect(layout("not-a-uuid")).rejects.toThrow("NEXT_NOT_FOUND");
    expect(getOwnedProject).not.toHaveBeenCalled();
  });
});
