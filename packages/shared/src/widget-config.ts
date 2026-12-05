import { z } from "zod";
import { WIDGET_ANIMATIONS, WIDGET_POSITIONS } from "./enums";
import type { WidgetAnimation, WidgetPosition } from "./enums";
import { PLAN_LIMITS } from "./plans";
import type { Plan } from "./plans";

export const MAX_WIDGET_LABEL_LENGTH = 40;
export const MAX_WIDGET_HEADER_TEXT_LENGTH = 80;

/** A widget's look, as stored per project and as served to the widget. */
export interface WidgetConfig {
  /** Hex color, `#rrggbb`. */
  buttonColor: string;
  position: WidgetPosition;
  label: string;
  animation: WidgetAnimation;
  headerText: string;
  showBadge: boolean;
}

/** Free plan look, and the starting config of every new project. */
export const DEFAULT_WIDGET_CONFIG: Readonly<WidgetConfig> = Object.freeze({
  buttonColor: "#000000",
  position: "bottom-right",
  label: "Chat with us",
  animation: "fade",
  headerText: "How can we help?",
  showBadge: true,
});

export const hexColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Use a hex color like #1a2b3c")
  .transform((value) => value.toLowerCase());

export const widgetConfigSchema = z.strictObject({
  buttonColor: hexColorSchema,
  position: z.enum(WIDGET_POSITIONS),
  label: z.string().trim().min(1).max(MAX_WIDGET_LABEL_LENGTH),
  animation: z.enum(WIDGET_ANIMATIONS),
  headerText: z.string().trim().min(1).max(MAX_WIDGET_HEADER_TEXT_LENGTH),
  showBadge: z.boolean(),
});

/**
 * The config a plan is allowed to show. Each setting the plan may not change
 * falls back to the default: Free gets the defaults with the badge shown,
 * Pro gets the stored config.
 */
export function applyPlanToConfig(config: WidgetConfig, plan: Plan): WidgetConfig {
  const features = PLAN_LIMITS[plan].widget;
  const d = DEFAULT_WIDGET_CONFIG;
  return {
    buttonColor: features.customButtonColor ? config.buttonColor : d.buttonColor,
    position: features.anyPosition ? config.position : d.position,
    label: features.customLabel ? config.label : d.label,
    animation: features.anyAnimation ? config.animation : d.animation,
    headerText: features.customHeaderText ? config.headerText : d.headerText,
    showBadge: features.hideBadge ? config.showBadge : true,
  };
}
