"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import type { Project } from "@askwell/shared";
import { PROJECTS_CHANGED_EVENT, projectsApi } from "../projects/api";
import { Panel } from "../ui/panel";
import { cn } from "../ui/cn";
import { parseProjectPath, switchProjectHref } from "./project-path";

type ListState =
  { status: "loading" } | { status: "error" } | { status: "ready"; projects: Project[] };

/** Link that opens the create dialog on the Projects page. */
export const NEW_PROJECT_HREF = "/dashboard?new=1";

/**
 * Top-bar project switcher. Shows the current project (from the URL); the menu
 * lists the owner's projects and keeps the current section when switching.
 * The list comes from GET /api/projects (RLS-scoped) and reloads after changes.
 */
export function ProjectSwitcher() {
  const pathname = usePathname();
  const { projectId } = parseProjectPath(pathname);
  const [state, setState] = useState<ListState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  // The path the menu was opened on: navigating anywhere closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn !== null && openOn === pathname;
  const setOpen = (value: boolean) => setOpenOn(value ? pathname : null);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);

  // Load on mount, on Retry, and whenever a project is created, renamed or deleted.
  useEffect(() => {
    let active = true;
    const load = () => {
      void projectsApi.list().then((result) => {
        if (!active) return;
        setState(
          result.ok ? { status: "ready", projects: result.data.projects } : { status: "error" },
        );
      });
    };
    load();
    window.addEventListener(PROJECTS_CHANGED_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(PROJECTS_CHANGED_EVENT, load);
    };
  }, [attempt]);

  // Close on Escape or a click outside.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenOn(null);
    };
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpenOn(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  const projects = state.status === "ready" ? state.projects : [];
  const current = projectId ? projects.find((p) => p.id === projectId) : undefined;
  const label = !projectId
    ? "Select a project"
    : (current?.name ?? (state.status === "loading" ? "Loading…" : "Project"));

  return (
    <div ref={rootRef} className="relative min-w-0">
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen(!open)}
        className={cn(
          "flex h-9 max-w-[14rem] min-w-0 items-center gap-2 rounded-control border border-border bg-glass px-3 text-sm font-medium",
          "transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-ring",
          !projectId && "text-muted",
        )}
      >
        <span className="sr-only">Current project: </span>
        <span className="truncate">{label}</span>
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          className="size-4 shrink-0 text-muted"
        >
          <path d="M7 10l5 5 5-5" />
        </svg>
      </button>

      {open ? (
        <Panel
          id={menuId}
          variant="strong"
          className="absolute left-0 top-11 z-50 flex w-[min(18rem,calc(100vw-2rem))] flex-col gap-1 p-2 shadow-elevated"
        >
          <p className="px-2 pt-1 pb-1 text-xs font-medium text-muted">Projects</p>
          {state.status === "loading" ? (
            <p role="status" className="px-2 py-2 text-sm text-muted">
              Loading…
            </p>
          ) : null}
          {state.status === "error" ? (
            <div role="alert" className="flex items-center justify-between gap-2 px-2 py-2 text-sm">
              <span className="text-muted">Couldn&apos;t load projects.</span>
              <button
                type="button"
                onClick={() => {
                  setState({ status: "loading" });
                  setAttempt((n) => n + 1);
                }}
                className="rounded-control px-2 py-1 font-medium hover:bg-surface"
              >
                Retry
              </button>
            </div>
          ) : null}
          {state.status === "ready" && projects.length === 0 ? (
            <p className="px-2 py-2 text-sm text-muted">No projects yet.</p>
          ) : null}
          {projects.length > 0 ? (
            <ul
              className="flex max-h-64 flex-col gap-0.5 overflow-y-auto"
              aria-label="Your projects"
            >
              {projects.map((project) => {
                const isCurrent = project.id === projectId;
                return (
                  <li key={project.id}>
                    <Link
                      href={switchProjectHref(pathname, project.id)}
                      aria-current={isCurrent ? "page" : undefined}
                      className={cn(
                        "flex h-9 items-center gap-2 rounded-control px-2 text-sm",
                        "focus-visible:outline-2 focus-visible:outline-ring",
                        isCurrent ? "bg-primary text-primary-foreground" : "hover:bg-surface",
                      )}
                    >
                      <span className="truncate">{project.name}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : null}
          <div className="mt-1 flex flex-col gap-0.5 border-t border-border pt-1">
            <Link
              href={NEW_PROJECT_HREF}
              className="flex h-9 items-center gap-2 rounded-control px-2 text-sm font-medium hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span aria-hidden="true">+</span> New project
            </Link>
            <Link
              href="/dashboard"
              className="flex h-9 items-center rounded-control px-2 text-sm text-muted hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring"
            >
              All projects
            </Link>
          </div>
        </Panel>
      ) : null}
    </div>
  );
}
