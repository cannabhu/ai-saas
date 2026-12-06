import { PLAN_LIMITS, type Plan } from "@askwell/shared";

export const PLAN_NAMES: Record<Plan, string> = { free: "Free", pro: "Pro" };

const n = (value: number) => value.toLocaleString("en-US");

/** One line on what a plan includes, built from PLAN_LIMITS (never hardcoded numbers). */
export function planSummary(plan: Plan): string {
  const limits = PLAN_LIMITS[plan];
  const widget =
    plan === "pro" ? "a fully customizable widget with no badge" : "the default widget";
  return (
    `${n(limits.projects)} project${limits.projects === 1 ? "" : "s"}, ` +
    `${n(limits.messagesPerMonth)} messages per project each month, ` +
    `${n(limits.knowledgeSources)} knowledge sources per project, and ${widget}.`
  );
}
