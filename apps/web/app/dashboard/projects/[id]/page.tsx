import Link from "next/link";
import type { ReactNode } from "react";
import { notFound, unstable_rethrow } from "next/navigation";
import { projectIdParamsSchema, type Plan } from "@askwell/shared";
import { NavIcon } from "../../../../components/dashboard/nav-icon";
import { MagneticButton, Reveal } from "../../../../components/motion";
import { PROJECT_TABS, projectTabHref } from "../../../../components/dashboard/project-tabs";
import { projectHref } from "../../../../components/dashboard/project-path";
import { buttonClasses, ErrorState, Panel } from "../../../../components/ui";
import { ensureAccount } from "../../../../lib/accounts/ensure-account";
import { getOwnedProject } from "../../../../lib/projects/get-owned-project";
import { createOwnerClient } from "../../../../lib/supabase";
import { projectUsage, type ProjectUsage } from "../../../../lib/usage/current-month-usage";

type ProjectPageProps = { params: Promise<{ id: string }> };

export type ProjectOverview = {
  plan: Plan;
  usage: ProjectUsage;
  sources: number;
  failedSources: number;
  conversations: number;
};

type Loaded = { ok: true; overview: ProjectOverview } | { ok: false } | { ok: "missing" };

const PLAN_NAMES: Record<Plan, string> = { free: "Free", pro: "Pro" };
const number = (n: number) => n.toLocaleString("en-US");

/**
 * The project's numbers at a glance. Every read goes through the owner client, so RLS
 * scopes it; the plan comes from the owner's account, read on the server.
 */
async function load(projectId: string): Promise<Loaded> {
  try {
    const [account, owner, project] = await Promise.all([
      ensureAccount(),
      createOwnerClient(),
      getOwnedProject(projectId),
    ]);
    if (!project) return { ok: "missing" };

    const count = { count: "exact", head: true } as const;
    const [sources, failed, conversations] = await Promise.all([
      owner.from("knowledge_sources").select("id", count).eq("project_id", projectId),
      owner
        .from("knowledge_sources")
        .select("id", count)
        .eq("project_id", projectId)
        .eq("status", "failed"),
      owner.from("conversations").select("id", count).eq("project_id", projectId),
    ]);
    for (const result of [sources, failed, conversations]) {
      if (result.error) throw result.error;
    }

    return {
      ok: true,
      overview: {
        plan: account.plan,
        usage: projectUsage(project, account.plan, new Date()),
        sources: sources.count ?? 0,
        failedSources: failed.count ?? 0,
        conversations: conversations.count ?? 0,
      },
    };
  } catch (error) {
    unstable_rethrow(error); // Next's own signals (dynamic rendering, redirects) must pass through.
    console.error("Project overview: load failed", error);
    return { ok: false };
  }
}

/** Overview: the project's home tab. Messages, knowledge, conversations, and a way into each tab. */
export default async function ProjectPage({ params }: ProjectPageProps) {
  const parsed = projectIdParamsSchema.safeParse(await params);
  if (!parsed.success) notFound();
  const projectId = parsed.data.id;

  const loaded = await load(projectId);
  if (loaded.ok === "missing") notFound();
  if (!loaded.ok) {
    return (
      <ErrorState
        title="We couldn't load this project's overview"
        description="Please reload the page. If it keeps happening, try again in a few minutes."
      />
    );
  }

  const { plan, usage, sources, failedSources, conversations } = loaded.overview;
  const link = (section: string) => projectHref(projectId, section);

  return (
    <div className="flex flex-col gap-6">
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="At a glance">
        <Stat
          index={0}
          label="Messages this month"
          value={
            <>
              {number(usage.used)}
              <span className="text-base font-normal text-muted"> / {number(usage.limit)}</span>
            </>
          }
          note={usage.limitReached ? "Limit reached" : `${number(usage.limit - usage.used)} left`}
          href={link("usage")}
          linkLabel="View usage"
        />
        <Stat
          index={1}
          label="Knowledge sources"
          value={number(sources)}
          note={
            failedSources > 0
              ? `${number(failedSources)} failed`
              : sources === 0
                ? "Add what the bot answers from"
                : "All processed or in progress"
          }
          href={link("knowledge")}
          linkLabel="Manage knowledge"
        />
        <Stat
          index={2}
          label="Conversations"
          value={number(conversations)}
          note={conversations === 0 ? "None yet" : "All time"}
          href={link("conversations")}
          linkLabel="Read conversations"
        />
        <Stat
          index={3}
          label="Plan"
          value={
            <span className="rounded-pill border border-border-strong px-2.5 py-0.5 text-sm font-semibold">
              {PLAN_NAMES[plan]}
            </span>
          }
          note={plan === "free" ? "Upgrade for more projects and messages" : "Thanks for being Pro"}
          href="/dashboard/billing"
          linkLabel="Billing"
        />
      </ul>

      <Panel className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold tracking-tight">Put the widget on your site</h2>
          <p className="text-sm text-muted">
            Copy the install snippet and paste it before the closing body tag.
          </p>
        </div>
        <MagneticButton strength="subtle" className="self-start sm:self-auto">
          <Link href={link("install")} className={buttonClasses("primary")}>
            Get the snippet
          </Link>
        </MagneticButton>
      </Panel>

      <section aria-labelledby="quick-links" className="flex flex-col gap-3">
        <h2 id="quick-links" className="text-sm font-medium text-muted">
          Go to
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {PROJECT_TABS.filter((tab) => tab.section !== null).map((tab) => (
            <li key={tab.label}>
              <Link
                href={projectTabHref(projectId, tab)}
                className="flex h-full items-center gap-3 rounded-panel border border-border bg-glass p-4 text-sm font-medium shadow-glass backdrop-blur-glass transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-ring"
              >
                <NavIcon name={tab.icon} />
                <span className="flex-1">{tab.label}</span>
                <span aria-hidden="true" className="text-muted">
                  →
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** Stat cards reveal one after another, briefly. */
const STAT_STAGGER_MS = 60;

function Stat(props: {
  index: number;
  label: string;
  value: ReactNode;
  note: string;
  href: string;
  linkLabel: string;
}) {
  return (
    <li>
      <Reveal delay={props.index * STAT_STAGGER_MS} className="h-full">
        <Panel as="article" aria-label={props.label} className="flex h-full flex-col gap-2 p-4">
          <h2 className="text-sm text-muted">{props.label}</h2>
          <p className="text-2xl font-semibold tabular-nums tracking-tight">{props.value}</p>
          <p className="text-xs text-muted">{props.note}</p>
          <Link
            href={props.href}
            className="mt-auto self-start rounded-control text-sm font-medium underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          >
            {props.linkLabel}
          </Link>
        </Panel>
      </Reveal>
    </li>
  );
}
