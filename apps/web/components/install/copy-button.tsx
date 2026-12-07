"use client";

import { useEffect, useState } from "react";
import { Button, type ButtonVariant } from "../ui/button";

const CopyIcon = (
  <svg
    aria-hidden="true"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinejoin="round"
    className="size-4"
  >
    <rect x="5.5" y="5.5" width="8" height="8" rx="1.75" />
    <path d="M10.5 5.5V3.75A1.25 1.25 0 0 0 9.25 2.5h-5.5A1.25 1.25 0 0 0 2.5 3.75v5.5a1.25 1.25 0 0 0 1.25 1.25H5.5" />
  </svg>
);

const CheckIcon = (
  <svg
    aria-hidden="true"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="size-4"
  >
    <path d="m3.5 8.5 3 3 6-7" />
  </svg>
);

type CopyState = "idle" | "copied" | "failed";

/**
 * Copies `text` exactly to the clipboard, with "Copied" feedback for 2 seconds.
 * `onCopied` runs after a successful copy only.
 */
export function CopyButton({
  text,
  label = "Copy",
  onCopied,
  variant = "secondary",
}: {
  text: string;
  label?: string;
  onCopied?: () => void;
  variant?: ButtonVariant;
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
      <Button
        variant={variant}
        size="sm"
        onClick={copy}
        data-state={state}
        aria-label={state === "copied" ? "Copied" : label}
        className="min-w-24"
      >
        {state === "copied" ? CheckIcon : CopyIcon}
        <span aria-hidden="true">{state === "copied" ? "Copied" : label}</span>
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
