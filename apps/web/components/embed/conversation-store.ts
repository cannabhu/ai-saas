export const CONVERSATION_STORAGE_PREFIX = "askwell:conversation:";

const memory = new Map<string, string>();

function storageKey(publicKey: string, visitorId: string): string {
  return `${CONVERSATION_STORAGE_PREFIX}${publicKey}:${visitorId}`;
}

type GetStorage = () => Storage;
const defaultStorage: GetStorage = () => window.localStorage;

/**
 * The visitor's current conversation with one project, kept in the iframe's
 * localStorage so it survives reloads. Falls back to memory when storage
 * throws (Safari private mode, blocked third-party storage).
 */
export function loadConversationId(
  publicKey: string,
  visitorId: string,
  getStorage: GetStorage = defaultStorage,
): string | undefined {
  const k = storageKey(publicKey, visitorId);
  try {
    return getStorage().getItem(k) ?? memory.get(k) ?? undefined;
  } catch {
    return memory.get(k);
  }
}

export function saveConversationId(
  publicKey: string,
  visitorId: string,
  conversationId: string,
  getStorage: GetStorage = defaultStorage,
): void {
  const k = storageKey(publicKey, visitorId);
  memory.set(k, conversationId);
  try {
    getStorage().setItem(k, conversationId);
  } catch {
    // memory copy is enough for this page load
  }
}

/** Test helper. */
export function resetConversationMemory(): void {
  memory.clear();
}
