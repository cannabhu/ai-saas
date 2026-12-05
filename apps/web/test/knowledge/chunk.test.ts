// @vitest-environment node
import { describe, expect, it } from "vitest";
import { CHUNK_MAX_CHARS, CHUNK_OVERLAP_CHARS, chunkText } from "../../lib/knowledge/chunk";

const words = (n: number, prefix = "w") => Array.from({ length: n }, (_, i) => `${prefix}${i}`);
const sentence = (i: number) => `Sentence number ${i} explains one thing about our product.`;

describe("chunkText", () => {
  it("uses about 800 tokens with about 100 of overlap (4 characters a token)", () => {
    expect(CHUNK_MAX_CHARS).toBe(3_200);
    expect(CHUNK_OVERLAP_CHARS).toBe(400);
  });

  it("returns nothing for empty or blank text", () => {
    expect(chunkText("")).toEqual([]);
    expect(chunkText(" \n\n \t ")).toEqual([]);
  });

  it("keeps one short paragraph as one chunk", () => {
    expect(chunkText("  We ship worldwide.  ")).toEqual(["We ship worldwide."]);
  });

  it("packs short paragraphs together, keeping paragraph breaks", () => {
    expect(chunkText("First.\r\n\r\nSecond.\n\n\n  Third.")).toEqual([
      "First.\n\nSecond.\n\nThird.",
    ]);
  });

  it("starts a new chunk at a paragraph boundary when the next one doesn't fit", () => {
    const a = "a".repeat(60);
    const b = "b".repeat(60);
    const chunks = chunkText(`${a}\n\n${b}`, { maxChars: 100, overlapChars: 0 });
    expect(chunks).toEqual([a, b]);
  });

  it("splits a very long paragraph on sentences, every chunk within the limit", () => {
    const paragraph = Array.from({ length: 200 }, (_, i) => sentence(i)).join(" ");
    const chunks = chunkText(paragraph);
    expect(chunks.length).toBeGreaterThan(2);
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(CHUNK_MAX_CHARS);
    // Every sentence survives, and chunks end at sentence boundaries.
    const joined = chunks.join(" ");
    for (let i = 0; i < 200; i += 1) expect(joined).toContain(sentence(i));
    for (const chunk of chunks) expect(chunk.endsWith(".")).toBe(true);
  });

  it("splits a long paragraph with no punctuation on words", () => {
    const list = words(2_000);
    const chunks = chunkText(list.join(" "), { maxChars: 500, overlapChars: 50 });
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(500);
      for (const word of chunk.split(" ")) expect(list).toContain(word); // no word is cut
    }
    expect(new Set(chunks.join(" ").split(" "))).toEqual(new Set(list));
  });

  it("cuts a single word longer than a chunk", () => {
    const chunks = chunkText("x".repeat(250), { maxChars: 100, overlapChars: 0 });
    expect(chunks).toEqual(["x".repeat(100), "x".repeat(100), "x".repeat(50)]);
  });

  it("overlaps consecutive chunks by up to overlapChars, from a word boundary", () => {
    const text = Array.from({ length: 60 }, (_, i) => sentence(i)).join(" ");
    const chunks = chunkText(text, { maxChars: 600, overlapChars: 120 });
    expect(chunks.length).toBeGreaterThan(3);
    for (let i = 1; i < chunks.length; i += 1) {
      const previous = chunks[i - 1] as string;
      const current = chunks[i] as string;
      // The new chunk begins with the end of the previous one.
      let shared = 0;
      for (let n = Math.min(120, previous.length); n > 0; n -= 1) {
        if (current.startsWith(previous.slice(-n))) {
          shared = n;
          break;
        }
      }
      expect(shared, `chunk ${i}`).toBeGreaterThan(0);
      expect(shared).toBeLessThanOrEqual(120);
      expect(current.length).toBeLessThanOrEqual(600);
    }
  });

  it("has no overlap when overlapChars is 0", () => {
    const text = Array.from({ length: 30 }, (_, i) => sentence(i)).join(" ");
    const chunks = chunkText(text, { maxChars: 300, overlapChars: 0 });
    expect(chunks.join(" ")).toBe(text);
  });

  it("is pure: the same input gives the same chunks", () => {
    const text = Array.from({ length: 100 }, (_, i) => sentence(i)).join("\n\n");
    expect(chunkText(text)).toEqual(chunkText(text));
  });

  it("rejects bad options", () => {
    expect(() => chunkText("a", { maxChars: 0 })).toThrow(RangeError);
    expect(() => chunkText("a", { maxChars: 100, overlapChars: 100 })).toThrow(RangeError);
    expect(() => chunkText("a", { maxChars: 100, overlapChars: -1 })).toThrow(RangeError);
  });
});
