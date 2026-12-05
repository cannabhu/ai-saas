import "server-only";
import { PLAN_LIMITS, type KnowledgeSourceType, type Plan } from "@askwell/shared";
import type { ServiceClient } from "../supabase";
import { KNOWLEDGE_BUCKET } from "./process-source";

export type Reservation = { accepted: true; sourceId: string } | { accepted: false };

/**
 * Reserves a knowledge source slot with `reserve_knowledge_source` (service client,
 * after the route has checked ownership). The limit comes from PLAN_LIMITS for the
 * plan the server read; the function counts and inserts under a lock.
 *
 * Files of reservations not finalized within 2 hours come back as reclaimed keys;
 * they are deleted from Storage here (a failure is logged, never fatal).
 */
export async function reserveSource(
  db: ServiceClient,
  input: {
    projectId: string;
    title: string;
    type: KnowledgeSourceType;
    /** Required for files; null for pasted text. */
    storageKey: string | null;
    plan: Plan;
  },
): Promise<Reservation> {
  const { data, error } = await db.rpc("reserve_knowledge_source", {
    p_project_id: input.projectId,
    p_title: input.title,
    p_type: input.type,
    // The SQL parameter is nullable text (pasted text has no file); the generated
    // type can't express that.
    p_storage_key: input.storageKey as string,
    p_max_sources: PLAN_LIMITS[input.plan].knowledgeSources,
  });
  if (error) throw error;
  const row = data?.[0];
  if (!row) throw new Error("reserve_knowledge_source returned no row.");

  await removeFiles(db, row.reclaimed_storage_keys ?? []);
  return row.accepted && row.source_id
    ? { accepted: true, sourceId: row.source_id }
    : { accepted: false };
}

/** Deletes files from the knowledge bucket. Logs a failure (keys only) and carries on. */
export async function removeFiles(db: ServiceClient, keys: readonly string[]): Promise<void> {
  if (keys.length === 0) return;
  const { error } = await db.storage.from(KNOWLEDGE_BUCKET).remove([...keys]);
  if (error) console.error("Knowledge files not deleted", { keys, error: error.name });
}

/** The 403 message when the plan's source limit is reached. */
export function sourceLimitMessage(plan: Plan): string {
  const free = PLAN_LIMITS.free.knowledgeSources;
  const pro = PLAN_LIMITS.pro.knowledgeSources;
  return plan === "free"
    ? `Free includes ${free} knowledge sources per project. Upgrade to Pro for up to ${pro}.`
    : `Pro includes up to ${pro} knowledge sources per project. Delete one to add another.`;
}
