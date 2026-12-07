import type { NavIconName } from "./nav-items";
import { parseProjectPath, projectHref } from "./project-path";

/** One tab of a project's hub. `section` null is the project's own page (Overview). */
export type ProjectTab = {
  label: string;
  section: string | null;
  icon: NavIconName;
};

export const PROJECT_TABS: readonly ProjectTab[] = [
  { label: "Overview", section: null, icon: "overview" },
  { label: "Knowledge", section: "knowledge", icon: "knowledge" },
  { label: "Conversations", section: "conversations", icon: "conversations" },
  { label: "Customize", section: "customize", icon: "customize" },
  { label: "Install", section: "install", icon: "install" },
  { label: "Usage", section: "usage", icon: "usage" },
];

export function projectTabHref(projectId: string, tab: ProjectTab): string {
  return projectHref(projectId, tab.section);
}

/**
 * True when `pathname` is this tab of `projectId`. A section's deeper pages (one
 * conversation) keep its tab active; Overview is only the project's own page.
 */
export function isTabActive(tab: ProjectTab, projectId: string, pathname: string | null): boolean {
  const path = parseProjectPath(pathname);
  if (path.projectId !== projectId) return false;
  return path.section === tab.section;
}
