import Link from "next/link";
import type { Plan } from "@askwell/shared";
import { buttonClasses, cn, EmptyState, Panel } from "../ui";
import type { ProjectUsage } from "../../lib/usage/current-month-usage";

const GaugeIcon = (
  <svg
    viewBox="0 0 24 24"
    className="size-5"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M4 19h16" />
    <path d="M7 15v-4" />
    <path d="M12 15V7" />
    <path d="M17 15v-6" />
  </svg>
);

const PLAN_NAMES: Record<Plan, string> = { free: "Free", pro: "Pro" };

const number = (n: number) => n.toLocaleString("en-US");

/** "1 December 2026", in UTC (the reset is at 00:00 UTC). */
export function formatResetDate(date: Date): string {
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

type UsageListProps = {
  usage: ProjectUsage[];
  plan: Plan;
  resetsOn: Date;
};

/** Account usage: messages used this month against the plan limit, per project. */
export function UsageList({ usage, plan, resetsOn }: UsageListProps) {
  const resetText = formatResetDate(resetsOn);

  return (
    <div className="flex flex-col gap-6">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight">Usage</h1>
        <p className="text-sm text-muted">
          Messages this month, per project, on the {PLAN_NAMES[plan]} plan. Counts reset on{" "}
          {resetText} (UTC).
        </p>
      </div>

      {usage.length === 0 ? (
        <EmptyState
          title="No projects yet"
          description="Create a project to start counting messages."
          icon={GaugeIcon}
          action={
            <Link href="/dashboard" className={buttonClasses("primary")}>
              Go to projects
            </Link>
          }
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="Usage per project">
          {usage.map((project) => (
            <li key={project.id}>
              <UsageCard project={project} resetText={resetText} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function UsageCard({ project, resetText }: { project: ProjectUsage; resetText: string }) {
  const { name, used, limit, limitReached } = project;
  const percent = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 100;
  const barId = `usage-${project.id}`;

  return (
    <Panel as="article" aria-label={name} className="flex h-full flex-col gap-3 p-4">
      <div className="flex min-w-0 items-start justify-between gap-2">
        <h2 className="truncate text-base font-semibold tracking-tight" title={name}>
          {name}
        </h2>
        {limitReached ? (
          <span className="shrink-0 rounded-pill bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground">
            Limit reached
          </span>
        ) : null}
      </div>

      <p id={barId} className="text-sm">
        <span className="font-semibold tabular-nums">{number(used)}</span>
        <span className="text-muted"> / {number(limit)} messages</span>
      </p>

      <div
        role="progressbar"
        aria-labelledby={barId}
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={Math.min(used, limit)}
        className="h-2 overflow-hidden rounded-pill bg-surface"
      >
        <div
          className={cn(
            "h-full rounded-pill transition-[width]",
            limitReached ? "bg-primary" : "bg-foreground/60",
          )}
          style={{ width: `${percent}%` }}
        />
      </div>

      <p className="text-xs text-muted">
        {limitReached
          ? `The widget shows the quota message until ${resetText}.`
          : `${number(limit - used)} left. Resets ${resetText}.`}
      </p>
    </Panel>
  );
}
