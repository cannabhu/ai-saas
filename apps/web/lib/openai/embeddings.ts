import "server-only";
import { getOpenAI } from "./client";
import { EmbeddingError } from "./errors";

/** The embedding model (docs/project.md §3). Its vectors fit `vector(1536)`. */
export const EMBEDDING_MODEL = "text-embedding-3-small";

/** Must match `knowledge_chunks.embedding vector(1536)` and `match_chunks`. */
export const EMBEDDING_DIMENSIONS = 1536;

/**
 * Inputs per embeddings request. The API allows 2,048 inputs and 300,000 tokens
 * per request; 100 chunks stays well under the token cap.
 */
export const EMBEDDING_BATCH_SIZE = 100;

/**
 * Embeds texts in order, in batches of EMBEDDING_BATCH_SIZE (one request per batch,
 * one after another). Throws EmbeddingError if a text is empty or OpenAI returns
 * the wrong number of vectors or a vector that isn't 1536 long.
 */
export async function embedTexts(texts: readonly string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  if (texts.some((text) => text.trim() === "")) {
    throw new EmbeddingError("Cannot embed an empty text.");
  }

  const openai = getOpenAI();
  const vectors: number[][] = [];
  for (let start = 0; start < texts.length; start += EMBEDDING_BATCH_SIZE) {
    const batch = texts.slice(start, start + EMBEDDING_BATCH_SIZE);
    const response = await openai.embeddings.create({
      model: EMBEDDING_MODEL,
      input: batch,
      encoding_format: "float",
    });

    if (response.data.length !== batch.length) {
      throw new EmbeddingError(`Expected ${batch.length} embeddings, got ${response.data.length}.`);
    }
    // The API returns an index per input; don't rely on response order.
    const ordered = [...response.data].sort((a, b) => a.index - b.index);
    for (const item of ordered) {
      if (item.embedding.length !== EMBEDDING_DIMENSIONS) {
        throw new EmbeddingError(
          `Expected ${EMBEDDING_DIMENSIONS} dimensions, got ${item.embedding.length}.`,
        );
      }
      vectors.push(item.embedding);
    }
  }
  return vectors;
}

/** Embeds one text (e.g. a visitor's question). */
export async function embedText(text: string): Promise<number[]> {
  const [vector] = await embedTexts([text]);
  if (!vector) throw new EmbeddingError("No embedding returned.");
  return vector;
}
