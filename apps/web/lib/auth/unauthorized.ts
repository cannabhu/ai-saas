import { apiError } from "@askwell/shared";

/** The 401 an owner API route returns to a signed-out caller. */
export function unauthorizedResponse(): Response {
  const { status, body } = apiError("unauthorized", "Sign in to use this route.");
  return Response.json(body, { status });
}
