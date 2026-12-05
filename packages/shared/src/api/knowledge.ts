import { z } from "zod";
import {
  MAX_KNOWLEDGE_FILE_BYTES,
  MAX_KNOWLEDGE_TEXT_LENGTH,
  knowledgeFileTypeOf,
} from "../constants";
import type { KnowledgeSourceStatus, KnowledgeSourceType } from "../enums";
import type { IsoDateTime } from "./common";
import { idSchema } from "./common";

export const MAX_KNOWLEDGE_TITLE_LENGTH = 200;
export const MAX_KNOWLEDGE_FILE_NAME_LENGTH = 255;

/** A knowledge source as the owner sees it. `uploading` shows as processing in the UI. */
export interface KnowledgeSource {
  id: string;
  projectId: string;
  title: string;
  type: KnowledgeSourceType;
  status: KnowledgeSourceStatus;
  createdAt: IsoDateTime;
}

// POST /api/projects/:id/knowledge (params: projectIdParamsSchema). Paste text.
export const createTextKnowledgeInputSchema = z.strictObject({
  title: z.string().trim().min(1).max(MAX_KNOWLEDGE_TITLE_LENGTH),
  content: z.string().trim().min(1).max(MAX_KNOWLEDGE_TEXT_LENGTH),
});
export type CreateTextKnowledgeInput = z.infer<typeof createTextKnowledgeInputSchema>;
export interface CreateTextKnowledgeResponse {
  source: KnowledgeSource;
}

// POST /api/projects/:id/knowledge/upload-url (params: projectIdParamsSchema).
// Declared name and size; the real size and bytes are checked at finalize.
export const createUploadUrlInputSchema = z.strictObject({
  fileName: z
    .string()
    .trim()
    .min(1)
    .max(MAX_KNOWLEDGE_FILE_NAME_LENGTH)
    .refine((name) => knowledgeFileTypeOf(name) !== null, "Only PDF, Markdown and TXT files"),
  fileSize: z.int().min(1).max(MAX_KNOWLEDGE_FILE_BYTES),
});
export type CreateUploadUrlInput = z.infer<typeof createUploadUrlInputSchema>;
export interface CreateUploadUrlResponse {
  /** The reserved source, status `uploading`. */
  source: KnowledgeSource;
  /** One-time signed Storage upload. */
  upload: {
    signedUrl: string;
    path: string;
    token: string;
  };
}

// POST /api/projects/:id/knowledge/finalize (params: projectIdParamsSchema)
export const finalizeKnowledgeInputSchema = z.strictObject({ sourceId: idSchema });
export type FinalizeKnowledgeInput = z.infer<typeof finalizeKnowledgeInputSchema>;
export interface FinalizeKnowledgeResponse {
  source: KnowledgeSource;
}

// DELETE /api/knowledge/:id (params: knowledgeIdParamsSchema)
export interface DeleteKnowledgeResponse {
  id: string;
}
