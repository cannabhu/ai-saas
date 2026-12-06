/** About how long a conversation's preview is, in characters. */
export const PREVIEW_LENGTH = 120;

/**
 * The start of a message for the conversation list: whitespace collapsed, trimmed,
 * and cut to `PREVIEW_LENGTH` characters with "…" when longer. Cuts at a word
 * boundary when one is near, and never splits an emoji or other astral character.
 * Plain text: the page renders it as text, never HTML.
 */
export function toPreview(body: string, length = PREVIEW_LENGTH): string {
  const text = body.replace(/\s+/g, " ").trim();
  const chars = Array.from(text);
  if (chars.length <= length) return text;

  const cut = chars.slice(0, length).join("");
  const space = cut.lastIndexOf(" ");
  // Keep the word boundary only if it doesn't throw away much of the preview.
  const head = space >= length * 0.75 ? cut.slice(0, space) : cut;
  return `${head.trimEnd()}…`;
}
