import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => {} }));
const { default: HomePage } = await import("../../app/page");

afterEach(cleanup);

describe("Start free", () => {
  it("every Start free link goes to /sign-up", async () => {
    render(await HomePage());
    const links = screen.getAllByRole("link", { name: "Start free" });
    expect(links.length).toBeGreaterThanOrEqual(1);
    for (const link of links) expect(link.getAttribute("href")).toBe("/sign-up");
  });
});
