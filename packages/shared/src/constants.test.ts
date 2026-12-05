import { describe, expect, it } from "vitest";
import {
  KNOWLEDGE_FILE_TYPES,
  MAX_KNOWLEDGE_FILE_BYTES,
  MAX_MESSAGE_LENGTH,
  PUBLIC_KEY_PREFIX,
  knowledgeFileTypeOf,
} from "./index";

describe("constants", () => {
  it("match project.md", () => {
    expect(MAX_KNOWLEDGE_FILE_BYTES).toBe(10 * 1024 * 1024);
    expect(MAX_MESSAGE_LENGTH).toBe(1000);
    expect(PUBLIC_KEY_PREFIX).toBe("pk_");
    expect(KNOWLEDGE_FILE_TYPES).toEqual({
      pdf: "application/pdf",
      md: "text/markdown",
      txt: "text/plain",
    });
  });
});

describe("knowledgeFileTypeOf", () => {
  it("reads allowed extensions, any case", () => {
    expect(knowledgeFileTypeOf("guide.pdf")).toBe("pdf");
    expect(knowledgeFileTypeOf("README.MD")).toBe("md");
    expect(knowledgeFileTypeOf("notes.v2.txt")).toBe("txt");
  });

  it("refuses other or missing extensions", () => {
    expect(knowledgeFileTypeOf("image.png")).toBeNull();
    expect(knowledgeFileTypeOf("pdf")).toBeNull();
    expect(knowledgeFileTypeOf(".pdf")).toBeNull();
    expect(knowledgeFileTypeOf("file.")).toBeNull();
    expect(knowledgeFileTypeOf("evil.pdf.exe")).toBeNull();
    expect(knowledgeFileTypeOf("proto.toString")).toBeNull();
  });
});
