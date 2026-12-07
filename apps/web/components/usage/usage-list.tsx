import Link from "next/link";
import { PLAN_LIMITS, type Plan } from "@askwell/shared";
import { Reveal } from "../motion";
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

/** From this share of the limit on, the meter warns that the limit is near. */
export const USAGE_WARNING_RATIO = 0.8;

export type UsageLevel = "ok" | "warning" | "reached";

/** Where a project stands: under the warning line, near the limit, or at it. */
export function usageLevel(used: number, limit: number, limitReached = false): UsageLevel {
  if (limitReached || (limit > 0 && used >= limit) || limit <= 0) return "reached";
  return used / limit >= USAGE_WARNING_RATIO ? "warning" : "ok";
}

const CalendarIcon = (
  <svg
    aria-hidden="true"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    className="size-3.5"
  >
    <rect x="2.5" y="3.5" width="11" height="10" rx="1.75" />
    <path d="M2.5 6.5h11M5.5 2v3M10.5 2v3" />
  </svg>
);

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
        <h2 className="text-lg font-semibold tracking-tight">Usage</h2>
        <p className="text-sm text-muted">
          Messages your bot answered this month on the {PLAN_NAMES[plan]} plan. Counts reset on{" "}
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
        <ul className="flex flex-col gap-3" aria-label="Usage per project">
          {usage.map((project, index) => (
            <li key={project.id}>
              <Reveal delay={index * 60}>
                <UsageCard project={project} plan={plan} resetText={resetText} />
              </Reveal>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function UsageCard({
  project,
  plan,
  resetText,
}: {
  project: ProjectUsage;
  plan: Plan;
  resetText: string;
}) {
  const { name, used, limit, limitReached } = project;
  const percent = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 100;
  const level = usageLevel(used, limit, limitReached);
  const barId = `usage-${project.id}`;
  const left = Math.max(0, limit - used);

  return (
    <Panel
      as="article"
      aria-label={name}
      data-level={level}
      className={cn("flex flex-col gap-5 p-5 sm:p-6", level !== "ok" && "border-border-strong")}
    >
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-xs font-medium tracking-wide text-muted uppercase">
            Messages this month
          </p>
          <h3 className="truncate text-base font-semibold tracking-tight" title={name}>
            {name}
          </h3>
        </div>
        {level === "reached" ? (
          <span className="shrink-0 rounded-pill bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground">
            Limit reached
          </span>
        ) : level === "warning" ? (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-pill border border-border-strong bg-surface px-2.5 py-1 text-xs font-medium">
            <span aria-hidden="true" className="font-semibold">
              !
            </span>
            Nearly at your limit
          </span>
        ) : null}
      </div>

      <div className="flex flex-wrap items-end justify-between gap-2">
        <p id={barId} className="text-sm">
          <span className="text-4xl font-semibold tracking-tight tabular-nums">{number(used)}</span>
          <span className="text-muted"> / {number(limit)} messages</span>
        </p>
        <p className="text-sm font-medium text-muted tabular-nums" aria-hidden="true">
          {percent}%
        </p>
      </div>

      <div className="relative">
        <div
          role="progressbar"
          aria-labelledby={barId}
          aria-valuemin={0}
          aria-valuemax={limit}
          aria-valuenow={Math.min(used, limit)}
          aria-valuetext={`${number(used)} of ${number(limit)} messages used`}
          className="h-3 overflow-hidden rounded-pill border border-border bg-surface"
        >
          <div
            className={cn(
              "h-full rounded-pill motion-safe:transition-[width] motion-safe:duration-700",
              level === "ok" ? "bg-foreground/60" : "bg-foreground",
            )}
            style={{ width: `${percent}%` }}
          />
        </div>
        {/* The warning line, so the owner sees where "nearly at your limit" starts. */}
        <span
          aria-hidden="true"
          className="absolute -top-1 -bottom-1 w-px bg-border-strong"
          style={{ left: `${USAGE_WARNING_RATIO * 100}%` }}
        />
      </div>

      <div className="flex flex-col gap-3 border-t border-border pt-4 text-sm sm:flex-row sm:items-center sm:justify-between">
        <p className="text-muted">
          {level === "reached"
            ? `The widget shows the quota message until ${resetText}.`
            : level === "warning"
              ? `Only ${number(left)} left. The widget stops answering at ${number(limit)}.`
              : `${number(left)} left. Resets ${resetText}.`}
        </p>
        <p className="inline-flex items-center gap-1.5 text-xs text-muted">
          {CalendarIcon}
          Resets {resetText} (UTC)
        </p>
      </div>

      {level !== "ok" && plan === "free" ? (
        <div className="flex flex-col gap-3 rounded-control border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm">
            Pro gives each project {number(PLAN_LIMITS.pro.messagesPerMonth)} messages a month.
          </p>
          <Link href="/dashboard/billing" className={buttonClasses("primary", "sm", "flex-none")}>
            Upgrade to Pro
          </Link>
        </div>
      ) : null}
    </Panel>
  );
}
