import { describe, expect, it } from "vitest";
import { routeAccess } from "../../lib/auth/routes";

describe("routeAccess", () => {
  it.each([
    "/",
    "/sign-in",
    "/sign-in/factor-one",
    "/sign-up",
    "/sign-up/verify-email-address",
    "/embed",
    "/embed/abc123",
    "/api/widget/config",
    "/api/widget/chat",
    "/api/clerk/webhook",
    "/api/posthog-config",
    "/dashboards",
    "/api/projectsx",
  ])("%s is public", (path) => {
    expect(routeAccess(path)).toBe("public");
  });

  it.each(["/dashboard", "/dashboard/", "/dashboard/projects/123", "/dashboard/billing"])(
    "%s is a protected page",
    (path) => {
      expect(routeAccess(path)).toBe("protected-page");
    },
  );

  it.each([
    "/api/projects",
    "/api/projects/123",
    "/api/projects/123/knowledge",
    "/api/projects/123/knowledge/upload-url",
    "/api/projects/123/config",
    "/api/projects/123/conversations",
    "/api/knowledge/abc",
    "/api/conversations",
    "/api/conversations/abc",
  ])("%s is an owner API route", (path) => {
    expect(routeAccess(path)).toBe("owner-api");
  });
});
