import "server-only";
import type { Project } from "@askwell/shared";
import { createOwnerClient } from "../supabase";
import { PROJECT_COLUMNS, toProject } from "./project";

/** Reading the project failed (not "not found"). The message is for logs only. */
export class ProjectReadError extends Error {
  constructor(options?: { cause?: unknown }) {
    super("Could not read the project.", options);
    this.name = "ProjectReadError";
  }
}

/**
 * The signed-in owner's project with this id, or null if it doesn't exist or
 * belongs to someone else (RLS scopes the read, so the two look the same).
 *
 * Every route that writes with the service client calls this first.
 * Throws `NotSignedInError` when signed out and `ProjectReadError` on a failed read.
 */
export async function getOwnedProject(id: string): Promise<Project | null> {
  const owner = await createOwnerClient();
  const { data, error } = await owner
    .from("projects")
    .select(PROJECT_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new ProjectReadError({ cause: error });
  return data ? toProject(data) : null;
}
