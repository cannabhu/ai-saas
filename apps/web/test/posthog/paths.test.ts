import { describe, expect, it } from "vitest";
import { isEmbedPath, isReplayPath } from "../../lib/posthog/paths";

describe("PostHog paths", () => {
  it.each(["/embed", "/embed/x"])("%s is the embed", (p) => expect(isEmbedPath(p)).toBe(true));
  it.each(["/", "/embedded", "/dashboard"])("%s is not the embed", (p) =>
    expect(isEmbedPath(p)).toBe(false),
  );
  it.each(["/", "/dashboard", "/dashboard/projects/1/knowledge"])("%s is replayed", (p) =>
    expect(isReplayPath(p)).toBe(true),
  );
  it.each(["/sign-in", "/sign-up", "/embed", "/dashboards", "/api/projects"])(
    "%s is not replayed",
    (p) => expect(isReplayPath(p)).toBe(false),
  );
});
