import "server-only";
import { PLAN_LIMITS, type KnowledgeSourceType, type Plan } from "@askwell/shared";
import type { ServiceClient } from "../supabase";
import { KNOWLEDGE_BUCKET } from "./process-source";
import { queueStorageCleanup, retryStorageCleanup } from "./storage-cleanup";

export type Reservation = { accepted: true; sourceId: string } | { accepted: false };

/**
 * Reserves a knowledge source slot with `reserve_knowledge_source` (service client,
 * after the route has checked ownership). The limit comes from PLAN_LIMITS for the
 * plan the server read; the function counts and inserts under a lock.
 *
 * Uploads not finalized within 2 hours are reclaimed and their keys come back;
 * they are deleted from Storage here. A failed delete is queued in storage_cleanup,
 * and queued deletes from earlier requests are retried alongside the reservation.
 * Neither ever changes the answer.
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
  const [, { data, error }] = await Promise.all([
    retryStorageCleanup(db),
    db.rpc("reserve_knowledge_source", {
      p_project_id: input.projectId,
      p_title: input.title,
      p_type: input.type,
      // The SQL parameter is nullable text (pasted text has no file); the generated
      // type can't express that.
      p_storage_key: input.storageKey as string,
      p_max_sources: PLAN_LIMITS[input.plan].knowledgeSources,
    }),
  ]);
  if (error) throw error;
  const row = data?.[0];
  if (!row) throw new Error("reserve_knowledge_source returned no row.");

  await removeFiles(db, row.reclaimed_storage_keys ?? []);
  return row.accepted && row.source_id
    ? { accepted: true, sourceId: row.source_id }
    : { accepted: false };
}

/**
 * Deletes files from the knowledge bucket, best effort: a failure queues the keys in
 * storage_cleanup for a later retry (and only logs if even that fails), then carries
 * on. Only for files whose source row is already gone (reclaimed reservations); use
 * `removeFilesOrThrow` while a row still records the key.
 */
export async function removeFiles(db: ServiceClient, keys: readonly string[]): Promise<void> {
  try {
    await removeFilesOrThrow(db, keys);
  } catch (error) {
    await queueStorageCleanup(db, KNOWLEDGE_BUCKET, keys, error);
  }
}

/**
 * Deletes files from the knowledge bucket and throws if Storage refuses, so the
 * caller keeps the source row (and its key) for a retry. A missing file counts as
 * deleted, so retrying is safe.
 */
export async function removeFilesOrThrow(
  db: ServiceClient,
  keys: readonly string[],
): Promise<void> {
  if (keys.length === 0) return;
  const { error } = await db.storage.from(KNOWLEDGE_BUCKET).remove([...keys]);
  if (error) throw error;
}

/**
 * Gives back a reservation whose request failed before answering: deletes the
 * source row. Returns false (and logs the id) if that fails too. An `uploading` row
 * is then reclaimed by the next reservation after 2 hours.
 */
export async function releaseReservation(db: ServiceClient, sourceId: string): Promise<boolean> {
  const { error } = await db.from("knowledge_sources").delete().eq("id", sourceId);
  if (!error) return true;
  console.error("Knowledge reservation not released", { sourceId, error: errorName(error) });
  return false;
}

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : "UnknownError";
}

/** The 403 message when the plan's source limit is reached. */
export function sourceLimitMessage(plan: Plan): string {
  const free = PLAN_LIMITS.free.knowledgeSources;
  const pro = PLAN_LIMITS.pro.knowledgeSources;
  return plan === "free"
    ? `Free includes ${free} knowledge sources per project. Upgrade to Pro for up to ${pro}.`
    : `Pro includes up to ${pro} knowledge sources per project. Delete one to add another.`;
}
