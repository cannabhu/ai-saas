import "server-only";
import type { ServiceClient } from "../supabase";

/**
 * Durable retry for Storage files the server failed to delete (project.md §6.4, §9).
 *
 * A failed delete records the key in `storage_cleanup` (service client only; the
 * table is server bookkeeping that owners can't read). There is no cron: reserve and
 * source delete requests each claim a few of the oldest rows (claim_storage_cleanup
 * counts the attempt atomically and leases the row) and retry them. A row is removed
 * once Storage deletes the file (a missing file counts as deleted); otherwise it keeps
 * its count and last error, and after CLEANUP_MAX_ATTEMPTS it stays for inspection.
 *
 * Nothing here ever throws, and a sweep never takes longer than CLEANUP_BUDGET_MS:
 * cleanup must not change, or hold up, a user's response.
 */

/** Rows retried per request. */
export const CLEANUP_BATCH_SIZE = 10;
/** Attempts after which a row is no longer retried (it stays for inspection). */
export const CLEANUP_MAX_ATTEMPTS = 10;
/** A claimed row isn't claimed again for this long, so concurrent requests don't overlap. */
export const CLEANUP_LEASE_SECONDS = 60;
/** The most a request waits for its sweep. Unfinished rows stay queued for a later request. */
export const CLEANUP_BUDGET_MS = 2000;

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

/** `pending`: claimed rows still running when the budget ran out (retried after the lease). */
export type CleanupResult = { removed: number; failed: number; pending: number };

type CleanupRow = { id: string; bucket: string; key: string; attempts: number };

const TIMED_OUT = Symbol("timed out");

/** Resolves to the promise's value, or TIMED_OUT at `deadline` (ms since epoch). */
function beforeDeadline<T>(
  promise: PromiseLike<T>,
  deadline: number,
): Promise<T | typeof TIMED_OUT> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<typeof TIMED_OUT>((resolve) => {
    timer = setTimeout(() => resolve(TIMED_OUT), Math.max(0, deadline - Date.now()));
  });
  return Promise.race([Promise.resolve(promise), timeout]).finally(() => clearTimeout(timer));
}

/**
 * Claims up to `limit` of the oldest queued deletes still under the attempt cap and
 * retries them in parallel, waiting at most `budgetMs`. Never throws; returns what
 * happened (for tests and logs).
 */
export async function retryStorageCleanup(
  db: ServiceClient,
  {
    limit = CLEANUP_BATCH_SIZE,
    maxAttempts = CLEANUP_MAX_ATTEMPTS,
    leaseSeconds = CLEANUP_LEASE_SECONDS,
    budgetMs = CLEANUP_BUDGET_MS,
  } = {},
): Promise<CleanupResult> {
  const result: CleanupResult = { removed: 0, failed: 0, pending: 0 };
  const deadline = Date.now() + budgetMs;
  try {
    const claimed = await beforeDeadline(
      db.rpc("claim_storage_cleanup", {
        p_limit: limit,
        p_max_attempts: maxAttempts,
        p_lease_seconds: leaseSeconds,
      }),
      deadline,
    );
    if (claimed === TIMED_OUT) {
      console.error("Storage cleanup claim timed out");
      return result;
    }
    if (claimed.error) throw claimed.error;

    const rows: CleanupRow[] = Array.isArray(claimed.data) ? claimed.data : [];
    const outcomes = await Promise.all(
      rows.map((row) =>
        beforeDeadline(
          retryOne(db, row).catch(() => false),
          deadline,
        ),
      ),
    );
    for (const outcome of outcomes) {
      if (outcome === TIMED_OUT) result.pending += 1;
      else if (outcome) result.removed += 1;
      else result.failed += 1;
    }
  } catch (error) {
    console.error("Storage cleanup retry failed", { error: cleanupErrorLabel(error) });
  }
  return result;
}

/**
 * One claimed row (its attempt is already counted): delete the file, then the row; on
 * failure, keep the row with the error. True if the file was deleted.
 */
async function retryOne(db: ServiceClient, row: CleanupRow): Promise<boolean> {
  try {
    const { error } = await db.storage.from(row.bucket).remove([row.key]);
    if (error) throw error;
  } catch (error) {
    const { error: updateError } = await db
      .from(TABLE)
      .update({ last_error: cleanupErrorLabel(error) })
      .eq("id", row.id);
    if (updateError) {
      console.error("Storage cleanup error not recorded", {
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
