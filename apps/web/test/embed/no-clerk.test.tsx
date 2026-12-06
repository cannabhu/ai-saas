import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// If the root layout rendered Clerk, every page (and the /embed iframe) would load it.
const clerkProvider = vi.hoisted(() => vi.fn());
const useAuth = vi.hoisted(() => vi.fn(() => ({ isLoaded: false, userId: null })));
vi.mock("@clerk/nextjs", () => ({
  ClerkProvider: ({ children }: { children: unknown }) => {
    clerkProvider();
    return children;
  },
  useAuth,
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/embed" }));

const { default: RootLayout } = await import("../../app/layout");

describe("root layout (wraps /embed)", () => {
  it("renders no ClerkProvider and no Clerk hook", () => {
    const html = renderToStaticMarkup(RootLayout({ children: <p>widget</p> }));
    expect(html).toContain("<p>widget</p>");
    expect(clerkProvider).not.toHaveBeenCalled();
    expect(useAuth).not.toHaveBeenCalled();
  });
});
