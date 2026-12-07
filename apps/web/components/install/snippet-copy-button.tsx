"use client";

import { useParams } from "next/navigation";
import { PRODUCT_EVENTS, type ProductEventProperties } from "../../lib/posthog/events";
import { loadPostHog } from "../../lib/posthog/browser";
import { CopyButton } from "./copy-button";

/**
 * The Install page's Copy button. After a successful copy it sends
 * `snippet_copied` with the project id from the URL; never the snippet.
 * Tracking can't break the copy: a missing or failing PostHog is ignored.
 */
export function SnippetCopyButton({ text }: { text: string }) {
  const { id: projectId } = useParams<{ id: string }>();

  function track() {
    if (!projectId) return;
    const properties: ProductEventProperties["snippet_copied"] = { projectId };
    void loadPostHog(window.location.pathname)
      .then((posthog) => posthog?.capture(PRODUCT_EVENTS.snippetCopied, properties))
      .catch(() => {});
  }

  return <CopyButton text={text} onCopied={track} variant="primary" />;
}
