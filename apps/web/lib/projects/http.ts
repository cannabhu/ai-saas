import "server-only";
import { apiError, type ErrorCode } from "@askwell/shared";
import { AccountError } from "../accounts/ensure-account";
import { MissingEnvError, NotSignedInError } from "../supabase";
import { ProjectReadError } from "./get-owned-project";

/** An API error response: `{ error: { code, message } }` with the code's status. */
export function errorResponse(code: ErrorCode, message: string): Response {
  const { status, body } = apiError(code, message);
  return Response.json(body, { status });
}

/** A value that passed its schema, or the 400 to return. */
export type Parsed<T> = { ok: true; data: T } | { ok: false; response: Response };

/** The part of a zod schema this file needs (apps/web doesn't depend on zod directly). */
interface Schema<T> {
  safeParse(
    input: unknown,
  ):
    | { success: true; data: T }
    | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } };
}

/** Validates `input` with `schema`; a failure becomes a 400 `validation_failed`. */
export function parseWith<T>(schema: Schema<T>, input: unknown): Parsed<T> {
  const result = schema.safeParse(input);
  if (result.success) return { ok: true, data: result.data };
  const issue = result.error.issues[0];
  const where = issue && issue.path.length > 0 ? `${issue.path.map(String).join(".")}: ` : "";
  return {
    ok: false,
    response: errorResponse("validation_failed", `${where}${issue?.message ?? "Invalid input."}`),
  };
}

/** The request's JSON body, or a 400 if it isn't JSON. */
export async function readJson(request: Request): Promise<Parsed<unknown>> {
  try {
    return { ok: true, data: await request.json() };
  } catch {
    return { ok: false, response: errorResponse("validation_failed", "The body must be JSON.") };
  }
}

/**
 * Turns an unexpected error into a response. Signed out → 401. Anything else is
 * logged and answered with a generic 500, so no internal detail reaches the client.
 */
export function unexpectedError(error: unknown, context: string): Response {
  if (error instanceof NotSignedInError) {
    return errorResponse("unauthorized", "Sign in to use this route.");
  }
  const known =
    error instanceof AccountError ||
    error instanceof ProjectReadError ||
    error instanceof MissingEnvError;
  console.error(`[${context}]${known ? "" : " unexpected"}`, error);
  return errorResponse("internal", "Something went wrong. Please try again.");
}
