import type { KnowledgeSourceStatus } from "@askwell/shared";
import { cn } from "../ui/cn";
import { statusLabel } from "./messages";

const icon = "size-3.5 shrink-0";

const CheckIcon = (
  <svg
    aria-hidden="true"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={icon}
  >
    <path d="m3.5 8.5 3 3 6-7" />
  </svg>
);

const AlertIcon = (
  <svg
    aria-hidden="true"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    className={icon}
  >
    <circle cx="8" cy="8" r="6.25" />
    <path d="M8 4.75v3.75M8 11.1v.15" />
  </svg>
);

/**
 * A source's status as a chip: Processing (spinner; a still ring under reduced
 * motion), Ready (check, solid) or Failed (alert, strong border). Monochrome, so
 * the icon and the word carry the meaning, never colour alone.
 */
export function StatusChip({ status }: { status: KnowledgeSourceStatus }) {
  const label = statusLabel(status);
  return (
    <span
      data-status={label.toLowerCase()}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-pill border px-2.5 py-1 text-xs leading-none font-medium",
        label === "Ready" && "border-transparent bg-primary text-primary-foreground",
        label === "Processing" && "border-border bg-surface text-muted",
        label === "Failed" && "border-border-strong bg-surface text-foreground",
      )}
    >
      {label === "Processing" ? (
        <span
          aria-hidden="true"
          className="size-3 shrink-0 rounded-pill border-[1.5px] border-border-strong border-t-foreground motion-safe:animate-spin"
        />
      ) : null}
      {label === "Ready" ? CheckIcon : null}
      {label === "Failed" ? AlertIcon : null}
      {label}
    </span>
  );
}
