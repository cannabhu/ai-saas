import { beforeEach, describe, expect, it, vi } from "vitest";

const headerValues = vi.hoisted(() => ({ value: {} as Record<string, string> }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(headerValues.value),
}));

const { getAppUrl, isPreviewDeployment } = await import("../../lib/app-url");

beforeEach(() => {
  headerValues.value = { host: "app.example.com", "x-forwarded-proto": "https" };
});

describe("getAppUrl", () => {
  it("uses NEXT_PUBLIC_APP_URL first, without a trailing slash", async () => {
    expect(
      await getAppUrl({
        NEXT_PUBLIC_APP_URL: "https://askwell.example/",
        VERCEL_BRANCH_URL: "branch.vercel.app",
        VERCEL_URL: "deploy.vercel.app",
      }),
    ).toBe("https://askwell.example");
  });

  it("then Vercel's branch URL", async () => {
    expect(
      await getAppUrl({ VERCEL_BRANCH_URL: "branch.vercel.app", VERCEL_URL: "deploy.vercel.app" }),
    ).toBe("https://branch.vercel.app");
  });

  it("then Vercel's deployment URL", async () => {
    expect(await getAppUrl({ VERCEL_URL: "deploy.vercel.app" })).toBe("https://deploy.vercel.app");
  });

  it("ignores blank values", async () => {
    expect(await getAppUrl({ NEXT_PUBLIC_APP_URL: " ", VERCEL_BRANCH_URL: "" })).toBe(
      "https://app.example.com",
    );
  });

  it("then the request's origin", async () => {
    headerValues.value = { "x-forwarded-host": "shop.test:8080", "x-forwarded-proto": "http" };
    expect(await getAppUrl({})).toBe("http://shop.test:8080");
  });

  it("assumes http for localhost when no proto header is sent", async () => {
    headerValues.value = { host: "localhost:3000" };
    expect(await getAppUrl({})).toBe("http://localhost:3000");
  });
});

describe("isPreviewDeployment", () => {
  it("is true only when VERCEL_ENV is preview", () => {
    expect(isPreviewDeployment({ VERCEL_ENV: "preview" })).toBe(true);
    expect(isPreviewDeployment({ VERCEL_ENV: "production" })).toBe(false);
    expect(isPreviewDeployment({})).toBe(false);
  });
});
