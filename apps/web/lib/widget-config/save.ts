import "server-only";
import {
  widgetConfigSchema,
  type UpdateWidgetConfigInput,
  type WidgetConfig,
} from "@askwell/shared";
import type { ServiceClient } from "../supabase";

/** The save failed or the saved row is invalid. The message is for logs only. */
export class WidgetConfigSaveError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "WidgetConfigSaveError";
  }
}

const COLUMNS = "button_color, position, label, animation, header_text, show_badge";

/** The `widget_configs` columns for the settings in `input`; unset settings are left out. */
export function toColumns(input: UpdateWidgetConfigInput) {
  return {
    ...(input.buttonColor !== undefined && { button_color: input.buttonColor }),
    ...(input.position !== undefined && { position: input.position }),
    ...(input.label !== undefined && { label: input.label }),
    ...(input.animation !== undefined && { animation: input.animation }),
    ...(input.headerText !== undefined && { header_text: input.headerText }),
    ...(input.showBadge !== undefined && { show_badge: input.showBadge }),
  };
}

/**
 * Writes the settings in `input` to the project's config row and returns the whole
 * saved config. Settings not in `input` keep their stored values. The row is
 * upserted, so a project missing its row (every project gets one on create)
 * starts from the column defaults.
 *
 * Service client: call only after the route has checked ownership and the plan.
 */
export async function saveWidgetConfig(
  db: ServiceClient,
  projectId: string,
  input: UpdateWidgetConfigInput,
): Promise<WidgetConfig> {
  const { data, error } = await db
    .from("widget_configs")
    .upsert({ project_id: projectId, ...toColumns(input) }, { onConflict: "project_id" })
    .select(COLUMNS)
    .single();
  if (error) throw new WidgetConfigSaveError("Could not save the widget config.", { cause: error });

  const saved = widgetConfigSchema.safeParse({
    buttonColor: data.button_color,
    position: data.position,
    label: data.label,
    animation: data.animation,
    headerText: data.header_text,
    showBadge: data.show_badge,
  });
  if (!saved.success) {
    throw new WidgetConfigSaveError("Saved widget config is invalid.", { cause: saved.error });
  }
  return saved.data;
}
