import "server-only";
import { after } from "next/server";
import type { ProductEvent, ProductEventProperties } from "./events";
import { captureServerEvent } from "./server";

/**
 * Sends a product event without slowing the request: it runs after the
 * response through Next's `after()`. Outside a request scope (scripts, tests)
 * it sends in the background instead. Never throws; a no-op without a
 * PostHog key (the server helper checks).
 *
 * `resolve` may compute the distinct id and properties later, in the deferred
 * work (e.g. a database read); returning null skips the event.
 */
export function trackServerEvent<E extends ProductEvent>(
  event: E,
  resolve: () =>
    | { distinctId: string; properties: ProductEventProperties[E] }
    | null
    | Promise<{ distinctId: string; properties: ProductEventProperties[E] } | null>,
): void {
  const send = async () => {
    try {
      const payload = await resolve();
      if (!payload) return;
      await captureServerEvent({
        distinctId: payload.distinctId,
        event,
        properties: payload.properties,
      });
    } catch (error) {
      console.error("PostHog: event failed", event, error instanceof Error ? error.message : error);
    }
  };
  try {
    after(send);
  } catch {
    void send();
  }
}
