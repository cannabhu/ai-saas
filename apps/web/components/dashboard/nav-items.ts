import { parseProjectPath } from "./project-path";

/**
 * The sidebar's sections (docs/project.md §6). Account-level only: the per-project
 * sections live in each project's tab bar (see project-tabs.ts).
 */
export type NavItem = {
  label: string;
  href: string;
  icon: NavIconName;
};

export type NavIconName =
  | "projects"
  | "overview"
  | "knowledge"
  | "conversations"
  | "customize"
  | "install"
  | "usage"
  | "billing";

export const NAV_ITEMS: readonly NavItem[] = [
  { label: "Projects", href: "/dashboard", icon: "projects" },
  { label: "Billing", href: "/dashboard/billing", icon: "billing" },
];

/**
 * True when `pathname` is in the item's section. Projects matches /dashboard and
 * everything inside a project; other items match their own path and below.
 */
export function isActive(item: NavItem, pathname: string | null): boolean {
  if (!pathname) return false;
  if (item.href === "/dashboard") {
    return pathname === "/dashboard" || parseProjectPath(pathname).projectId !== null;
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}
