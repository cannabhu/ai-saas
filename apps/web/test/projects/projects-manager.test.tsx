import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { Project } from "@askwell/shared";
import { ProjectsManager } from "../../components/projects/projects-manager";
import { PROJECTS_CHANGED_EVENT } from "../../components/projects/api";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const PROJECT: Project = {
  id: "3f1c2b6e-8a4d-4c1e-9b7a-2d5e6f708192",
  name: "Acme docs",
  publicKey: "pk_x",
  messagesUsed: 1,
  periodStart: "2026-12-01",
  createdAt: "2026-12-05",
};

const fetchMock = vi.fn();
const changed = vi.fn();

beforeEach(() => {
  refresh.mockReset();
  fetchMock.mockReset();
  changed.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  window.addEventListener(PROJECTS_CHANGED_EVENT, changed);
});
afterEach(() => {
  window.removeEventListener(PROJECTS_CHANGED_EVENT, changed);
  cleanup();
});

async function submitName(name: string, buttonName: string) {
  const dialog = screen.getByRole("dialog");
  fireEvent.change(within(dialog).getByLabelText("Project name"), { target: { value: name } });
  await act(async () => {
    fireEvent.click(within(dialog).getByRole("button", { name: buttonName }));
  });
}

describe("ProjectsManager", () => {
  it("creates a project, then reloads the page data and the switcher", async () => {
    fetchMock.mockResolvedValue(Response.json({ project: PROJECT }, { status: 201 }));
    render(<ProjectsManager projects={[]} plan="free" />);
    fireEvent.click(screen.getByRole("button", { name: "Create project" }));
    await submitName("  Acme docs  ", "Create project");

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/projects");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({ name: "Acme docs" });
    expect(refresh).toHaveBeenCalledOnce();
    expect(changed).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows the upgrade message when the server answers plan_limit on Free", async () => {
    fetchMock.mockResolvedValue(
      Response.json(
        { error: { code: "plan_limit", message: "Your Free plan allows 1 project." } },
        { status: 403 },
      ),
    );
    render(<ProjectsManager projects={[PROJECT]} plan="free" />);
    fireEvent.click(screen.getByRole("button", { name: "Create project" }));
    await submitName("Second", "Create project");

    expect(screen.getByRole("alert").textContent).toBe(
      "Free includes 1 project. Upgrade to Pro for up to 5.",
    );
    expect(screen.getByRole("dialog", { name: "Create project" })).toBeTruthy();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("words Pro's limit differently", async () => {
    fetchMock.mockResolvedValue(
      Response.json({ error: { code: "plan_limit", message: "x" } }, { status: 403 }),
    );
    render(<ProjectsManager projects={[PROJECT]} plan="pro" />);
    fireEvent.click(screen.getByRole("button", { name: "Create project" }));
    await submitName("Sixth", "Create project");
    expect(screen.getByRole("alert").textContent).toBe(
      "Pro includes up to 5 projects. Delete one to create another.",
    );
  });

  it("does not decide the limit in the client: Create stays enabled on Free with 1 project", () => {
    render(<ProjectsManager projects={[PROJECT]} plan="free" />);
    const button = screen.getByRole("button", { name: "Create project" }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
  });

  it("renames with PATCH", async () => {
    fetchMock.mockResolvedValue(Response.json({ project: { ...PROJECT, name: "Renamed" } }));
    render(<ProjectsManager projects={[PROJECT]} plan="free" />);
    fireEvent.click(screen.getByRole("button", { name: "Rename Acme docs" }));
    expect((screen.getByLabelText("Project name") as HTMLInputElement).value).toBe("Acme docs");
    await submitName("Renamed", "Save");

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`/api/projects/${PROJECT.id}`);
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body as string)).toEqual({ name: "Renamed" });
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("deletes with DELETE only after the exact name is typed", async () => {
    fetchMock.mockResolvedValue(Response.json({ id: PROJECT.id }));
    render(<ProjectsManager projects={[PROJECT]} plan="free" />);
    fireEvent.click(screen.getByRole("button", { name: "Delete Acme docs" }));
    const confirm = screen.getByRole("button", { name: "Delete project" }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Type "Acme docs" to confirm'), {
      target: { value: "Acme docs" },
    });
    await act(async () => {
      fireEvent.click(confirm);
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`/api/projects/${PROJECT.id}`);
    expect(init.method).toBe("DELETE");
    expect(refresh).toHaveBeenCalledOnce();
    expect(changed).toHaveBeenCalledOnce();
  });

  it("shows a network error instead of failing silently", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    render(<ProjectsManager projects={[]} plan="free" />);
    fireEvent.click(screen.getByRole("button", { name: "Create project" }));
    await submitName("Acme", "Create project");
    expect(screen.getByRole("alert").textContent).toContain("couldn't reach the server");
  });
});
