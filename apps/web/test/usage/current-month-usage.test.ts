import { describe, expect, it } from "vitest";
import { PLAN_LIMITS } from "@askwell/shared";
import {
  currentMonthUsage,
  nextUtcMonthStart,
  projectUsage,
  startOfUtcMonth,
} from "../../lib/usage/current-month-usage";

const NOW = new Date("2026-12-06T12:00:00Z");
const project = (messagesUsed: number, periodStart: string) => ({
  id: "3f1c2b6e-8a4d-4c1e-9b7a-2d5e6f708192",
  name: "Acme docs",
  messagesUsed,
  periodStart,
});

describe("startOfUtcMonth / nextUtcMonthStart", () => {
  it("uses UTC month boundaries", () => {
    expect(startOfUtcMonth(NOW).toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(nextUtcMonthStart(NOW).toISOString()).toBe("2027-01-01T00:00:00.000Z");
  });

  it("rolls over the year in December and stays in month at its last instant", () => {
    const last = new Date("2026-11-30T23:59:59.999Z");
    expect(startOfUtcMonth(last).toISOString()).toBe("2026-11-01T00:00:00.000Z");
    expect(nextUtcMonthStart(last).toISOString()).toBe("2026-12-01T00:00:00.000Z");
  });
});

describe("currentMonthUsage", () => {
  it("returns the stored count when period_start is in the current month", () => {
    expect(currentMonthUsage(project(42, "2026-12-01T00:00:00+00:00"), NOW)).toBe(42);
  });

  it("returns 0 when period_start is in a past month (lazy reset not run yet)", () => {
    expect(currentMonthUsage(project(99, "2026-11-01T00:00:00+00:00"), NOW)).toBe(0);
    expect(currentMonthUsage(project(99, "2025-12-01T00:00:00+00:00"), NOW)).toBe(0);
  });

  it("counts exactly at the month boundary", () => {
    const boundary = new Date("2026-12-01T00:00:00Z");
    expect(currentMonthUsage(project(5, "2026-12-01T00:00:00+00:00"), boundary)).toBe(5);
    expect(currentMonthUsage(project(5, "2026-11-30T23:59:59.999+00:00"), boundary)).toBe(0);
  });

  it("uses UTC, not the offset written in the timestamp", () => {
    // 2026-12-01 01:00 at +02:00 is 2026-11-30 23:00 UTC: last month.
    expect(currentMonthUsage(project(7, "2026-12-01T01:00:00+02:00"), NOW)).toBe(0);
  });
});

describe("projectUsage", () => {
  it("takes the limit from PLAN_LIMITS for the plan", () => {
    const p = project(10, "2026-12-01T00:00:00+00:00");
    expect(projectUsage(p, "free", NOW).limit).toBe(PLAN_LIMITS.free.messagesPerMonth);
    expect(projectUsage(p, "pro", NOW).limit).toBe(PLAN_LIMITS.pro.messagesPerMonth);
  });

  it("marks the limit reached at and above the limit only", () => {
    const limit = PLAN_LIMITS.free.messagesPerMonth;
    const at = (n: number) => projectUsage(project(n, "2026-12-01T00:00:00Z"), "free", NOW);
    expect(at(limit - 1).limitReached).toBe(false);
    expect(at(limit).limitReached).toBe(true);
    expect(at(limit + 3).limitReached).toBe(true);
  });

  it("is not reached when last month's full count is stale", () => {
    const limit = PLAN_LIMITS.free.messagesPerMonth;
    const usage = projectUsage(project(limit, "2026-11-01T00:00:00Z"), "free", NOW);
    expect(usage).toMatchObject({ used: 0, limitReached: false });
  });
});
