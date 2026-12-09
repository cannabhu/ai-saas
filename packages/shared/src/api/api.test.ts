import { describe, expect, expectTypeOf, it } from "vitest";
import type { z } from "zod";
import type { GetPostHogConfigResponse } from "./index";
import {
  MAX_KNOWLEDGE_FILE_BYTES,
  MAX_MESSAGE_LENGTH,
  conversationIdParamsSchema,
  createProjectInputSchema,
  createTextKnowledgeInputSchema,
  createUploadUrlInputSchema,
  finalizeKnowledgeInputSchema,
  getWidgetConfigInputSchema,
  knowledgeIdParamsSchema,
  projectIdParamsSchema,
  updateProjectInputSchema,
  updateWidgetConfigInputSchema,
  widgetChatInputSchema,
} from "../index";

const KEY = "pk_a1B2c3D4e5F6g7H8";
const UUID = "3f1c2b6e-8a4d-4c1e-9b7a-2d5e6f708192";
const VISITOR = "b7d1f0aa-2c3e-4f50-8a61-7b8c9d0e1f23";

const cases: { name: string; schema: z.ZodType; valid: unknown; invalid: unknown[] }[] = [
  {
    name: "GET /api/widget/config",
    schema: getWidgetConfigInputSchema,
    valid: { key: KEY },
    invalid: [{ key: "sk_a1B2c3D4e5F6g7H8" }, { key: "pk_" }, { key: `${KEY}<script>` }, {}],
  },
  {
    name: "POST /api/widget/chat",
    schema: widgetChatInputSchema,
    valid: {
      key: KEY,
      visitorId: VISITOR,
      conversationId: UUID,
      message: "Do you ship to Canada?",
    },
    invalid: [
      { key: KEY, visitorId: VISITOR, message: "x".repeat(MAX_MESSAGE_LENGTH + 1) },
      { key: KEY, visitorId: VISITOR, message: "   " },
      { key: "bad", visitorId: VISITOR, message: "hi" },
      { key: KEY, visitorId: "a b", message: "hi" },
      { key: KEY, visitorId: VISITOR, conversationId: "1", message: "hi" },
      { key: KEY, visitorId: VISITOR, message: "hi", clientMessageId: "not-a-uuid" },
      { key: KEY, visitorId: VISITOR, message: "hi", clientMessageId: 42 },
    ],
  },
  {
    name: "POST /api/projects",
    schema: createProjectInputSchema,
    valid: { name: "Acme docs" },
    invalid: [{ name: "" }, { name: "x".repeat(101) }, { name: "ok", ownerId: "user_1" }],
  },
  {
    name: "PATCH /api/projects/:id (params)",
    schema: projectIdParamsSchema,
    valid: { id: UUID },
    invalid: [{ id: "not-a-uuid" }],
  },
  {
    name: "PATCH /api/projects/:id (body)",
    schema: updateProjectInputSchema,
    valid: { name: "Renamed" },
    invalid: [{ name: "  " }, { publicKey: KEY }],
  },
  {
    name: "POST /api/projects/:id/knowledge",
    schema: createTextKnowledgeInputSchema,
    valid: { title: "Shipping", content: "We ship worldwide in 5 days." },
    invalid: [
      { title: "Shipping", content: "" },
      { title: "", content: "text" },
    ],
  },
  {
    name: "POST /api/projects/:id/knowledge/upload-url",
    schema: createUploadUrlInputSchema,
    valid: { fileName: "handbook.pdf", fileSize: 2_000_000 },
    invalid: [
      { fileName: "handbook.pdf", fileSize: MAX_KNOWLEDGE_FILE_BYTES + 1 },
      { fileName: "handbook.pdf", fileSize: 0 },
      { fileName: "handbook.pdf", fileSize: 1.5 },
      { fileName: "photo.png", fileSize: 100 },
    ],
  },
  {
    name: "POST /api/projects/:id/knowledge/finalize",
    schema: finalizeKnowledgeInputSchema,
    valid: { sourceId: UUID },
    invalid: [{ sourceId: "abc" }, {}],
  },
  {
    name: "DELETE /api/knowledge/:id",
    schema: knowledgeIdParamsSchema,
    valid: { id: UUID },
    invalid: [{ id: "../etc" }],
  },
  {
    name: "GET /api/conversations/:id",
    schema: conversationIdParamsSchema,
    valid: { id: UUID },
    invalid: [{ id: 42 }],
  },
  {
    name: "PATCH /api/projects/:id/config",
    schema: updateWidgetConfigInputSchema,
    valid: { buttonColor: "#123abc", position: "top-right" },
    invalid: [{}, { buttonColor: "blue" }, { showBadge: "no" }, { plan: "pro" }],
  },
];

describe.each(cases)("$name", ({ schema, valid, invalid }) => {
  it("accepts a valid example", () => {
    expect(schema.safeParse(valid).success).toBe(true);
  });

  it.each(invalid.map((value) => [value]))("rejects %j", (value) => {
    expect(schema.safeParse(value).success).toBe(false);
  });
});

describe("POST /api/widget/chat clientMessageId", () => {
  const base = { key: KEY, visitorId: VISITOR, message: "hi" };

  it("accepts a UUID and keeps it", () => {
    const parsed = widgetChatInputSchema.parse({ ...base, clientMessageId: UUID });
    expect(parsed.clientMessageId).toBe(UUID);
  });

  it("still accepts a request without one (older embed builds)", () => {
    const parsed = widgetChatInputSchema.parse(base);
    expect(parsed.clientMessageId).toBeUndefined();
  });

  it("rejects a bad one", () => {
    expect(widgetChatInputSchema.safeParse({ ...base, clientMessageId: "abc" }).success).toBe(
      false,
    );
  });
});

describe("trimming", () => {
  it("trims the chat message before checking length", () => {
    const parsed = widgetChatInputSchema.parse({ key: KEY, visitorId: VISITOR, message: "  hi  " });
    expect(parsed.message).toBe("hi");
  });
});

describe("GetPostHogConfigResponse", () => {
  it("is the key and host, or null when PostHog isn't set up", () => {
    expectTypeOf<GetPostHogConfigResponse>().toEqualTypeOf<{
      config: { key: string; host: string } | null;
    }>();
    const off: GetPostHogConfigResponse = { config: null };
    expect(off.config).toBeNull();
  });
});
