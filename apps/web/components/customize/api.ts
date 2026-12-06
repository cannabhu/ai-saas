import type {
  ApiError,
  ErrorCode,
  UpdateWidgetConfigInput,
  UpdateWidgetConfigResponse,
} from "@askwell/shared";

/** A save: the saved config, or the error code and message from the server. */
export type SaveResult =
  { ok: true; data: UpdateWidgetConfigResponse } | { ok: false; code: ErrorCode; message: string };

export const NETWORK_MESSAGE = "We couldn't reach the server. Check your connection and try again.";

/** PATCH /api/projects/:id/config with only the changed settings. */
export async function saveWidgetConfig(
  projectId: string,
  changes: UpdateWidgetConfigInput,
): Promise<SaveResult> {
  let response: Response;
  try {
    response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/config`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(changes),
      cache: "no-store",
    });
  } catch {
    return { ok: false, code: "internal", message: NETWORK_MESSAGE };
  }
  const json: unknown = await response.json().catch(() => null);
  if (response.ok) return { ok: true, data: json as UpdateWidgetConfigResponse };
  const error = (json as Partial<ApiError> | null)?.error;
  return error?.code
    ? { ok: false, code: error.code, message: error.message }
    : { ok: false, code: "internal", message: "Something went wrong. Please try again." };
}
