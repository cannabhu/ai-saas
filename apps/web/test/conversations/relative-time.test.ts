import { describe, expect, it } from "vitest";
import { formatDateTime, formatRelativeTime } from "../../components/conversations/relative-time";

const NOW = new Date("2026-12-06T12:00:00Z");
const ago = (seconds: number) => new Date(NOW.getTime() - seconds * 1000).toISOString();

describe("formatRelativeTime", () => {
  it.each([
    [0, "just now"],
    [59, "just now"],
    [-30, "just now"],
    [60, "1 minute ago"],
    [5 * 60, "5 minutes ago"],
    [2 * 3600, "2 hours ago"],
    [24 * 3600, "yesterday"],
    [3 * 24 * 3600, "3 days ago"],
    [14 * 24 * 3600, "2 weeks ago"],
    [60 * 24 * 3600, "2 months ago"],
    [400 * 24 * 3600, "last year"],
  ])("%ss ago → %s", (seconds, text) => {
    expect(formatRelativeTime(ago(seconds), NOW)).toBe(text);
  });

  it("returns an empty string for an invalid date", () => {
    expect(formatRelativeTime("nope", NOW)).toBe("");
  });
});

describe("formatDateTime", () => {
  it("formats in UTC", () => {
    expect(formatDateTime("2026-12-06T10:05:00+02:00")).toBe("6 Dec 2026, 08:05 UTC");
  });
});
