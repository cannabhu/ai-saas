"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Plan, Project } from "@askwell/shared";
import { Button, buttonClasses } from "../ui/button";
import { EmptyState } from "../ui/empty-state";
import { Panel } from "../ui/panel";
import { notifyProjectsChanged, projectsApi } from "./api";
import { DeleteProjectDialog } from "./delete-project-dialog";
import { projectErrorMessage } from "./messages";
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
};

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
export function ProjectsManager({ projects, plan, startCreating = false }: ProjectsManagerProps) {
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

  const createButton = (
    <Button onClick={() => setDialog({ kind: "create" })}>Create project</Button>
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">Projects</h1>
          <p className="text-sm text-muted">Each project is one chat widget for one website.</p>
        </div>
        {projects.length > 0 ? createButton : null}
      </div>

      {projects.length === 0 ? (
        <EmptyState
          title="No projects yet"
          description="Create a project, add what your bot should know, and put it on your website."
          icon={FolderIcon}
          action={createButton}
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="Your projects">
          {projects.map((project) => (
            <li key={project.id}>
              <Panel as="article" className="flex h-full flex-col gap-4 p-4">
                <div className="flex min-w-0 flex-col gap-1">
                  <h2
                    className="truncate text-base font-semibold tracking-tight"
                    title={project.name}
                  >
                    {project.name}
                  </h2>
                  <p className="text-xs text-muted">
                    {project.messagesUsed.toLocaleString("en-US")} message
                    {project.messagesUsed === 1 ? "" : "s"} this month
                  </p>
                </div>
                <div className="mt-auto flex flex-wrap gap-2">
                  <Link
                    href={`/dashboard/projects/${project.id}`}
                    className={buttonClasses("primary", "sm")}
                    aria-label={`Open ${project.name}`}
                  >
                    Open
                  </Link>
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={`Rename ${project.name}`}
                    onClick={() => setDialog({ kind: "rename", project })}
                  >
                    Rename
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Delete ${project.name}`}
                    onClick={() => setDialog({ kind: "delete", project })}
                  >
                    Delete
                  </Button>
                </div>
              </Panel>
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
