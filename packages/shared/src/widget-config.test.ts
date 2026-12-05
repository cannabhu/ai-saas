import { describe, expect, it } from "vitest";
import { DEFAULT_WIDGET_CONFIG, applyPlanToConfig, widgetConfigSchema } from "./index";
import type { WidgetConfig } from "./index";

const custom: WidgetConfig = {
  buttonColor: "#ff0066",
  position: "top-left",
  label: "Questions?",
  animation: "slide",
  headerText: "Ask Acme",
  showBadge: false,
};

describe("DEFAULT_WIDGET_CONFIG", () => {
  it("is the Free look from project.md §5", () => {
    expect(DEFAULT_WIDGET_CONFIG.position).toBe("bottom-right");
    expect(DEFAULT_WIDGET_CONFIG.animation).toBe("fade");
    expect(DEFAULT_WIDGET_CONFIG.showBadge).toBe(true);
  });

  it("passes its own schema", () => {
    expect(widgetConfigSchema.safeParse(DEFAULT_WIDGET_CONFIG).success).toBe(true);
  });
});

describe("applyPlanToConfig", () => {
  it("gives Free the defaults with the badge shown", () => {
    expect(applyPlanToConfig(custom, "free")).toEqual(DEFAULT_WIDGET_CONFIG);
  });

  it("gives Pro the stored config", () => {
    expect(applyPlanToConfig(custom, "pro")).toEqual(custom);
  });

  it("does not change its input", () => {
    const copy = { ...custom };
    applyPlanToConfig(custom, "free");
    expect(custom).toEqual(copy);
  });
});

describe("widgetConfigSchema", () => {
  it("accepts a valid config and lowercases the color", () => {
    const parsed = widgetConfigSchema.parse({ ...custom, buttonColor: "#FF0066" });
    expect(parsed.buttonColor).toBe("#ff0066");
  });

  it("rejects bad values", () => {
    expect(widgetConfigSchema.safeParse({ ...custom, buttonColor: "red" }).success).toBe(false);
    expect(widgetConfigSchema.safeParse({ ...custom, position: "middle" }).success).toBe(false);
    expect(widgetConfigSchema.safeParse({ ...custom, animation: "spin" }).success).toBe(false);
    expect(widgetConfigSchema.safeParse({ ...custom, label: " " }).success).toBe(false);
    expect(widgetConfigSchema.safeParse({ ...custom, extra: 1 }).success).toBe(false);
  });
});
