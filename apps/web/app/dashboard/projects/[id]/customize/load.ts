import "server-only";
import {
  DEFAULT_WIDGET_CONFIG,
  applyPlanToConfig,
  canCustomizeWidget,
  widgetConfigSchema,
  type WidgetConfig,
} from "@askwell/shared";
import { ensureAccount } from "../../../../../lib/accounts/ensure-account";
import { createOwnerClient } from "../../../../../lib/supabase";

export interface CustomizeData {
  /** The look the widget shows now: the stored config with the plan applied. */
  config: WidgetConfig;
  canCustomize: boolean;
}

/**
 * The project's stored widget config (owner client: RLS scopes the read) and the
 * owner's plan, read on the server. The project layout has already checked ownership.
 */
export async function loadCustomize(projectId: string): Promise<CustomizeData> {
  const [account, owner] = await Promise.all([ensureAccount(), createOwnerClient()]);
  const { data, error } = await owner
    .from("widget_configs")
    .select("button_color, position, label, animation, header_text, show_badge")
    .eq("project_id", projectId)
    .maybeSingle();
  if (error) throw error;

  // Every project gets a row on create; fall back to the defaults if one is missing.
  const stored: WidgetConfig = data
    ? widgetConfigSchema.parse({
        buttonColor: data.button_color,
        position: data.position,
        label: data.label,
        animation: data.animation,
        headerText: data.header_text,
        showBadge: data.show_badge,
      })
    : { ...DEFAULT_WIDGET_CONFIG };

  return {
    config: applyPlanToConfig(stored, account.plan),
    canCustomize: canCustomizeWidget(account.plan),
  };
}
