import { PLAN_LIMITS, type Plan } from "@askwell/shared";
import type { ApiResult } from "./api";

/**
 * The friendly message for a failed project action. The limit itself is decided
 * by the server (403 plan_limit); this only words it, using PLAN_LIMITS for numbers.
 */
export function projectErrorMessage(
  result: Extract<ApiResult<unknown>, { ok: false }>,
  plan: Plan,
): string {
  switch (result.code) {
    case "plan_limit":
      return plan === "free"
        ? `Free includes ${PLAN_LIMITS.free.projects} project. Upgrade to Pro for up to ${PLAN_LIMITS.pro.projects}.`
        : `Pro includes up to ${PLAN_LIMITS.pro.projects} projects. Delete one to create another.`;
    case "not_found":
      return "This project no longer exists. Reload the page to see your projects.";
    case "unauthorized":
      return "Your session has ended. Sign in again to continue.";
    case "validation_failed":
      return "Use a name between 1 and 100 characters.";
    default:
      return result.message || "Something went wrong. Please try again.";
  }
}
