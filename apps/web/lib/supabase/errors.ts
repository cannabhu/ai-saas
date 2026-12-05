/** No signed-in Clerk session: the owner client can't be created. Routes answer 401. */
export class NotSignedInError extends Error {
  constructor() {
    super("No signed-in owner: the owner Supabase client needs a Clerk session.");
    this.name = "NotSignedInError";
  }
}

/** A required environment variable is missing. A deploy problem, never the caller's fault. */
export class MissingEnvError extends Error {
  constructor(name: string) {
    super(`Missing environment variable ${name}.`);
    this.name = "MissingEnvError";
  }
}

export function requireValue(name: string, value: string | undefined): string {
  if (!value) throw new MissingEnvError(name);
  return value;
}
