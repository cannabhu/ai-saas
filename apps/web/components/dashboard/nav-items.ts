import { parseProjectPath, projectHref } from "./project-path";

/**
 * The dashboard sections (docs/project.md §6). Every section is listed now;
 * the ones not built yet show a "Soon" tag. Mark a section `built` in the task
 * that builds it.
 *
 * Per-project sections live under /dashboard/projects/[id]/<section>; their link
 * uses the current project, or /dashboard when no project is selected.
 */
export type NavItem = {
  label: string;
  icon: NavIconName;
  /** Built sections are links; the rest show "Soon". */
  built: boolean;
} & ({ scope: "account"; href?: string } | { scope: "project"; section: string });

export type NavIconName =
  "projects" | "knowledge" | "conversations" | "customize" | "install" | "usage" | "billing";

export const NAV_ITEMS: readonly NavItem[] = [
  { label: "Projects", scope: "account", href: "/dashboard", icon: "projects", built: true },
  { label: "Knowledge", scope: "project", section: "knowledge", icon: "knowledge", built: true },
  {
    label: "Conversations",
    scope: "project",
    section: "conversations",
    icon: "conversations",
    built: true,
  },
  { label: "Customize", scope: "project", section: "customize", icon: "customize", built: true },
  { label: "Install", scope: "project", section: "install", icon: "install", built: true },
  { label: "Usage", scope: "account", href: "/dashboard/usage", icon: "usage", built: true },
  { label: "Billing", scope: "account", href: "/dashboard/billing", icon: "billing", built: true },
];

/** The item's link for the current page, or undefined if it isn't built. */
export function navHref(item: NavItem, pathname: string | null): string | undefined {
  if (!item.built) return undefined;
  if (item.scope === "account") return item.href;

  const { projectId } = parseProjectPath(pathname);
  return projectId ? projectHref(projectId, item.section) : "/dashboard";
}

/**
 * True when `pathname` is in the item's section. Projects matches /dashboard and
 * a project's own page; a per-project item matches its section of the current project.
 */
export function isActive(item: NavItem, pathname: string | null): boolean {
  if (!item.built || !pathname) return false;
  const { projectId, section } = parseProjectPath(pathname);
  if (item.scope === "project") return projectId !== null && section === item.section;
  if (item.href === "/dashboard") {
    return pathname === "/dashboard" || (projectId !== null && section === null);
  }
  return (
    item.href !== undefined && (pathname === item.href || pathname.startsWith(`${item.href}/`))
  );
}
