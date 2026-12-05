import type { MessageRole } from "../enums";
import type { IsoDateTime } from "./common";

/** One row of a project's conversation list. */
export interface ConversationSummary {
  id: string;
  visitorId: string;
  /** Start of the first message. */
  preview: string;
  messageCount: number;
  createdAt: IsoDateTime;
}

export interface Message {
  id: string;
  role: MessageRole;
  /** Plain text. Render as text, never HTML. */
  body: string;
  createdAt: IsoDateTime;
}

// GET /api/projects/:id/conversations (params: projectIdParamsSchema). Newest first.
export interface ListConversationsResponse {
  conversations: ConversationSummary[];
}

// GET /api/conversations/:id (params: conversationIdParamsSchema). Oldest message first.
export interface GetConversationResponse {
  conversation: {
    id: string;
    projectId: string;
    visitorId: string;
    createdAt: IsoDateTime;
  };
  messages: Message[];
}
