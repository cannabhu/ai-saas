import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { ProjectSwitcher } from "../../components/dashboard/project-switcher";
import { PROJECTS_CHANGED_EVENT } from "../../components/projects/api";

const pathname = vi.hoisted(() => ({ value: "/dashboard" }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname.value }));

const A = "3f1c2b6e-8a4d-4c1e-9b7a-2d5e6f708192";
const B = "b7d1f0aa-2c3e-4f50-8a61-7b8c9d0e1f23";
const project = (id: string, name: string) => ({
  id,
  name,
  publicKey: "pk_x",
  messagesUsed: 0,
  periodStart: "2026-12-01",
  createdAt: "2026-12-05",
});

const fetchMock = vi.fn();

beforeEach(() => {
  pathname.value = "/dashboard";
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () =>
    Response.json({ projects: [project(A, "Acme docs"), project(B, "Beta shop")] }),
  );
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(cleanup);

async function renderSwitcher() {
  render(<ProjectSwitcher />);
  await act(async () => {});
}

const toggle = () => screen.getByRole("button", { expanded: false });

describe("ProjectSwitcher", () => {
  it("shows Select a project outside a project route", async () => {
    await renderSwitcher();
    expect(toggle().textContent).toContain("Select a project");
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/projects",
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("shows the current project's name on a project route", async () => {
    pathname.value = `/dashboard/projects/${B}/install`;
    await renderSwitcher();
    expect(toggle().textContent).toContain("Beta shop");
  });

  it("lists the owner's projects, keeping the current section when switching", async () => {
    pathname.value = `/dashboard/projects/${A}/install`;
    await renderSwitcher();
    fireEvent.click(toggle());
    const list = screen.getByRole("list", { name: "Your projects" });
    const links = within(list).getAllByRole("link");
    expect(links.map((l) => [l.textContent, l.getAttribute("href")])).toEqual([
      ["Acme docs", `/dashboard/projects/${A}/install`],
      ["Beta shop", `/dashboard/projects/${B}/install`],
    ]);
    expect(links[0]?.getAttribute("aria-current")).toBe("page");
  });

  it("goes to the project's page when switching from outside a project", async () => {
    await renderSwitcher();
    fireEvent.click(toggle());
    expect(screen.getByRole("link", { name: "Beta shop" }).getAttribute("href")).toBe(
      `/dashboard/projects/${B}`,
    );
  });

  it("offers New project and All projects", async () => {
    await renderSwitcher();
    fireEvent.click(toggle());
    expect(screen.getByRole("link", { name: /New project/ }).getAttribute("href")).toBe(
      "/dashboard?new=1",
    );
    expect(screen.getByRole("link", { name: "All projects" }).getAttribute("href")).toBe(
      "/dashboard",
    );
  });

  it("closes on Escape", async () => {
    await renderSwitcher();
    fireEvent.click(toggle());
    expect(screen.getByRole("button", { expanded: true })).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getByRole("button", { expanded: false })).toBeTruthy();
  });

  it("reloads the list when projects change", async () => {
    await renderSwitcher();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fetchMock.mockImplementation(async () => Response.json({ projects: [project(A, "Renamed")] }));
    await act(async () => {
      window.dispatchEvent(new Event(PROJECTS_CHANGED_EVENT));
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    fireEvent.click(toggle());
    expect(screen.getByRole("link", { name: "Renamed" })).toBeTruthy();
  });

  it("shows an error with Retry when the list can't load", async () => {
    fetchMock.mockImplementation(async () =>
      Response.json({ error: { code: "internal", message: "x" } }, { status: 500 }),
    );
    await renderSwitcher();
    fireEvent.click(toggle());
    expect(screen.getByRole("alert").textContent).toContain("Couldn't load projects");
    fetchMock.mockImplementation(async () =>
      Response.json({ projects: [project(A, "Acme docs")] }),
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    });
    expect(screen.getByRole("link", { name: "Acme docs" })).toBeTruthy();
  });
});
