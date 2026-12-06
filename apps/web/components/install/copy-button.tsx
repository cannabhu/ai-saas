"use client";

import { useEffect, useState } from "react";
import { Button } from "../ui/button";

type CopyState = "idle" | "copied" | "failed";

/**
 * Copies `text` exactly to the clipboard, with "Copied" feedback for 2 seconds.
 * `onCopied` runs after a successful copy only.
 */
export function CopyButton({
  text,
  label = "Copy",
  onCopied,
}: {
  text: string;
  label?: string;
  onCopied?: () => void;
}) {
  const [state, setState] = useState<CopyState>("idle");

  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), 2000);
    return () => clearTimeout(timer);
  }, [state]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
      onCopied?.();
    } catch {
      setState("failed");
    }
  }

  return (
    <>
      <Button variant="secondary" size="sm" onClick={copy} className="min-w-20">
        {state === "copied" ? "Copied" : label}
      </Button>
      <span role="status" aria-live="polite" className="sr-only">
        {state === "copied" ? "Copied to clipboard" : ""}
      </span>
      {state === "failed" ? (
        <span role="alert" className="text-xs text-muted">
          Couldn&apos;t copy. Select the code and copy it.
        </span>
      ) : null}
    </>
  );
}
