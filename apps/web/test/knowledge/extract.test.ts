// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { makePdf } from "./pdf";

vi.mock("server-only", () => ({}));
const { ExtractionError, extractText } = await import("../../lib/knowledge/extract");

const bytes = (s: string) => new TextEncoder().encode(s);

async function failure(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ExtractionError);
  return error as InstanceType<typeof ExtractionError>;
}

describe("extractText", () => {
  it("keeps pasted text as-is, normalizing line endings", async () => {
    expect(await extractText("text", "  Line one\r\nLine two  ")).toBe("Line one\nLine two");
  });

  it("decodes md and txt as UTF-8, without a BOM", async () => {
    expect(await extractText("md", bytes("\uFEFF# Hours\n\nOpen 9–5, café closed Sunday."))).toBe(
      "# Hours\n\nOpen 9–5, café closed Sunday.",
    );
    expect(await extractText("txt", bytes("Returns within 30 days."))).toBe(
      "Returns within 30 days.",
    );
  });

  it("reads a PDF's text layer", async () => {
    const text = await extractText("pdf", makePdf("We ship to 40 countries (EU and US)."));
    expect(text).toContain("We ship to 40 countries (EU and US).");
  });

  it("fails a PDF with no text layer (a scan) with a clear reason", async () => {
    const error = await failure(extractText("pdf", makePdf()));
    expect(error.reason).toBe("no_pdf_text");
    expect(error.message).toMatch(/no text layer/);
  });

  it("fails bytes that aren't a PDF", async () => {
    const error = await failure(extractText("pdf", bytes("not a pdf at all")));
    expect(error.reason).toBe("unreadable_pdf");
  });

  it("fails empty text and empty files", async () => {
    expect((await failure(extractText("text", "   \n "))).reason).toBe("empty_text");
    expect((await failure(extractText("txt", bytes("\uFEFF  \n")))).reason).toBe("empty_text");
    expect((await failure(extractText("md", new Uint8Array()))).reason).toBe("empty_text");
  });

  it("fails the wrong kind of input", async () => {
    expect((await failure(extractText("text", bytes("x")))).reason).toBe("wrong_input");
    expect((await failure(extractText("pdf", "x"))).reason).toBe("wrong_input");
  });
});
