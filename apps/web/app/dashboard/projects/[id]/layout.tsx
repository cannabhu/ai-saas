import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { projectIdParamsSchema } from "@askwell/shared";
import { ProjectTabBar } from "../../../../components/dashboard/project-tab-bar";
import { getOwnedProject } from "../../../../lib/projects/get-owned-project";

type ProjectLayoutProps = {
  children: ReactNode;
  params: Promise<{ id: string }>;
};

/**
 * A project's hub: its header and tabs (Overview, Knowledge, Conversations, Customize,
 * Install, Usage), then the tab's page. It loads the project through the owner client
 * (RLS): another owner's project, or a malformed id, is a 404.
 */
export default async function ProjectLayout({ children, params }: ProjectLayoutProps) {
  const parsed = projectIdParamsSchema.safeParse(await params);
  if (!parsed.success) notFound();

  const project = await getOwnedProject(parsed.data.id);
  if (!project) notFound();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-wide text-muted uppercase">Project</p>
          <h1 className="truncate text-2xl font-semibold tracking-tight" title={project.name}>
            {project.name}
          </h1>
        </div>
        <ProjectTabBar projectId={project.id} />
      </div>
      {children}
    </div>
  );
}
