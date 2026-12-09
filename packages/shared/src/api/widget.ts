import { z } from "zod";
import { MAX_MESSAGE_LENGTH } from "../constants";
import type { WidgetConfig } from "../widget-config";
import { idSchema, publicKeySchema } from "./common";

// GET /api/widget/config?key=pk_...
export const getWidgetConfigInputSchema = z.strictObject({ key: publicKeySchema });
export type GetWidgetConfigInput = z.infer<typeof getWidgetConfigInputSchema>;
/** Plan-applied config: Free gets the defaults and the badge. */
export interface GetWidgetConfigResponse {
  config: WidgetConfig;
}

/** The visitor's random id, kept in the iframe's localStorage. */
export const visitorIdSchema = z.string().regex(/^[A-Za-z0-9_-]{8,100}$/, "Invalid visitor id");

// POST /api/widget/chat
export const widgetChatInputSchema = z.strictObject({
  key: publicKeySchema,
  visitorId: visitorIdSchema,
  conversationId: idSchema.optional(),
  message: z.string().trim().min(1).max(MAX_MESSAGE_LENGTH),
  /**
   * Made by the panel once per visitor message and reused on a resend, so a
   * retried request returns the saved reply instead of counting again (§6.6).
   * Optional: embed pages still open on an older build don't send it.
   */
  clientMessageId: idSchema.optional(),
});
export type WidgetChatInput = z.infer<typeof widgetChatInputSchema>;
export interface WidgetChatResponse {
  conversationId: string;
  reply: string;
}
