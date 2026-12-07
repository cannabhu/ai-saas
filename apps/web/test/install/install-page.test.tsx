import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

const getOwnedProject = vi.hoisted(() => vi.fn());
const env = vi.hoisted(() => ({ preview: false }));
const notFound = vi.hoisted(() =>
  vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
);

vi.mock("server-only", () => ({}));
const capture = vi.hoisted(() => vi.fn());
const loadPostHog = vi.hoisted(() => vi.fn(async () => ({ capture })));
vi.mock("../../lib/posthog/browser", () => ({ loadPostHog }));
vi.mock("next/navigation", () => ({
  notFound,
  useParams: () => ({ id: "3f1c2b6e-8a4d-4c1e-9b7a-2d5e6f708192" }),
  unstable_rethrow: (error: unknown) => {
    if (error instanceof Error && error.message === "NEXT_NOT_FOUND") throw error;
  },
}));
vi.mock("../../lib/projects/get-owned-project", () => ({ getOwnedProject }));
vi.mock("../../lib/app-url", () => ({
  getAppUrl: async () => "https://app.example.com",
  isPreviewDeployment: () => env.preview,
}));

const { default: InstallPage } = await import("../../app/dashboard/projects/[id]/install/page");

const ID = "3f1c2b6e-8a4d-4c1e-9b7a-2d5e6f708192";
const KEY = `pk_${"a1".repeat(32)}`;
const SNIPPET = `<script src="https://app.example.com/widget.js" data-key="${KEY}" defer></script>`;

const writeText = vi.fn();

beforeEach(() => {
  env.preview = false;
  getOwnedProject.mockReset();
  getOwnedProject.mockResolvedValue({ id: ID, name: "Acme", publicKey: KEY });
  writeText.mockReset();
  writeText.mockResolvedValue(undefined);
  capture.mockReset();
  loadPostHog.mockClear();
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
});
afterEach(cleanup);

const renderPage = async (id = ID) =>
  render(await InstallPage({ params: Promise.resolve({ id }) }));

describe("Install page", () => {
  it("shows the snippet with the project's key and the app URL, as text", async () => {
    const { container } = await renderPage();
    expect(screen.getByTestId("install-snippet").textContent).toBe(SNIPPET);
    expect(container.querySelector("script")).toBeNull();
    expect(getOwnedProject).toHaveBeenCalledWith(ID);
  });

  it("shows three steps", async () => {
    await renderPage();
    const steps = screen.getByRole("list", { name: "Install steps" });
    expect(steps.querySelectorAll("li")).toHaveLength(3);
    expect(steps.textContent).toContain("</body>");
  });

  it("the Copy button is the prominent (primary) one and shows a check once copied", async () => {
    await renderPage();
    const button = screen.getByRole("button", { name: "Copy" });
    expect(button.className).toContain("bg-primary");
    expect(button.dataset.state).toBe("idle");
    await act(async () => {
      fireEvent.click(button);
    });
    const copied = screen.getByRole("button", { name: "Copied" });
    expect(copied.dataset.state).toBe("copied");
    expect(copied.textContent).toBe("Copied");
    expect(screen.getByRole("status").textContent).toBe("Copied to clipboard");
  });

  it("copies the exact snippet and says Copied", async () => {
    await renderPage();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    });
    expect(writeText).toHaveBeenCalledWith(SNIPPET);
    expect(screen.getByRole("button", { name: "Copied" })).toBeTruthy();
  });

  it("sends snippet_copied once after a copy, with the project id only", async () => {
    await renderPage();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    });
    expect(capture).toHaveBeenCalledTimes(1);
    expect(capture).toHaveBeenCalledWith("snippet_copied", { projectId: ID });
    expect(JSON.stringify(capture.mock.calls)).not.toContain(KEY);
  });

  it("sends no snippet_copied when the copy fails", async () => {
    writeText.mockRejectedValue(new Error("denied"));
    await renderPage();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    });
    expect(capture).not.toHaveBeenCalled();
  });

  it("still copies when PostHog isn't available", async () => {
    loadPostHog.mockResolvedValueOnce(null as never);
    await renderPage();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    });
    expect(screen.getByRole("button", { name: "Copied" })).toBeTruthy();
  });

  it("explains when copying fails", async () => {
    writeText.mockRejectedValue(new Error("denied"));
    await renderPage();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    });
    expect(screen.getByRole("alert").textContent).toContain("Couldn't copy");
  });

  it("notes the bypass header on previews only, with no secret", async () => {
    vi.stubEnv("VERCEL_AUTOMATION_BYPASS_SECRET", "bypass-secret-value");
    await renderPage();
    expect(screen.queryByText(/password-protected/)).toBeNull();
    cleanup();
    env.preview = true;
    const { container } = await renderPage();
    const note = screen.getByText(/password-protected/);
    expect(note.textContent).toContain("adds the x-vercel-protection-bypass header");
    expect(note.textContent).toContain("Production isn't affected");
    expect(note.textContent).not.toMatch(/cookie/i);
    expect(container.textContent).not.toContain("bypass-secret-value");
    vi.unstubAllEnvs();
  });

  it("is a 404 for a project the owner can't see, or a malformed id", async () => {
    getOwnedProject.mockResolvedValue(null);
    await expect(renderPage()).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(renderPage("nope")).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("shows an error state without details when loading fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    getOwnedProject.mockRejectedValue(new Error("secret detail"));
    await renderPage();
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("couldn't load the install code");
    expect(alert.textContent).not.toContain("secret detail");
  });
});
