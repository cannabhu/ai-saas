import { projectIdParamsSchema, updateWidgetConfigInputSchema } from "@askwell/shared";
import type { UpdateWidgetConfigResponse } from "@askwell/shared";
import { ensureAccount } from "../../../../../lib/accounts/ensure-account";
import { getOwnedProject } from "../../../../../lib/projects/get-owned-project";
import {
  errorResponse,
  parseWith,
  readJson,
  unexpectedError,
} from "../../../../../lib/projects/http";
import { createServiceClient } from "../../../../../lib/supabase";
import { blockedSettings } from "../../../../../lib/widget-config/plan-gate";
import { saveWidgetConfig } from "../../../../../lib/widget-config/save";

interface Context {
  params: Promise<{ id: string }>;
}

/**
 * PATCH /api/projects/:id/config: saves the widget look of the owner's project.
 * The plan is read on the server: a setting the plan may not change, set off its
 * default, is refused with 402 and nothing is written.
 */
export async function PATCH(request: Request, context: Context): Promise<Response> {
  const params = parseWith(projectIdParamsSchema, await context.params);
  if (!params.ok) return params.response;
  const json = await readJson(request);
  if (!json.ok) return json.response;
  const input = parseWith(updateWidgetConfigInputSchema, json.data);
  if (!input.ok) return input.response;

  try {
    const project = await getOwnedProject(params.data.id);
    if (!project) return errorResponse("not_found", "Project not found.");

    const { plan } = await ensureAccount();
    if (blockedSettings(input.data, plan).length > 0) {
      return errorResponse("payment_required", "Upgrade to Pro to customize your widget.");
    }

    // Ownership and plan are checked: the service client may write for this project now.
    const config = await saveWidgetConfig(createServiceClient(), project.id, input.data);
    const body: UpdateWidgetConfigResponse = { config };
    return Response.json(body);
  } catch (error) {
    return unexpectedError(error, "PATCH /api/projects/:id/config");
  }
}
