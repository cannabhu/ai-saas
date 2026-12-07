import { notFound, unstable_rethrow } from "next/navigation";
import { projectIdParamsSchema, type Plan, type Project } from "@askwell/shared";
import { ErrorState } from "../../../../../components/ui/error-state";
import { UsageList } from "../../../../../components/usage/usage-list";
import { ensureAccount } from "../../../../../lib/accounts/ensure-account";
import { getOwnedProject } from "../../../../../lib/projects/get-owned-project";
import { nextUtcMonthStart, projectUsage } from "../../../../../lib/usage/current-month-usage";

type UsagePageProps = { params: Promise<{ id: string }> };

type Loaded = { ok: true; project: Project; plan: Plan } | { ok: false } | { ok: "missing" };

/** The project (owner client: RLS scopes the read) and the owner's plan, read on the server. */
async function load(projectId: string): Promise<Loaded> {
  try {
    const [account, project] = await Promise.all([ensureAccount(), getOwnedProject(projectId)]);
    if (!project) return { ok: "missing" };
    return { ok: true, project, plan: account.plan };
  } catch (error) {
    unstable_rethrow(error); // Next's own signals (dynamic rendering, redirects) must pass through.
    console.error("Project usage: load failed", error);
    return { ok: false };
  }
}

/** Usage: this project's messages this month against the plan limit. */
export default async function ProjectUsagePage({ params }: UsagePageProps) {
  const parsed = projectIdParamsSchema.safeParse(await params);
  if (!parsed.success) notFound();

  const loaded = await load(parsed.data.id);
  if (loaded.ok === "missing") notFound();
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
      usage={[projectUsage(loaded.project, loaded.plan, now)]}
      plan={loaded.plan}
      resetsOn={nextUtcMonthStart(now)}
    />
  );
}
