import { z } from "zod";

/** HTTP status for every API error code. */
export const ERROR_STATUS = {
  /** Body, query or params failed their schema. */
  validation_failed: 400,
  /** No valid Clerk session (owner routes). */
  unauthorized: 401,
  /** Free plan tried a Pro-only action, e.g. saving widget config. */
  payment_required: 402,
  /** Signed in, but not allowed (e.g. Arcjet blocked the request). */
  forbidden: 403,
  /** Plan limit reached: projects or knowledge sources. */
  plan_limit: 403,
  /** Missing, or not owned by the caller. Never reveals which. */
  not_found: 404,
  /** The resource is not in a state that allows this, e.g. a source finalized twice. */
  conflict: 409,
  /** An uploaded file failed the real size or type check at finalize. */
  file_rejected: 422,
  /** Prompt injection detected; the message never reaches the AI. */
  message_blocked: 422,
  /** Project's monthly message quota is used up. */
  quota_exceeded: 429,
  /** Too many requests (Arcjet rate limit). */
  rate_limited: 429,
  /** Anything unexpected. */
  internal: 500,
} as const satisfies Record<string, number>;

export type ErrorCode = keyof typeof ERROR_STATUS;
export const ERROR_CODES = Object.keys(ERROR_STATUS) as ErrorCode[];

/** Body of every API error response. */
export interface ApiError {
  error: { code: ErrorCode; message: string };
}

export const apiErrorSchema = z.strictObject({
  error: z.strictObject({
    code: z.enum(ERROR_CODES as [ErrorCode, ...ErrorCode[]]),
    message: z.string(),
  }),
});

/** Builds an error body and its HTTP status. */
export function apiError(code: ErrorCode, message: string): { status: number; body: ApiError } {
  return { status: ERROR_STATUS[code], body: { error: { code, message } } };
}
