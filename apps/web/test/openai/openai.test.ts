// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const create = vi.hoisted(() => vi.fn());
const constructed = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("openai", () => ({
  default: class {
    embeddings = { create };
    constructor(options: unknown) {
      constructed(options);
    }
  },
}));

const {
  EMBEDDING_BATCH_SIZE,
  EMBEDDING_DIMENSIONS,
  EMBEDDING_MODEL,
  EmbeddingError,
  MissingOpenAIConfigError,
  embedText,
  embedTexts,
  getChatModel,
  getOpenAI,
} = await import("../../lib/openai");

const vector = (seed: number, length = EMBEDDING_DIMENSIONS) => Array.from({ length }, () => seed);

/** Answers each request with one vector per input, valued by the input's global position. */
function answerInOrder(offsetRef = { next: 0 }) {
  create.mockImplementation(async ({ input }: { input: string[] }) => {
    const data = input.map((_, index) => ({
      object: "embedding",
      index,
      embedding: vector(offsetRef.next + index),
    }));
    offsetRef.next += input.length;
    return { data };
  });
}

beforeEach(() => {
  vi.stubEnv("OPENAI_API_KEY", "sk-test");
  vi.stubEnv("OPENAI_CHAT_MODEL", "small-chat-model");
  create.mockReset();
  constructed.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

describe("getOpenAI", () => {
  it("fails fast when OPENAI_API_KEY is missing or blank", () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    expect(() => getOpenAI()).toThrow(MissingOpenAIConfigError);
    vi.stubEnv("OPENAI_API_KEY", "   ");
    expect(() => getOpenAI()).toThrow(/OPENAI_API_KEY is not set/);
    expect(constructed).not.toHaveBeenCalled();
  });

  it("builds one client per key", () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-a");
    const first = getOpenAI();
    expect(getOpenAI()).toBe(first);
    expect(constructed).toHaveBeenCalledWith({ apiKey: "sk-a" });
    vi.stubEnv("OPENAI_API_KEY", "sk-b");
    expect(getOpenAI()).not.toBe(first);
  });

  it("never puts the key in the error message", () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    expect(() => getOpenAI()).toThrow(expect.not.objectContaining({ message: /sk-/ }));
  });
});

describe("getChatModel", () => {
  it("reads OPENAI_CHAT_MODEL", () => {
    expect(getChatModel()).toBe("small-chat-model");
  });

  it("fails fast when it's missing", () => {
    vi.stubEnv("OPENAI_CHAT_MODEL", "");
    expect(() => getChatModel()).toThrow(/OPENAI_CHAT_MODEL is not set/);
  });
});

describe("embedTexts", () => {
  it("uses text-embedding-3-small with 1536 dimensions", () => {
    expect(EMBEDDING_MODEL).toBe("text-embedding-3-small");
    expect(EMBEDDING_DIMENSIONS).toBe(1536);
  });

  it("returns [] for no texts without calling OpenAI", async () => {
    expect(await embedTexts([])).toEqual([]);
    expect(create).not.toHaveBeenCalled();
  });

  it("batches requests and keeps the input order", async () => {
    answerInOrder();
    const texts = Array.from({ length: EMBEDDING_BATCH_SIZE * 2 + 5 }, (_, i) => `chunk ${i}`);
    const vectors = await embedTexts(texts);

    expect(create).toHaveBeenCalledTimes(3);
    const sizes = create.mock.calls.map(([params]) => (params as { input: string[] }).input.length);
    expect(sizes).toEqual([EMBEDDING_BATCH_SIZE, EMBEDDING_BATCH_SIZE, 5]);
    expect(create.mock.calls[0]?.[0]).toMatchObject({
      model: "text-embedding-3-small",
      encoding_format: "float",
    });
    expect(vectors).toHaveLength(texts.length);
    expect(vectors.map((v) => v[0])).toEqual(texts.map((_, i) => i));
  });

  it("orders vectors by the API's index, not response order", async () => {
    create.mockResolvedValue({
      data: [
        { object: "embedding", index: 1, embedding: vector(1) },
        { object: "embedding", index: 0, embedding: vector(0) },
      ],
    });
    const vectors = await embedTexts(["a", "b"]);
    expect(vectors.map((v) => v[0])).toEqual([0, 1]);
  });

  it("throws if a vector isn't 1536 long", async () => {
    create.mockResolvedValue({
      data: [{ object: "embedding", index: 0, embedding: vector(0, 3072) }],
    });
    await expect(embedTexts(["a"])).rejects.toThrow(EmbeddingError);
    await expect(embedTexts(["a"])).rejects.toThrow("Expected 1536 dimensions, got 3072.");
  });

  it("throws if OpenAI returns the wrong number of vectors", async () => {
    create.mockResolvedValue({ data: [{ object: "embedding", index: 0, embedding: vector(0) }] });
    await expect(embedTexts(["a", "b"])).rejects.toThrow("Expected 2 embeddings, got 1.");
  });

  it("rejects an empty text before calling OpenAI", async () => {
    await expect(embedTexts(["ok", "  "])).rejects.toThrow(EmbeddingError);
    expect(create).not.toHaveBeenCalled();
  });

  it("fails fast without a key, before any request", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    await expect(embedTexts(["a"])).rejects.toThrow(MissingOpenAIConfigError);
    expect(create).not.toHaveBeenCalled();
  });
});

describe("embedText", () => {
  it("embeds one text", async () => {
    answerInOrder();
    const v = await embedText("What are your opening hours?");
    expect(v).toHaveLength(EMBEDDING_DIMENSIONS);
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ input: ["What are your opening hours?"] }),
    );
  });
});
