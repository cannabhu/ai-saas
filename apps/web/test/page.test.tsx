import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { APP_NAME } from "@askwell/shared";
import HomePage, { metadata } from "../app/page";

afterEach(cleanup);

describe("home page", () => {
  it("renders all six sections", () => {
    render(<HomePage />);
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

  it("uses the dark theme", () => {
    const { container } = render(<HomePage />);
    expect((container.firstElementChild as HTMLElement).classList.contains("dark")).toBe(true);
  });

  it("reads the app name from packages/shared", () => {
    render(<HomePage />);
    expect(String(metadata.title)).toContain(APP_NAME);
    expect(screen.getAllByText(APP_NAME).length).toBeGreaterThan(0);
  });
});
