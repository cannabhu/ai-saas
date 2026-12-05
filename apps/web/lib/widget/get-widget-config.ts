import "server-only";
import {
  DEFAULT_WIDGET_CONFIG,
  PLANS,
  applyPlanToConfig,
  widgetConfigSchema,
  type Plan,
  type WidgetConfig,
} from "@askwell/shared";
import { createServiceClient } from "../supabase";

/** The config row or the owner's plan is unreadable or invalid. For logs only. */
export class WidgetConfigError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "WidgetConfigError";
  }
}

const COLUMNS =
  "widget_configs(button_color, position, label, animation, header_text, show_badge), accounts(plan)";

/**
 * The widget look for a public key, with the owner's plan applied (Free gets
 * the defaults and the badge), or null for an unknown key.
 *
 * Public route, so the service client is used, looked up by `public_key` only.
 * The key identifies a project and grants nothing else: only widget config
 * fields are returned, never ids, owner data or counts.
 */
export async function getWidgetConfigByKey(key: string): Promise<WidgetConfig | null> {
  const { data, error } = await createServiceClient()
    .from("projects")
    .select(COLUMNS)
    .eq("public_key", key)
    .maybeSingle();
  if (error) throw new WidgetConfigError("Could not read the widget config.", { cause: error });
  if (!data) return null;

  const plan = data.accounts?.plan;
  if (!plan || !(PLANS as readonly string[]).includes(plan)) {
    throw new WidgetConfigError(`Unknown plan "${String(plan)}" for a widget key.`);
  }

  const row = data.widget_configs;
  // Every project gets a config row on create; fall back to the defaults if one is missing.
  const stored: WidgetConfig = row
    ? parseStored({
        buttonColor: row.button_color,
        position: row.position,
        label: row.label,
        animation: row.animation,
        headerText: row.header_text,
        showBadge: row.show_badge,
      })
    : { ...DEFAULT_WIDGET_CONFIG };

  return applyPlanToConfig(stored, plan as Plan);
}

function parseStored(value: unknown): WidgetConfig {
  const result = widgetConfigSchema.safeParse(value);
  if (!result.success) {
    throw new WidgetConfigError("Stored widget config is invalid.", { cause: result.error });
  }
  return result.data;
}
