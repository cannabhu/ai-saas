/**
 * The host page's origin from the panel URL's `?origin=` (set by the loader).
 * Only an http(s) URL is accepted, normalized to its origin; anything else is null.
 */
export function parseParentOrigin(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.origin;
  } catch {
    return null;
  }
}
