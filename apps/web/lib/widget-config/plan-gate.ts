import {
  DEFAULT_WIDGET_CONFIG,
  PLAN_LIMITS,
  type Plan,
  type UpdateWidgetConfigInput,
  type WidgetConfig,
  type WidgetFeatures,
} from "@askwell/shared";

/** The plan feature that lets an owner move each setting off its default. */
const FEATURE_FOR: Record<keyof WidgetConfig, keyof WidgetFeatures> = {
  buttonColor: "customButtonColor",
  position: "anyPosition",
  label: "customLabel",
  animation: "anyAnimation",
  headerText: "customHeaderText",
  showBadge: "hideBadge",
};

/**
 * The settings in `input` that `plan` may not use: each one set to a value other
 * than its default by a plan whose `PLAN_LIMITS[plan].widget` feature is off.
 * Empty means the save is allowed. Today Free may set nothing but defaults,
 * and Pro may set anything.
 */
export function blockedSettings(
  input: UpdateWidgetConfigInput,
  plan: Plan,
): (keyof WidgetConfig)[] {
  const features: WidgetFeatures = PLAN_LIMITS[plan].widget;
  return (Object.keys(FEATURE_FOR) as (keyof WidgetConfig)[]).filter((key) => {
    const value = input[key];
    return (
      value !== undefined && value !== DEFAULT_WIDGET_CONFIG[key] && !features[FEATURE_FOR[key]]
    );
  });
}
