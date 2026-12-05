import { apiError, getWidgetConfigInputSchema, type ErrorCode } from "@askwell/shared";
import type { GetWidgetConfigResponse } from "@askwell/shared";
import { protectConfig } from "../../../../lib/arcjet";
import { getWidgetConfigByKey } from "../../../../lib/widget/get-widget-config";

// Public: the loader calls this from any customer site. No cookies or credentials.
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
} as const;

function error(code: ErrorCode, message: string): Response {
  const { status, body } = apiError(code, message);
  return Response.json(body, {
    status,
    headers: { ...CORS_HEADERS, "Cache-Control": "no-store" },
  });
}

/** GET /api/widget/config?key=pk_…: the project's widget look, with its plan applied. */
export async function GET(request: Request): Promise<Response> {
  // Read only `key`, so a cache-busting parameter added by a host page doesn't fail.
  const key = new URL(request.url).searchParams.get("key");
  const input = getWidgetConfigInputSchema.safeParse({ key });
  if (!input.success) return error("validation_failed", "A valid public key is required.");

  // Rate limit per public key + IP. Fails open if Arcjet itself errors.
  const protection = await protectConfig(request, { key: input.data.key });
  if (!protection.allowed)
    return error("rate_limited", "Too many requests. Try again in a minute.");

  try {
    const config = await getWidgetConfigByKey(input.data.key);
    if (!config) return error("not_found", "Unknown widget key.");

    const body: GetWidgetConfigResponse = { config };
    return Response.json(body, {
      headers: { ...CORS_HEADERS, "Cache-Control": "public, max-age=60" },
    });
  } catch (cause) {
    console.error("[GET /api/widget/config]", cause);
    return error("internal", "Something went wrong. Please try again.");
  }
}

/** CORS preflight. */
export function OPTIONS(): Response {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}
