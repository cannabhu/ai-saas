/**
 * Product events (docs/project.md §6.11), named once. Type-only imports: the
 * browser (snippet_copied) and the server both use this file.
 *
 * Properties never include message text, document content, emails or IPs.
 */
import type { KnowledgeSourceType } from "@askwell/shared";

export const PRODUCT_EVENTS = {
  signedUp: "signed_up",
  projectCreated: "project_created",
  knowledgeAdded: "knowledge_added",
  snippetCopied: "snippet_copied",
  firstChat: "first_chat",
  /** Sent by Phase 5's Clerk Billing webhook. */
  upgraded: "upgraded",
  messageBlocked: "message_blocked",
} as const;

export type ProductEvent = (typeof PRODUCT_EVENTS)[keyof typeof PRODUCT_EVENTS];

/** The properties each event may carry. */
export type ProductEventProperties = {
  signed_up: Record<string, never>;
  project_created: { projectId: string };
  knowledge_added: { projectId: string; type: KnowledgeSourceType };
  snippet_copied: { projectId: string };
  first_chat: { projectId: string };
  upgraded: { plan: string };
  message_blocked: { projectId: string; reason: "rate_limit" | "injection" };
};
