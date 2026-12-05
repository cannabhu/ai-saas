import type { Project } from "@askwell/shared";
import type { Tables } from "@askwell/db/types";

/** Columns a project response needs. */
export const PROJECT_COLUMNS = "id, name, public_key, messages_used, period_start, created_at";

export type ProjectRow = Pick<
  Tables<"projects">,
  "id" | "name" | "public_key" | "messages_used" | "period_start" | "created_at"
>;

/** Database row → the shared `Project` response shape. */
export function toProject(row: ProjectRow): Project {
  return {
    id: row.id,
    name: row.name,
    publicKey: row.public_key,
    messagesUsed: row.messages_used,
    periodStart: row.period_start,
    createdAt: row.created_at,
  };
}
