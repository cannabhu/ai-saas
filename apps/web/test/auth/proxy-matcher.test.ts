// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";

// The proxy module builds clerkMiddleware at import; only its `config` is under test.
vi.mock("@clerk/nextjs/server", () => ({ clerkMiddleware: () => () => undefined }));
vi.mock("server-only", () => ({}));

const { config } = await import("../../proxy");

const matches = (path: string) =>
  unstable_doesMiddlewareMatch({ config, url: `https://app.example.com${path}` });

describe("proxy matcher", () => {
  it.each(["/embed", "/embed?key=pk_abc&origin=https%3A%2F%2Fshop.example", "/embed/", "/embed/x"])(
    "skips the widget iframe %s (no Clerk handshake)",
    (path) => {
      expect(matches(path)).toBe(false);
    },
  );

  it.each([
    "/",
    "/dashboard",
    "/dashboard/usage",
    "/dashboard/projects/3f1c2b6e-8a4d-4c1e-9b7a-2d5e6f708192/conversations",
    "/sign-in",
    "/sign-up/verify-email-address",
    "/embedded",
    "/api/projects",
    "/api/conversations/11111111-1111-4111-8111-111111111111",
    "/api/widget/chat",
    "/api/widget/config?key=pk_abc",
    "/api/clerk/webhook",
    "/__clerk/v1/client",
  ])("still runs for %s", (path) => {
    expect(matches(path)).toBe(true);
  });

  it("still skips Next internals and static files", () => {
    expect(matches("/_next/static/chunks/app.js")).toBe(false);
    expect(matches("/widget.js")).toBe(false);
    expect(matches("/favicon.ico")).toBe(false);
  });
});
