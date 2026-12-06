import { PLAN_LIMITS, type Plan, type Project } from "@askwell/shared";

/** The start of `now`'s month, in UTC. */
export function startOfUtcMonth(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/** The 1st of the month after `now`'s, in UTC: when the monthly count resets. */
export function nextUtcMonthStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}

/**
 * Messages the project has used this month.
 *
 * `consume_message` resets the count lazily, on the first message of a new month.
 * Until then the row still holds last month's count, so a `period_start` before
 * this UTC month means the real count is 0 (the same rule as the SQL function).
 */
export function currentMonthUsage(
  project: Pick<Project, "messagesUsed" | "periodStart">,
  now: Date,
): number {
  const periodStart = new Date(project.periodStart);
  if (Number.isNaN(periodStart.getTime())) return 0;
  return periodStart < startOfUtcMonth(now) ? 0 : project.messagesUsed;
}

export type ProjectUsage = {
  id: string;
  name: string;
  used: number;
  limit: number;
  limitReached: boolean;
};

/** A project's usage this month against the plan's monthly limit (from PLAN_LIMITS). */
export function projectUsage(
  project: Pick<Project, "id" | "name" | "messagesUsed" | "periodStart">,
  plan: Plan,
  now: Date,
): ProjectUsage {
  const used = currentMonthUsage(project, now);
  const limit = PLAN_LIMITS[plan].messagesPerMonth;
  return { id: project.id, name: project.name, used, limit, limitReached: used >= limit };
}
