import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import ProjectsPage from "../../app/dashboard/page";
import DashboardLoading from "../../app/dashboard/loading";
import DashboardError from "../../app/dashboard/error";

afterEach(cleanup);

describe("dashboard projects page", () => {
  it("shows the empty state with a disabled Create project button", () => {
    render(<ProjectsPage />);
    expect(screen.getByRole("heading", { name: "No projects yet" })).toBeTruthy();
    const button = screen.getByRole("button", { name: "Create project" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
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
