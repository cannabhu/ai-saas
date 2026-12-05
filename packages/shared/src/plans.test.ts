import { describe, expect, it } from "vitest";
import { PLAN_LIMITS, PLANS, canCustomizeWidget } from "./index";

// Values from docs/project.md §5. Change both together.
describe("PLAN_LIMITS", () => {
  it("has exactly the free and pro plans", () => {
    expect(Object.keys(PLAN_LIMITS).sort()).toEqual([...PLANS].sort());
  });

  it("matches the Free column of project.md §5", () => {
    expect(PLAN_LIMITS.free).toEqual({
      projects: 1,
      messagesPerMonth: 100,
      knowledgeSources: 3,
      widget: {
        customButtonColor: false,
        anyPosition: false,
        customLabel: false,
        anyAnimation: false,
        customHeaderText: false,
        hideBadge: false,
      },
    });
  });

  it("matches the Pro column of project.md §5", () => {
    expect(PLAN_LIMITS.pro).toEqual({
      projects: 5,
      messagesPerMonth: 2000,
      knowledgeSources: 25,
      widget: {
        customButtonColor: true,
        anyPosition: true,
        customLabel: true,
        anyAnimation: true,
        customHeaderText: true,
        hideBadge: true,
      },
    });
  });

  it("lets only Pro customize the widget", () => {
    expect(canCustomizeWidget("free")).toBe(false);
    expect(canCustomizeWidget("pro")).toBe(true);
  });
});
