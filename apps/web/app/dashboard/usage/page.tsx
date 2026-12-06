import { unstable_rethrow } from "next/navigation";
import type { Plan, Project } from "@askwell/shared";
import { ErrorState } from "../../../components/ui/error-state";
import { UsageList } from "../../../components/usage/usage-list";
import { ensureAccount } from "../../../lib/accounts/ensure-account";
import { PROJECT_COLUMNS, toProject } from "../../../lib/projects/project";
import { createOwnerClient } from "../../../lib/supabase";
import { nextUtcMonthStart, projectUsage } from "../../../lib/usage/current-month-usage";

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
    console.error("Usage page: load failed", error);
    return { ok: false };
  }
}

/** Usage: messages used this month against the plan limit, per project. */
export default async function UsagePage() {
  const loaded = await load();
  if (!loaded.ok) {
    return (
      <ErrorState
        title="We couldn't load your usage"
        description="Please reload the page. If it keeps happening, try again in a few minutes."
      />
    );
  }
  const now = new Date();
  return (
    <UsageList
      usage={loaded.projects.map((project) => projectUsage(project, loaded.plan, now))}
      plan={loaded.plan}
      resetsOn={nextUtcMonthStart(now)}
    />
  );
}
