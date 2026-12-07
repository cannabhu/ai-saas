import { describe, expect, it } from "vitest";
import { NAV_ITEMS, isActive, type NavItem } from "../../components/dashboard/nav-items";
import { parseProjectPath, switchProjectHref } from "../../components/dashboard/project-path";

const A = "3f1c2b6e-8a4d-4c1e-9b7a-2d5e6f708192";
const B = "b7d1f0aa-2c3e-4f50-8a61-7b8c9d0e1f23";
const item = (label: string) => NAV_ITEMS.find((i) => i.label === label) as NavItem;

describe("parseProjectPath", () => {
  it.each([
    ["/dashboard", null, null],
    [null, null, null],
    ["/dashboard/billing", null, null],
    ["/dashboard/projects", null, null],
    [`/dashboard/projects/${A}`, A, null],
    [`/dashboard/projects/${A}/install`, A, "install"],
    [`/dashboard/projects/${A}/conversations/123`, A, "conversations"],
  ])("%s → project %s, section %s", (pathname, projectId, section) => {
    expect(parseProjectPath(pathname)).toEqual({ projectId, section });
  });
});

describe("switchProjectHref", () => {
  it("keeps the current section for the new project", () => {
    expect(switchProjectHref(`/dashboard/projects/${A}/install`, B)).toBe(
      `/dashboard/projects/${B}/install`,
    );
  });

  it("drops deeper ids that belong to the old project", () => {
    expect(switchProjectHref(`/dashboard/projects/${A}/conversations/c1`, B)).toBe(
      `/dashboard/projects/${B}/conversations`,
    );
  });

  it("goes to the project's page from its page or from outside a project", () => {
    expect(switchProjectHref(`/dashboard/projects/${A}`, B)).toBe(`/dashboard/projects/${B}`);
    expect(switchProjectHref("/dashboard", B)).toBe(`/dashboard/projects/${B}`);
  });
});

describe("NAV_ITEMS", () => {
  it("lists only the account-level sections: Projects and Billing", () => {
    expect(NAV_ITEMS.map((i) => [i.label, i.href])).toEqual([
      ["Projects", "/dashboard"],
      ["Billing", "/dashboard/billing"],
    ]);
  });
});

describe("isActive", () => {
  it("marks Projects on /dashboard and anywhere inside a project", () => {
    expect(isActive(item("Projects"), "/dashboard")).toBe(true);
    expect(isActive(item("Projects"), `/dashboard/projects/${A}`)).toBe(true);
    expect(isActive(item("Projects"), `/dashboard/projects/${A}/install`)).toBe(true);
    expect(isActive(item("Projects"), `/dashboard/projects/${A}/conversations/c1`)).toBe(true);
    expect(isActive(item("Projects"), null)).toBe(false);
  });

  it("marks Billing on /dashboard/billing only", () => {
    expect(isActive(item("Billing"), "/dashboard/billing")).toBe(true);
    expect(isActive(item("Billing"), "/dashboard")).toBe(false);
    expect(isActive(item("Projects"), "/dashboard/billing")).toBe(false);
  });

  it("marks nothing on the old /dashboard/usage path (it redirects)", () => {
    expect(NAV_ITEMS.some((i) => isActive(i, "/dashboard/usage"))).toBe(false);
  });
});
