import { unstable_rethrow } from "next/navigation";
import type { Plan, Project } from "@askwell/shared";
import { ProjectsManager } from "../../components/projects/projects-manager";
import { ErrorState } from "../../components/ui/error-state";
import { ensureAccount } from "../../lib/accounts/ensure-account";
import { PROJECT_COLUMNS, toProject } from "../../lib/projects/project";
import { createOwnerClient } from "../../lib/supabase";

type Loaded = { ok: true; projects: Project[]; plan: Plan } | { ok: false };

/** The owner's projects (owner client: RLS scopes the read) and their plan, read on the server. */
async function load(): Promise<Loaded> {
  try {
    const [account, owner] = await Promise.all([ensureAccount(), createOwnerClient()]);
    const { data, error } = await owner
      .from("projects")
      .select(PROJECT_COLUMNS)
      .order("created_at", { ascending: true });
    if (error) throw error;
    return { ok: true, projects: data.map(toProject), plan: account.plan };
  } catch (error) {
    unstable_rethrow(error); // Next's own signals (dynamic rendering, redirects) must pass through.
    // The layout redirects signed-out visitors; anything here is a load failure.
    console.error("Projects page: load failed", error);
    return { ok: false };
  }
}

type ProjectsPageProps = { searchParams?: Promise<{ new?: string | string[] }> };

export default async function ProjectsPage({ searchParams }: ProjectsPageProps) {
  const [loaded, params] = await Promise.all([load(), searchParams]);
  if (!loaded.ok) {
    return (
      <ErrorState
        title="We couldn't load your projects"
        description="Please reload the page. If it keeps happening, try again in a few minutes."
      />
    );
  }
  return (
    <ProjectsManager
      projects={loaded.projects}
      plan={loaded.plan}
      startCreating={params?.new === "1"}
      now={new Date().toISOString()}
    />
  );
}
