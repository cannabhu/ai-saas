// Fixed limits and formats that apply to every plan.

/** Largest knowledge file accepted, in bytes (10 MB). The Storage bucket enforces the same limit. */
export const MAX_KNOWLEDGE_FILE_BYTES = 10 * 1024 * 1024;

/** Longest visitor message accepted by the widget chat, in characters. */
export const MAX_MESSAGE_LENGTH = 1_000;

/** Longest pasted knowledge text accepted, in characters. */
export const MAX_KNOWLEDGE_TEXT_LENGTH = 100_000;

/** File types accepted as knowledge, with their MIME types. Pasted text is type `text`. */
export const KNOWLEDGE_FILE_TYPES = {
  pdf: "application/pdf",
  md: "text/markdown",
  txt: "text/plain",
} as const;
export type KnowledgeFileType = keyof typeof KNOWLEDGE_FILE_TYPES;
export const KNOWLEDGE_FILE_EXTENSIONS = Object.keys(KNOWLEDGE_FILE_TYPES) as KnowledgeFileType[];

/** Every project's public key starts with this. */
export const PUBLIC_KEY_PREFIX = "pk_";

/** Returns the knowledge file type for a file name, from its extension, or null if not allowed. */
export function knowledgeFileTypeOf(fileName: string): KnowledgeFileType | null {
  const dot = fileName.lastIndexOf(".");
  if (dot <= 0 || dot === fileName.length - 1) return null;
  const ext = fileName.slice(dot + 1).toLowerCase();
  return Object.hasOwn(KNOWLEDGE_FILE_TYPES, ext) ? (ext as KnowledgeFileType) : null;
}
