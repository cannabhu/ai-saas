import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { APP_NAME } from "@askwell/shared";
import HomePage from "../app/page";

afterEach(cleanup);

describe("home page", () => {
  it("shows APP_NAME from packages/shared", () => {
    render(<HomePage />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(APP_NAME);
  });
});
