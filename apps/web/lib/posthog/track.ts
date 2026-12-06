import "server-only";
import { after } from "next/server";
import type { ProductEvent, ProductEventProperties } from "./events";
import { captureServerEvent } from "./server";

/** The most one event may take, lookup and send together, before it is dropped. */
export const TRACK_TIMEOUT_MS = 3000;

function withTimeout(work: Promise<void>, ms: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Sends a product event without slowing the request: it runs after the
 * response through Next's `after()`. Outside a request scope (scripts, tests)
 * it sends in the background instead. Either way the work is caught and cut
 * off after TRACK_TIMEOUT_MS. Never throws; a no-op without a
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
      await withTimeout(
        (async () => {
          const payload = await resolve();
          if (!payload) return;
          await captureServerEvent({
            distinctId: payload.distinctId,
            event,
            properties: payload.properties,
          });
        })(),
        TRACK_TIMEOUT_MS,
      );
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
