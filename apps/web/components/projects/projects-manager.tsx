"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Plan, Project } from "@askwell/shared";
import { CursorSpotlight, MagneticButton, Reveal } from "../motion";
import { Button } from "../ui/button";
import { Panel } from "../ui/panel";
import { notifyProjectsChanged, projectsApi } from "./api";
import { DeleteProjectDialog } from "./delete-project-dialog";
import { projectErrorMessage } from "./messages";
import { ProjectCard } from "./project-card";
import { ProjectFormDialog } from "./project-form-dialog";

type DialogState =
  | { kind: "none" }
  | { kind: "create" }
  | { kind: "rename"; project: Project }
  | { kind: "delete"; project: Project };

type ProjectsManagerProps = {
  projects: Project[];
  plan: Plan;
  /** Open the create dialog on load (the switcher's "New project" link). */
  startCreating?: boolean;
  /** The server's "now" (ISO): each card's month count uses it. */
  now?: string;
};

/** Delay between cards as the grid reveals, capped so a long list doesn't lag. */
export const REVEAL_STAGGER_MS = 60;
const REVEAL_MAX_DELAY_MS = 300;
export const revealDelay = (index: number) =>
  Math.min(index * REVEAL_STAGGER_MS, REVEAL_MAX_DELAY_MS);

const STEPS = [
  "Name it after the website it's for.",
  "Add what your bot should know.",
  "Paste one line of code on your site.",
];

const FolderIcon = (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinejoin="round"
    className="size-5"
  >
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
  </svg>
);

/**
 * The Projects page: list, create, rename, delete. The server decides every limit;
 * after a change the page reloads its data (router.refresh) and the switcher is told.
 */
export function ProjectsManager({
  projects,
  plan,
  startCreating = false,
  now = new Date().toISOString(),
}: ProjectsManagerProps) {
  const router = useRouter();
  const [dialog, setDialog] = useState<DialogState>(
    startCreating ? { kind: "create" } : { kind: "none" },
  );
  const close = () => setDialog({ kind: "none" });

  function done() {
    close();
    notifyProjectsChanged();
    router.refresh();
  }

  async function create(name: string) {
    const result = await projectsApi.create(name);
    if (!result.ok) return projectErrorMessage(result, plan);
    done();
    return null;
  }

  async function rename(project: Project, name: string) {
    const result = await projectsApi.rename(project.id, name);
    if (!result.ok) return projectErrorMessage(result, plan);
    done();
    return null;
  }

  async function remove(project: Project) {
    const result = await projectsApi.remove(project.id);
    if (!result.ok) return projectErrorMessage(result, plan);
    done();
    return null;
  }

  const openCreate = () => setDialog({ kind: "create" });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">Projects</h1>
          <p className="text-sm text-muted">Each project is one chat widget for one website.</p>
        </div>
        {projects.length > 0 ? (
          <MagneticButton strength="subtle">
            <Button onClick={openCreate}>New project</Button>
          </MagneticButton>
        ) : null}
      </div>

      {projects.length === 0 ? (
        <Reveal>
          <CursorSpotlight intensity="subtle" className="rounded-panel">
            <Panel
              as="section"
              aria-label="Create your first project"
              className="flex flex-col items-center gap-3 px-6 py-12 text-center"
            >
              <div className="mb-1 flex size-12 items-center justify-center rounded-pill border border-border bg-surface text-muted">
                {FolderIcon}
              </div>
              <h2 className="text-xl font-semibold tracking-tight">Create your first project</h2>
              <p className="max-w-sm text-sm text-muted">
                A project is one chat widget for one website. It takes about a minute.
              </p>
              <ol className="mt-2 flex flex-col gap-2 text-left text-sm" aria-label="How it works">
                {STEPS.map((step, index) => (
                  <li key={step} className="flex items-start gap-3">
                    <span
                      aria-hidden="true"
                      className="flex size-6 shrink-0 items-center justify-center rounded-pill border border-border-strong text-xs font-semibold tabular-nums"
                    >
                      {index + 1}
                    </span>
                    <span className="pt-0.5">{step}</span>
                  </li>
                ))}
              </ol>
              <div className="mt-3">
                <MagneticButton strength="subtle">
                  <Button onClick={openCreate}>Create project</Button>
                </MagneticButton>
              </div>
            </Panel>
          </CursorSpotlight>
        </Reveal>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="Your projects">
          {projects.map((project, index) => (
            <li key={project.id}>
              <Reveal delay={revealDelay(index)} className="h-full">
                <ProjectCard
                  project={project}
                  now={now}
                  onRename={() => setDialog({ kind: "rename", project })}
                  onDelete={() => setDialog({ kind: "delete", project })}
                />
              </Reveal>
            </li>
          ))}
        </ul>
      )}

      {dialog.kind === "create" ? (
        <ProjectFormDialog
          title="Create project"
          description="One project is one chat widget for one website. You can rename it later."
          submitLabel="Create project"
          onSubmit={create}
          onClose={close}
        />
      ) : null}
      {dialog.kind === "rename" ? (
        <ProjectFormDialog
          title="Rename project"
          submitLabel="Save"
          initialName={dialog.project.name}
          onSubmit={(name) => rename(dialog.project, name)}
          onClose={close}
        />
      ) : null}
      {dialog.kind === "delete" ? (
        <DeleteProjectDialog
          projectName={dialog.project.name}
          onConfirm={() => remove(dialog.project)}
          onClose={close}
        />
      ) : null}
    </div>
  );
}
