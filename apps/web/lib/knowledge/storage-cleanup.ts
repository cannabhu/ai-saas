import "server-only";
import type { ServiceClient } from "../supabase";

/**
 * Durable retry for Storage files the server failed to delete (project.md §6.4, §9).
 *
 * A failed delete records the key in `storage_cleanup` (service client only; the
 * table is server bookkeeping that owners can't read). There is no cron: reserve and
 * source delete requests each retry a few of the oldest rows. A row is removed once
 * Storage deletes the file (a missing file counts as deleted); otherwise its attempt
 * count and last error grow, and after CLEANUP_MAX_ATTEMPTS it stays for inspection.
 *
 * Nothing here ever throws: cleanup must not change a user's response.
 */

/** Rows retried per request. */
export const CLEANUP_BATCH_SIZE = 10;
/** Attempts after which a row is no longer retried (it stays for inspection). */
export const CLEANUP_MAX_ATTEMPTS = 10;

const TABLE = "storage_cleanup";

/** A short, log-safe description of a Storage error: its name and status, no payload. */
export function cleanupErrorLabel(error: unknown): string {
  if (!(error instanceof Error)) return "UnknownError";
  const status =
    (error as { statusCode?: unknown; status?: unknown }).statusCode ??
    (error as { status?: unknown }).status;
  const label = status === undefined ? error.name : `${error.name} (${String(status)})`;
  return label.slice(0, 200);
}

/**
 * Records keys whose delete failed, one row per key (a key already queued keeps its
 * attempt count and gets the new error). Returns false, and logs the keys, if the
 * record itself can't be written.
 */
export async function queueStorageCleanup(
  db: ServiceClient,
  bucket: string,
  keys: readonly string[],
  error: unknown,
): Promise<boolean> {
  if (keys.length === 0) return true;
  try {
    const now = new Date().toISOString();
    const lastError = cleanupErrorLabel(error);
    const { error: writeError } = await db.from(TABLE).upsert(
      keys.map((key) => ({ bucket, key, last_error: lastError, updated_at: now })),
      { onConflict: "key" },
    );
    if (writeError) throw writeError;
    return true;
  } catch (writeError) {
    console.error("Storage cleanup not recorded", {
      bucket,
      keys,
      error: cleanupErrorLabel(writeError),
    });
    return false;
  }
}

export type CleanupResult = { removed: number; failed: number };

type CleanupRow = { id: string; bucket: string; key: string; attempts: number };

/**
 * Retries up to `limit` of the oldest queued deletes still under the attempt cap.
 * Never throws; returns what happened (for tests and logs).
 */
export async function retryStorageCleanup(
  db: ServiceClient,
  { limit = CLEANUP_BATCH_SIZE, maxAttempts = CLEANUP_MAX_ATTEMPTS } = {},
): Promise<CleanupResult> {
  const result: CleanupResult = { removed: 0, failed: 0 };
  try {
    const { data, error } = await db
      .from(TABLE)
      .select("id, bucket, key, attempts")
      .lt("attempts", maxAttempts)
      .order("created_at", { ascending: true })
      .limit(limit);
    if (error) throw error;

    const rows: CleanupRow[] = Array.isArray(data) ? data : [];
    for (const row of rows) {
      if (await retryOne(db, row)) result.removed += 1;
      else result.failed += 1;
    }
  } catch (error) {
    console.error("Storage cleanup retry failed", { error: cleanupErrorLabel(error) });
  }
  return result;
}

/** One row: delete the file, then the row; on failure, count the attempt. True if removed. */
async function retryOne(db: ServiceClient, row: CleanupRow): Promise<boolean> {
  try {
    const { error } = await db.storage.from(row.bucket).remove([row.key]);
    if (error) throw error;
  } catch (error) {
    const { error: updateError } = await db
      .from(TABLE)
      .update({
        attempts: row.attempts + 1,
        last_error: cleanupErrorLabel(error),
        updated_at: new Date().toISOString(),
      })
      .eq("id", row.id);
    if (updateError) {
      console.error("Storage cleanup attempt not recorded", {
        key: row.key,
        error: cleanupErrorLabel(updateError),
      });
    }
    return false;
  }
  const { error: deleteError } = await db.from(TABLE).delete().eq("id", row.id);
  if (deleteError) {
    // The file is gone; the row is retried later and Storage treats it as deleted.
    console.error("Storage cleanup row not removed", {
      key: row.key,
      error: cleanupErrorLabel(deleteError),
    });
  }
  return true;
}
