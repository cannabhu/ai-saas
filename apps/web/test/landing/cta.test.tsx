import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import HomePage from "../../app/page";

afterEach(cleanup);

describe("Start free", () => {
  it("every Start free link goes to /sign-up", () => {
    render(<HomePage />);
    const links = screen.getAllByRole("link", { name: "Start free" });
    expect(links.length).toBeGreaterThanOrEqual(1);
    for (const link of links) expect(link.getAttribute("href")).toBe("/sign-up");
  });
});
