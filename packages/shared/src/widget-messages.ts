// postMessage contract between the widget loader (on the customer's page) and
// the /embed panel (in the iframe), project.md §6.5 and §9.
//
// Both sides: check `event.origin` first, then call `parseWidgetMessage(event.data)`
// and ignore anything that returns null. Never post data with target origin "*".
// zod/mini (same zod package, tree-shakable): this module ships in the loader bundle
// on customers' pages, where full zod would add ~90 KB gzipped.
import * as z from "zod/mini";

/** Tag on every message, so unrelated postMessage traffic on the host page is ignored. */
export const WIDGET_MESSAGE_SOURCE = "askwell";

/** Largest panel height the loader will accept, in CSS pixels. */
export const MAX_WIDGET_PANEL_HEIGHT = 10_000;

const source = z.literal(WIDGET_MESSAGE_SOURCE);

// Objects are not strict: unknown extra fields are dropped, not refused, so a cached
// older loader keeps working with a newer panel that adds a field.
export const widgetMessageSchema = z.discriminatedUnion("type", [
  // panel → loader
  z.object({ source, type: z.literal("ready") }),
  z.object({ source, type: z.literal("close") }),
  z.object({
    source,
    type: z.literal("resize"),
    height: z.number().check(z.gte(0), z.lte(MAX_WIDGET_PANEL_HEIGHT)),
  }),
  z.object({ source, type: z.literal("unread"), count: z.int().check(z.gte(0)) }),
  // loader → panel
  z.object({ source, type: z.literal("opened") }),
]);

export type WidgetMessage = z.infer<typeof widgetMessageSchema>;
export type WidgetMessageType = WidgetMessage["type"];

/** Messages the panel (iframe) sends to the loader. */
export const PANEL_MESSAGE_TYPES = ["ready", "close", "resize", "unread"] as const;
export type PanelMessage = Extract<WidgetMessage, { type: (typeof PANEL_MESSAGE_TYPES)[number] }>;

/** Messages the loader sends to the panel. */
export const LOADER_MESSAGE_TYPES = ["opened"] as const;
export type LoaderMessage = Extract<WidgetMessage, { type: (typeof LOADER_MESSAGE_TYPES)[number] }>;

/** The message, or null for anything that isn't a valid Askwell widget message. */
export function parseWidgetMessage(data: unknown): WidgetMessage | null {
  const result = widgetMessageSchema.safeParse(data);
  return result.success ? result.data : null;
}

/** True if the message is one the panel sends (what the loader should accept). */
export function isPanelMessage(message: WidgetMessage): message is PanelMessage {
  return (PANEL_MESSAGE_TYPES as readonly string[]).includes(message.type);
}

/** True if the message is one the loader sends (what the panel should accept). */
export function isLoaderMessage(message: WidgetMessage): message is LoaderMessage {
  return (LOADER_MESSAGE_TYPES as readonly string[]).includes(message.type);
}

type WithoutSource<M> = M extends unknown ? Omit<M, "source"> : never;

/** Builds a message with the source tag, e.g. `widgetMessage({ type: "resize", height: 480 })`. */
export function widgetMessage<M extends WidgetMessage>(message: WithoutSource<M>): M {
  return { ...message, source: WIDGET_MESSAGE_SOURCE } as M;
}
