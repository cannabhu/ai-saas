import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { APP_NAME } from "@askwell/shared";
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => {} }));
const { default: HomePage, metadata } = await import("../app/page");

afterEach(cleanup);

describe("home page", () => {
  it("renders all six sections", async () => {
    render(await HomePage());
    expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
    for (const name of [
      "Live on your site in minutes",
      "What your visitors see",
      "Start free. Upgrade when you grow.",
      "One line of code",
    ]) {
      expect(screen.getByRole("heading", { level: 2, name })).toBeTruthy();
    }
    expect(screen.getByTestId("widget-mock")).toBeTruthy();
    expect(screen.getByRole("contentinfo")).toBeTruthy();
  });

  it("uses the dark theme", async () => {
    const { container } = render(await HomePage());
    expect((container.firstElementChild as HTMLElement).classList.contains("dark")).toBe(true);
  });

  it("reads the app name from packages/shared", async () => {
    render(await HomePage());
    expect(String(metadata.title)).toContain(APP_NAME);
    expect(screen.getAllByText(APP_NAME).length).toBeGreaterThan(0);
  });
});

describe("home page widget", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    document.body.innerHTML = "";
  });

  it("without LANDING_WIDGET_KEY: the mock only, no widget script", async () => {
    vi.stubEnv("LANDING_WIDGET_KEY", "");
    render(await HomePage());
    expect(screen.getByTestId("widget-mock")).toBeTruthy();
    expect(screen.queryByTestId("try-the-widget")).toBeNull();
    expect(document.querySelector('script[src="/widget.js"]')).toBeNull();
  });

  it("with LANDING_WIDGET_KEY: loads the real widget and points visitors to it", async () => {
    vi.stubEnv("LANDING_WIDGET_KEY", "pk_abc123");
    render(await HomePage());
    expect(screen.getByTestId("try-the-widget")).toBeTruthy();
    const script = document.querySelector('script[src="/widget.js"]') as HTMLScriptElement;
    expect(script.dataset.key).toBe("pk_abc123");
  });

  it("lifts back-to-top above the widget only when the widget runs", async () => {
    vi.stubEnv("LANDING_WIDGET_KEY", "pk_abc123");
    const { unmount } = render(await HomePage());
    expect(screen.getByRole("button", { name: /top/i, hidden: true }).className).toContain(
      "bottom-24!",
    );
    unmount();
    vi.stubEnv("LANDING_WIDGET_KEY", "");
    render(await HomePage());
    expect(screen.getByRole("button", { name: /top/i, hidden: true }).className).not.toContain(
      "bottom-24!",
    );
  });
});
