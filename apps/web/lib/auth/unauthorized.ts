// TODO: import the error body type from packages/shared once P1F-T03 adds it.
type ApiErrorBody = { error: { code: string; message: string } };

/** The 401 an owner API route returns to a signed-out caller. */
export function unauthorizedResponse(): Response {
  const body: ApiErrorBody = {
    error: { code: "unauthorized", message: "Sign in to use this route." },
  };
  return Response.json(body, { status: 401 });
}
