/**
 * The fetch both Supabase clients use. Next.js memoizes identical GET fetches
 * during one server render and shares the result, so a read repeated after a
 * write (e.g. ensureAccount's read after its insert) would get the stale first
 * answer. Database reads must never be shared, so every request:
 *   - carries an AbortController signal (Next's documented opt-out of memoization;
 *     a caller's own signal is kept, which opts out too), and
 *   - uses `cache: "no-store"` (never stored in Next's data cache).
 *
 * `globalThis.fetch` is read per call, so Next's patched fetch is what runs.
 */
export const uncachedFetch: typeof fetch = (input, init) =>
  globalThis.fetch(input, {
    ...init,
    cache: "no-store",
    signal: init?.signal ?? new AbortController().signal,
  });
