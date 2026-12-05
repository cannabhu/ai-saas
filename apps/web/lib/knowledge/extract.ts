import "server-only";
import { extractText as extractPdfText, getDocumentProxy } from "unpdf";
import type { KnowledgeSourceType } from "@askwell/shared";

/** Why a source has no usable text. Safe to show the owner and to log (no document text). */
export type ExtractionFailure = "empty_text" | "no_pdf_text" | "unreadable_pdf" | "wrong_input";

export class ExtractionError extends Error {
  constructor(
    readonly reason: ExtractionFailure,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "ExtractionError";
  }
}

const BOM = String.fromCharCode(0xfeff);
const NUL = String.fromCharCode(0);

/** Line endings to \n, no BOM, no NUL bytes, outer whitespace trimmed. */
function clean(text: string): string {
  const withoutBom = text.startsWith(BOM) ? text.slice(1) : text;
  return withoutBom.replaceAll(NUL, "").replace(/\r\n?/g, "\n").trim();
}

async function pdfText(bytes: Uint8Array): Promise<string> {
  let text: string;
  try {
    // pdf.js may detach the buffer it's given, so pass a copy.
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    ({ text } = await extractPdfText(pdf, { mergePages: true }));
  } catch (error) {
    throw new ExtractionError("unreadable_pdf", "This PDF couldn't be read.", { cause: error });
  }
  const cleaned = clean(text);
  if (!cleaned) {
    throw new ExtractionError(
      "no_pdf_text",
      "This PDF has no text layer (it may be a scanned image). Upload a PDF with selectable text.",
    );
  }
  return cleaned;
}

/**
 * The plain text of a knowledge source:
 * - `text` (pasted): the string as-is (cleaned);
 * - `md`, `txt`: the bytes decoded as UTF-8;
 * - `pdf`: the text layer, via unpdf.
 * Throws ExtractionError when there is no text, with a reason the owner can act on.
 */
export async function extractText(
  type: KnowledgeSourceType,
  content: Uint8Array | string,
): Promise<string> {
  if (type === "text") {
    if (typeof content !== "string") {
      throw new ExtractionError("wrong_input", "Pasted text must be a string.");
    }
    const cleaned = clean(content);
    if (!cleaned) throw new ExtractionError("empty_text", "This text is empty.");
    return cleaned;
  }

  if (typeof content === "string") {
    throw new ExtractionError("wrong_input", "A file must be given as bytes.");
  }
  if (type === "pdf") return pdfText(content);

  const cleaned = clean(new TextDecoder("utf-8").decode(content));
  if (!cleaned) throw new ExtractionError("empty_text", "This file has no text.");
  return cleaned;
}
