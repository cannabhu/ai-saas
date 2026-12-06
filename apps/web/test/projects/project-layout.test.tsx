import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

const getOwnedProject = vi.hoisted(() => vi.fn());
const notFound = vi.hoisted(() =>
  vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
);

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ notFound }));
vi.mock("../../lib/projects/get-owned-project", () => ({ getOwnedProject }));

const { default: ProjectLayout } = await import("../../app/dashboard/projects/[id]/layout");
const { default: ProjectPage } = await import("../../app/dashboard/projects/[id]/page");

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

describe("project page", () => {
  it("links built sections to this project and marks the rest Soon", async () => {
    render(await ProjectPage({ params: Promise.resolve({ id: A }) }));
    const sections = screen.getByRole("list", { name: "Project sections" });
    expect(sections.textContent).toContain("Knowledge");
    expect(
      screen.getAllByRole("link", { name: "Open" }).map((link) => link.getAttribute("href")),
    ).toEqual([
      `/dashboard/projects/${A}/knowledge`,
      `/dashboard/projects/${A}/conversations`,
      `/dashboard/projects/${A}/customize`,
      `/dashboard/projects/${A}/install`,
    ]);
    expect(sections.textContent).not.toContain("Soon");
  });
});
