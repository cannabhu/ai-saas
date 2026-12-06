import "server-only";
import { PRODUCT_EVENTS } from "../posthog/events";
import { trackServerEvent } from "../posthog/track";
import { createServiceClient } from "../supabase";

/**
 * message_blocked, as the project's owner. Runs after the response: the
 * project is looked up by public key then, so a blocked request isn't slowed.
 * Only the reason and project id: never the message text or the IP.
 * An unknown key sends nothing.
 */
export function trackMessageBlocked(key: string, reason: "rate_limit" | "injection"): void {
  trackServerEvent(PRODUCT_EVENTS.messageBlocked, async () => {
    const { data, error } = await createServiceClient()
      .from("projects")
      .select("id, owner_id")
      .eq("public_key", key)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return { distinctId: data.owner_id, properties: { projectId: data.id, reason } };
  });
}
