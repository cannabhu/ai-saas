import { visitorIdSchema } from "@askwell/shared";

export const VISITOR_ID_STORAGE_KEY = "askwell:visitor-id";

/** 22 URL-safe random characters (128 bits): passes visitorIdSchema. */
export function newVisitorId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

let memoryId: string | null = null;

/**
 * The visitor's ID, kept in the iframe's localStorage and reused across visits.
 * If storage is unavailable or throws (Safari private mode, blocked third-party
 * storage), falls back to an ID kept in memory for this page load.
 */
export function getVisitorId(getStorage: () => Storage = () => window.localStorage): string {
  try {
    const storage = getStorage();
    const stored = storage.getItem(VISITOR_ID_STORAGE_KEY);
    if (stored && visitorIdSchema.safeParse(stored).success) return stored;
    const id = newVisitorId();
    storage.setItem(VISITOR_ID_STORAGE_KEY, id);
    return id;
  } catch {
    memoryId ??= newVisitorId();
    return memoryId;
  }
}

/** Test helper: forget the in-memory fallback. */
export function resetMemoryVisitorId(): void {
  memoryId = null;
}
