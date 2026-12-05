/**
 * The dashboard sections (docs/project.md §6). Every section is listed now;
 * the ones not built yet have no `href` and show a "Soon" tag.
 * Give a section its `href` in the task that builds it.
 */
export type NavItem = {
  label: string;
  /** Present only for sections that are built. */
  href?: string;
  icon: NavIconName;
};

export type NavIconName =
  "projects" | "knowledge" | "conversations" | "customize" | "install" | "usage" | "billing";

export const NAV_ITEMS: readonly NavItem[] = [
  { label: "Projects", href: "/dashboard", icon: "projects" },
  { label: "Knowledge", icon: "knowledge" },
  { label: "Conversations", icon: "conversations" },
  { label: "Customize", icon: "customize" },
  { label: "Install", icon: "install" },
  { label: "Usage", icon: "usage" },
  { label: "Billing", icon: "billing" },
];

/** True when `pathname` is the item's page or one under it. `/dashboard` matches only itself and its project pages. */
export function isActive(item: NavItem, pathname: string | null): boolean {
  if (!item.href || !pathname) return false;
  return pathname === item.href || pathname.startsWith(`${item.href}/projects`);
}
