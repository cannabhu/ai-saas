// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makePdf } from "./pdf";

const embedTexts = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("../../lib/openai", () => ({ EMBEDDING_BATCH_SIZE: 100, embedTexts }));
vi.mock("../../lib/supabase", () => ({
  createServiceClient: () => {
    throw new Error("tests pass their own db");
  },
}));

const { processSource, KNOWLEDGE_BUCKET } = await import("../../lib/knowledge/process-source");
const { CHUNK_MAX_CHARS } = await import("../../lib/knowledge/chunk");

const PROJECT = "11111111-1111-4111-8111-111111111111";
const SOURCE = "22222222-2222-4222-8222-222222222222";
const SECRET_TEXT = "The vault code is 4417 and nobody may log it.";

type Source = {
  id: string;
  project_id: string;
  type: string;
  storage_key: string | null;
  status: string;
};
type Chunk = { project_id: string; source_id: string; content: string; embedding: string };

/** A stateful fake of the service client: knowledge_sources, knowledge_chunks and Storage. */
function fakeDb(source: Source | null, files: Record<string, Uint8Array> = {}) {
  const state = {
    source,
    chunks: [] as Chunk[],
    inserts: 0,
    failInsertOn: 0, // fail the Nth insert (1-based); 0 = never
    failStatusUpdate: false,
    downloads: [] as string[],
  };
  const err = (code: string) => ({
    code,
    message: `${code} (Failing row contains ${SECRET_TEXT})`,
  });

  const db = {
    from(table: string) {
      if (table === "knowledge_sources") {
        return {
          select: () => ({
            eq: (_c: string, id: string) => ({
              maybeSingle: async () => ({
                data: state.source?.id === id ? { ...state.source } : null,
                error: null,
              }),
            }),
          }),
          update: (patch: { status: string }) => ({
            eq: async (_c: string, id: string) => {
              if (state.failStatusUpdate) return { error: err("57014") };
              if (state.source?.id === id) state.source = { ...state.source, ...patch };
              return { error: null };
            },
          }),
        };
      }
      return {
        select: () => ({
          eq: async (_c: string, id: string) => ({
            count: state.chunks.filter((c) => c.source_id === id).length,
            error: null,
          }),
        }),
        delete: () => ({
          eq: async (_c: string, id: string) => {
            state.chunks = state.chunks.filter((c) => c.source_id !== id);
            return { error: null };
          },
        }),
        insert: async (rows: Chunk[]) => {
          state.inserts += 1;
          if (state.inserts === state.failInsertOn) return { error: err("23503") };
          state.chunks.push(...rows);
          return { error: null };
        },
      };
    },
    storage: {
      from: (bucket: string) => ({
        download: async (key: string) => {
          state.downloads.push(`${bucket}/${key}`);
          const file = files[key];
          return file
            ? { data: new Blob([file.slice().buffer as ArrayBuffer]), error: null }
            : {
                data: null,
                error: Object.assign(new Error("Object not found"), { statusCode: "404" }),
              };
        },
      }),
    },
  };
  return { db: db as never, state };
}

const textSource = (status = "processing"): Source => ({
  id: SOURCE,
  project_id: PROJECT,
  type: "text",
  storage_key: null,
  status,
});
const fileSource = (type: string, key = `${PROJECT}/${SOURCE}/file.${type}`): Source => ({
  id: SOURCE,
  project_id: PROJECT,
  type,
  storage_key: key,
  status: "processing",
});

const longText = (sentences: number) =>
  Array.from(
    { length: sentences },
    (_, i) => `Fact ${i}: our support team answers within one day.`,
  ).join(" ");

let logged: unknown[][];
beforeEach(() => {
  embedTexts.mockReset();
  embedTexts.mockImplementation(async (texts: string[]) => texts.map(() => [0.1, 0.2]));
  logged = [];
  vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    logged.push(args);
  });
});
afterEach(() => vi.restoreAllMocks());

describe("processSource: success", () => {
  it("turns a text source into embedded chunks and marks it ready", async () => {
    const { db, state } = fakeDb(textSource());
    const result = await processSource(SOURCE, {
      text: "We ship worldwide.\n\nReturns: 30 days.",
      db,
    });

    expect(result).toEqual({ status: "ready", chunks: 1 });
    expect(state.source?.status).toBe("ready");
    expect(state.chunks).toEqual([
      {
        project_id: PROJECT,
        source_id: SOURCE,
        content: "We ship worldwide.\n\nReturns: 30 days.",
        embedding: "[0.1,0.2]",
      },
    ]);
    expect(state.downloads).toEqual([]);
  });

  it("downloads a file source from the knowledge bucket", async () => {
    const key = `${PROJECT}/${SOURCE}/faq.md`;
    const { db, state } = fakeDb(fileSource("md", key), {
      [key]: new TextEncoder().encode("# FAQ\n\nWe open at 9."),
    });
    expect(await processSource(SOURCE, { db })).toEqual({ status: "ready", chunks: 1 });
    expect(state.downloads).toEqual([`${KNOWLEDGE_BUCKET}/${key}`]);
    expect(state.chunks[0]?.content).toBe("# FAQ\n\nWe open at 9.");
  });

  it("processes a PDF with a text layer", async () => {
    const key = `${PROJECT}/${SOURCE}/handbook.pdf`;
    const { db, state } = fakeDb(fileSource("pdf", key), {
      [key]: makePdf("Refunds take 5 days."),
    });
    expect((await processSource(SOURCE, { db })).status).toBe("ready");
    expect(state.chunks[0]?.content).toContain("Refunds take 5 days.");
  });

  it("embeds and inserts in batches of 100", async () => {
    const { db, state } = fakeDb(textSource());
    const text = longText(7_000); // well over 100 chunks
    const result = await processSource(SOURCE, { text, db });

    expect(result.status).toBe("ready");
    const sizes = embedTexts.mock.calls.map(([texts]) => (texts as string[]).length);
    expect(sizes.length).toBeGreaterThan(1);
    expect(sizes.slice(0, -1).every((n) => n === 100)).toBe(true);
    expect(state.inserts).toBe(sizes.length);
    expect(state.chunks).toHaveLength(sizes.reduce((a, b) => a + b, 0));
    for (const chunk of state.chunks)
      expect(chunk.content.length).toBeLessThanOrEqual(CHUNK_MAX_CHARS);
  });

  it("is idempotent: a retry replaces the chunks instead of adding more", async () => {
    const { db, state } = fakeDb(textSource());
    await processSource(SOURCE, { text: "One fact.", db });
    state.source = { ...(state.source as Source), status: "processing" };
    await processSource(SOURCE, { text: "One fact.", db });
    expect(state.chunks).toHaveLength(1);
  });

  it("does nothing for a source that's already ready", async () => {
    const { db, state } = fakeDb(textSource());
    await processSource(SOURCE, { text: "One fact.", db });
    embedTexts.mockClear();
    expect(await processSource(SOURCE, { text: "One fact.", db })).toEqual({
      status: "ready",
      chunks: 1,
    });
    expect(embedTexts).not.toHaveBeenCalled();
    expect(state.chunks).toHaveLength(1);
  });

  it("retries a failed source", async () => {
    const { db, state } = fakeDb(textSource("failed"));
    expect((await processSource(SOURCE, { text: "One fact.", db })).status).toBe("ready");
    expect(state.source?.status).toBe("ready");
  });
});

describe("processSource: failure", () => {
  it("marks a scanned PDF (no text layer) failed, with no chunks", async () => {
    const key = `${PROJECT}/${SOURCE}/scan.pdf`;
    const { db, state } = fakeDb(fileSource("pdf", key), { [key]: makePdf() });
    expect(await processSource(SOURCE, { db })).toEqual({
      status: "failed",
      reason: "no_pdf_text",
    });
    expect(state.source?.status).toBe("failed");
    expect(state.chunks).toEqual([]);
    expect(embedTexts).not.toHaveBeenCalled();
  });

  it("marks an empty file failed", async () => {
    const key = `${PROJECT}/${SOURCE}/empty.txt`;
    const { db, state } = fakeDb(fileSource("txt", key), { [key]: new Uint8Array() });
    expect(await processSource(SOURCE, { db })).toEqual({ status: "failed", reason: "empty_text" });
    expect(state.source?.status).toBe("failed");
  });

  it("marks a missing file failed", async () => {
    const { db, state } = fakeDb(fileSource("txt"));
    expect(await processSource(SOURCE, { db })).toEqual({
      status: "failed",
      reason: "file_missing",
    });
    expect(state.source?.status).toBe("failed");
  });

  it("fails a text source when the text isn't passed", async () => {
    const { db, state } = fakeDb(textSource());
    expect(await processSource(SOURCE, { db })).toEqual({
      status: "failed",
      reason: "missing_text",
    });
    expect(state.source?.status).toBe("failed");
  });

  it("deletes partial chunks when a later batch fails to embed", async () => {
    const { db, state } = fakeDb(textSource());
    let calls = 0;
    embedTexts.mockImplementation(async (texts: string[]) => {
      calls += 1;
      if (calls === 2) throw new Error("rate limited");
      return texts.map(() => [0.1]);
    });
    const result = await processSource(SOURCE, { text: longText(7_000), db });

    expect(result).toEqual({ status: "failed", reason: "embedding_failed" });
    expect(state.inserts).toBe(1); // the first batch was stored…
    expect(state.chunks).toEqual([]); // …and cleaned up
    expect(state.source?.status).toBe("failed");
  });

  it("deletes partial chunks when a later insert fails", async () => {
    const { db, state } = fakeDb(textSource());
    state.failInsertOn = 2;
    const result = await processSource(SOURCE, { text: longText(7_000), db });
    expect(result).toEqual({ status: "failed", reason: "database_failed" });
    expect(state.chunks).toEqual([]);
    expect(state.source?.status).toBe("failed");
  });

  it("leaves an unknown source alone", async () => {
    const { db } = fakeDb(null);
    expect(await processSource(SOURCE, { text: "x", db })).toEqual({
      status: "failed",
      reason: "not_found",
    });
  });

  it("refuses a source that is still uploading, without changing it", async () => {
    const { db, state } = fakeDb({ ...fileSource("pdf"), status: "uploading" });
    expect(await processSource(SOURCE, { db })).toEqual({
      status: "failed",
      reason: "not_claimed",
    });
    expect(state.source?.status).toBe("uploading");
    expect(state.downloads).toEqual([]);
  });

  it("never throws, even if the cleanup fails", async () => {
    const broken = fakeDb(textSource());
    broken.state.failStatusUpdate = true;
    embedTexts.mockRejectedValue(new Error("down"));
    await expect(processSource(SOURCE, { text: "One fact.", db: broken.db })).resolves.toEqual({
      status: "failed",
      reason: "embedding_failed",
    });
  });

  it("never logs document text, even from database errors", async () => {
    const { db, state } = fakeDb(textSource());
    state.failInsertOn = 1;
    await processSource(SOURCE, { text: SECRET_TEXT, db });
    expect(logged.length).toBeGreaterThan(0);
    const output = JSON.stringify(logged);
    expect(output).not.toContain("vault code");
    expect(output).toContain(SOURCE);
    expect(output).toContain("database_failed");
  });
});
