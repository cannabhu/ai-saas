import { describe, expect, it } from "vitest";
import { PREVIEW_LENGTH, toPreview } from "../../lib/conversations/preview";

describe("toPreview", () => {
  it("keeps a short message as is, trimmed with whitespace collapsed", () => {
    expect(toPreview("  Hello,\n\n  where is   my order?  ")).toBe("Hello, where is my order?");
  });

  it("keeps a message of exactly the preview length whole", () => {
    const text = "a".repeat(PREVIEW_LENGTH);
    expect(toPreview(text)).toBe(text);
  });

  it("cuts a long message at a word boundary near the limit and adds an ellipsis", () => {
    const text = `${"word ".repeat(40)}end`;
    const preview = toPreview(text);
    expect(preview.endsWith("word…")).toBe(true);
    expect(Array.from(preview).length).toBeLessThanOrEqual(PREVIEW_LENGTH + 1);
  });

  it("hard-cuts when there is no space near the limit", () => {
    const preview = toPreview("x".repeat(300));
    expect(preview).toBe(`${"x".repeat(PREVIEW_LENGTH)}…`);
  });

  it("never splits an emoji", () => {
    const preview = toPreview("😀".repeat(200));
    expect(preview).toBe(`${"😀".repeat(PREVIEW_LENGTH)}…`);
  });

  it("returns an empty string for an empty message", () => {
    expect(toPreview("   ")).toBe("");
  });
});
