/**
 * Per-project dashboard routes: /dashboard/projects/[id]/[section]/…
 * (product owner decision). Pure helpers, shared by the switcher and the nav.
 */
export const PROJECTS_BASE = "/dashboard/projects";

export interface ProjectPath {
  /** The project id in the URL, or null outside a project route. */
  projectId: string | null;
  /** The section after the id (e.g. "install"), or null on the project's own page. */
  section: string | null;
}

export function parseProjectPath(pathname: string | null): ProjectPath {
  if (!pathname) return { projectId: null, section: null };
  const parts = pathname.split("/").filter(Boolean); // ["dashboard", "projects", id, section?, …]
  if (parts[0] !== "dashboard" || parts[1] !== "projects" || !parts[2]) {
    return { projectId: null, section: null };
  }
  return { projectId: decodeURIComponent(parts[2]), section: parts[3] ?? null };
}

/** A project's page, or one of its sections. */
export function projectHref(projectId: string, section?: string | null): string {
  const base = `${PROJECTS_BASE}/${encodeURIComponent(projectId)}`;
  return section ? `${base}/${section}` : base;
}

/**
 * Where choosing `projectId` in the switcher goes: the same section for the new
 * project (only the section, not deeper ids like a conversation, which belong to
 * the old project), or the project's page.
 */
export function switchProjectHref(pathname: string | null, projectId: string): string {
  return projectHref(projectId, parseProjectPath(pathname).section);
}
