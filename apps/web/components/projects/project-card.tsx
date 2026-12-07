"use client";

import Link from "next/link";
import type { Project } from "@askwell/shared";
import { CursorSpotlight, TiltCard } from "../motion";
import { Button } from "../ui/button";
import { Panel } from "../ui/panel";
import { currentMonthUsage } from "../../lib/usage/current-month-usage";

/** Calm work screen (docs/project.md §13): a slight tilt only. */
export const PROJECT_CARD_TILT_DEG = 3;

/** "5 Dec 2026", in UTC (dates are stored in UTC). */
export function formatCreatedDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

type ProjectCardProps = {
  project: Project;
  /** The server's "now" (ISO), so the month's count matches between server and client. */
  now: string;
  onRename: () => void;
  onDelete: () => void;
};

/**
 * One project on the Projects page. The whole card opens the project hub: the
 * "Open project" link stretches over the card, and Rename and Delete sit above it. A slight tilt and a
 * soft spotlight follow the pointer; both are off on touch and with reduced motion.
 */
export function ProjectCard({ project, now, onRename, onDelete }: ProjectCardProps) {
  const used = currentMonthUsage(project, new Date(now));
  const created = formatCreatedDate(project.createdAt);

  return (
    <TiltCard maxAngle={PROJECT_CARD_TILT_DEG}>
      <CursorSpotlight intensity="subtle" className="h-full rounded-panel">
        <Panel
          as="article"
          aria-label={project.name}
          className="relative flex h-full flex-col gap-4 p-4 transition-colors hover:border-border-strong"
        >
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="truncate text-base font-semibold tracking-tight" title={project.name}>
              {project.name}
            </h2>
            <dl className="flex flex-col gap-0.5 text-xs text-muted">
              <div className="flex gap-1">
                <dt className="sr-only">Messages this month</dt>
                <dd>
                  <span className="font-medium tabular-nums text-foreground">
                    {used.toLocaleString("en-US")}
                  </span>{" "}
                  message{used === 1 ? "" : "s"} this month
                </dd>
              </div>
              {created ? (
                <div className="flex gap-1">
                  <dt>Created</dt>
                  <dd>{created}</dd>
                </div>
              ) : null}
            </dl>
          </div>
          <div className="mt-auto flex flex-wrap items-center gap-2">
            <Link
              href={`/dashboard/projects/${project.id}`}
              aria-label={`Open ${project.name}`}
              className="mr-auto rounded-control text-sm font-medium outline-none after:absolute after:inset-0 after:rounded-panel focus-visible:after:outline-2 focus-visible:after:outline-ring"
            >
              Open project <span aria-hidden="true">→</span>
            </Link>
            <Button
              variant="secondary"
              size="sm"
              className="relative z-10"
              aria-label={`Rename ${project.name}`}
              onClick={onRename}
            >
              Rename
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="relative z-10"
              aria-label={`Delete ${project.name}`}
              onClick={onDelete}
            >
              Delete
            </Button>
          </div>
        </Panel>
      </CursorSpotlight>
    </TiltCard>
  );
}
