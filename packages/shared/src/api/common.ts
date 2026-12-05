import { z } from "zod";
import { PUBLIC_KEY_PREFIX } from "../constants";

/** A database id (uuid). */
export const idSchema = z.uuid();

/** A project's public key: `pk_` + URL-safe random characters. */
export const publicKeySchema = z
  .string()
  .max(100)
  .regex(new RegExp(`^${PUBLIC_KEY_PREFIX}[A-Za-z0-9_-]{8,}$`), "Invalid public key");

/** An ISO 8601 timestamp, as sent in responses. */
export type IsoDateTime = string;

export const projectIdParamsSchema = z.strictObject({ id: idSchema });
export type ProjectIdParams = z.infer<typeof projectIdParamsSchema>;

export const knowledgeIdParamsSchema = z.strictObject({ id: idSchema });
export type KnowledgeIdParams = z.infer<typeof knowledgeIdParamsSchema>;

export const conversationIdParamsSchema = z.strictObject({ id: idSchema });
export type ConversationIdParams = z.infer<typeof conversationIdParamsSchema>;
