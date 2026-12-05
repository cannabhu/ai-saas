import type { KnowledgeSource, KnowledgeSourceStatus, KnowledgeSourceType } from "@askwell/shared";

/** The columns `toKnowledgeSource` needs. */
export const SOURCE_COLUMNS = "id, project_id, title, type, status, created_at";

export type SourceRow = {
  id: string;
  project_id: string;
  title: string;
  type: string;
  status: string;
  created_at: string;
};

/** A database row as the API's KnowledgeSource (camelCase). */
export function toKnowledgeSource(row: SourceRow): KnowledgeSource {
  return {
    id: row.id,
    projectId: row.project_id,
    title: row.title,
    type: row.type as KnowledgeSourceType,
    status: row.status as KnowledgeSourceStatus,
    createdAt: row.created_at,
  };
}
