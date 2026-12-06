import { describe, expect, it } from "vitest";
import { NAV_ITEMS, isActive, navHref, type NavItem } from "../../components/dashboard/nav-items";
import {
  parseProjectPath,
  projectHref,
  switchProjectHref,
} from "../../components/dashboard/project-path";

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

describe("navHref", () => {
  it("uses the current project id for per-project sections", () => {
    expect(navHref(item("Install"), projectHref(A, "knowledge"))).toBe(
      `/dashboard/projects/${A}/install`,
    );
  });

  it("links Conversations to the current project's conversations", () => {
    expect(navHref(item("Conversations"), projectHref(A, "install"))).toBe(
      `/dashboard/projects/${A}/conversations`,
    );
  });

  it("goes to /dashboard for per-project sections with no project selected", () => {
    expect(navHref(item("Install"), "/dashboard")).toBe("/dashboard");
  });

  it("links Customize to the current project's customize page", () => {
    expect(navHref(item("Customize"), projectHref(A, "install"))).toBe(
      `/dashboard/projects/${A}/customize`,
    );
    expect(navHref(item("Customize"), "/dashboard")).toBe("/dashboard");
  });

  it("links Billing to /dashboard/billing everywhere", () => {
    expect(navHref(item("Billing"), projectHref(A, "install"))).toBe("/dashboard/billing");
    expect(navHref(item("Billing"), "/dashboard")).toBe("/dashboard/billing");
  });

  it("has no link for a section not built yet", () => {
    const unbuilt: NavItem = { ...item("Customize"), built: false };
    expect(navHref(unbuilt, projectHref(A))).toBeUndefined();
  });

  it("links Usage to /dashboard/usage everywhere", () => {
    expect(navHref(item("Usage"), projectHref(A, "install"))).toBe("/dashboard/usage");
    expect(navHref(item("Usage"), "/dashboard")).toBe("/dashboard/usage");
  });

  it("keeps Projects at /dashboard everywhere", () => {
    expect(navHref(item("Projects"), projectHref(A, "install"))).toBe("/dashboard");
  });
});

describe("isActive", () => {
  it("marks Install only on the install section", () => {
    expect(isActive(item("Install"), `/dashboard/projects/${A}/install`)).toBe(true);
    expect(isActive(item("Install"), `/dashboard/projects/${A}`)).toBe(false);
    expect(isActive(item("Install"), "/dashboard")).toBe(false);
  });

  it("marks Projects on /dashboard and a project's own page, not its sections", () => {
    expect(isActive(item("Projects"), "/dashboard")).toBe(true);
    expect(isActive(item("Projects"), `/dashboard/projects/${A}`)).toBe(true);
    expect(isActive(item("Projects"), `/dashboard/projects/${A}/install`)).toBe(false);
  });

  it("marks Conversations on its list and on a thread", () => {
    expect(isActive(item("Conversations"), `/dashboard/projects/${A}/conversations`)).toBe(true);
    expect(isActive(item("Conversations"), `/dashboard/projects/${A}/conversations/c1`)).toBe(true);
    expect(isActive(item("Conversations"), `/dashboard/projects/${A}`)).toBe(false);
  });

  it("marks Customize on its section of the current project only", () => {
    expect(isActive(item("Customize"), `/dashboard/projects/${A}/customize`)).toBe(true);
    expect(isActive(item("Customize"), `/dashboard/projects/${A}/install`)).toBe(false);
  });

  it("marks Billing on /dashboard/billing only", () => {
    expect(isActive(item("Billing"), "/dashboard/billing")).toBe(true);
    expect(isActive(item("Billing"), "/dashboard")).toBe(false);
    expect(isActive(item("Projects"), "/dashboard/billing")).toBe(false);
  });

  it("marks Usage on /dashboard/usage only", () => {
    expect(isActive(item("Usage"), "/dashboard/usage")).toBe(true);
    expect(isActive(item("Usage"), "/dashboard")).toBe(false);
    expect(isActive(item("Projects"), "/dashboard/usage")).toBe(false);
  });
});
