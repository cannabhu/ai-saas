/**
 * Splits text into overlapping chunks for embedding. Pure: no I/O.
 *
 * Sizes are in characters, about 4 per token for English: 3,200 characters is
 * about 800 tokens, with about 100 tokens (400 characters) of overlap. Splits on
 * paragraph boundaries, then sentence boundaries, then words; a single word
 * longer than a chunk is cut.
 */
export const CHUNK_MAX_CHARS = 3_200;
export const CHUNK_OVERLAP_CHARS = 400;

export interface ChunkOptions {
  maxChars?: number;
  overlapChars?: number;
}

type Unit = { text: string; separator: string };

/** Words packed into pieces of at most `max` characters; an over-long word is cut. */
function splitWords(text: string, max: number): string[] {
  const pieces: string[] = [];
  let current = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (word.length > max) {
      if (current) pieces.push(current);
      current = "";
      for (let i = 0; i < word.length; i += max) pieces.push(word.slice(i, i + max));
      continue;
    }
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= max) {
      current = candidate;
    } else {
      pieces.push(current);
      current = word;
    }
  }
  if (current) pieces.push(current);
  return pieces;
}

/** Paragraphs, or for a long paragraph its sentences (or words), each at most `max` long. */
function units(text: string, max: number): Unit[] {
  const result: Unit[] = [];
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  for (const paragraph of paragraphs) {
    if (paragraph.length <= max) {
      result.push({ text: paragraph, separator: "\n\n" });
      continue;
    }
    const sentences = paragraph.split(/(?<=[.!?])\s+/).filter(Boolean);
    sentences.forEach((sentence, index) => {
      const pieces = sentence.length <= max ? [sentence] : splitWords(sentence, max);
      pieces.forEach((piece, pieceIndex) => {
        result.push({ text: piece, separator: index === 0 && pieceIndex === 0 ? "\n\n" : " " });
      });
    });
  }
  return result;
}

/** The end of `chunk`, at most `max` characters, starting at a word boundary. */
function overlapTail(chunk: string, max: number): string {
  if (max <= 0) return "";
  if (chunk.length <= max) return chunk;
  const tail = chunk.slice(-max);
  const space = tail.search(/\s/);
  return (space >= 0 ? tail.slice(space) : tail).trim();
}

export function chunkText(text: string, options: ChunkOptions = {}): string[] {
  const max = options.maxChars ?? CHUNK_MAX_CHARS;
  const overlap = options.overlapChars ?? CHUNK_OVERLAP_CHARS;
  if (!Number.isInteger(max) || max <= 0)
    throw new RangeError("maxChars must be a positive integer.");
  if (!Number.isInteger(overlap) || overlap < 0 || overlap >= max) {
    throw new RangeError("overlapChars must be at least 0 and less than maxChars.");
  }

  const normalized = text.replace(/\r\n?/g, "\n").trim();
  if (!normalized) return [];

  const chunks: string[] = [];
  let current = "";
  for (const unit of units(normalized, max)) {
    const candidate = current ? `${current}${unit.separator}${unit.text}` : unit.text;
    if (candidate.length <= max) {
      current = candidate;
      continue;
    }
    chunks.push(current);
    const tail = overlapTail(current, overlap);
    current =
      tail && tail.length + unit.separator.length + unit.text.length <= max
        ? `${tail}${unit.separator}${unit.text}`
        : unit.text;
  }
  if (current) chunks.push(current);
  return chunks;
}
