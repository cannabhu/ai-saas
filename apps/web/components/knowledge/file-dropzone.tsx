"use client";

import { useState, type DragEvent, type ReactNode } from "react";
import { cn } from "../ui/cn";

/** True when a drag carries files (not text or a link). */
export function dragHasFiles(event: Pick<DragEvent, "dataTransfer">): boolean {
  return Array.from(event.dataTransfer?.types ?? []).includes("Files");
}

/** The first file of a drop, if any. */
export function firstDroppedFile(event: Pick<DragEvent, "dataTransfer">): File | undefined {
  return event.dataTransfer?.files?.[0] ?? undefined;
}

/**
 * Drag-and-drop state for an area: `dragging` while files hover over it, and
 * `onFile` with the first dropped file. Nested elements don't flicker it (a
 * counter tracks enter/leave pairs). Only file drags are accepted.
 */
export function useFileDrop(onFile: (file: File) => void, disabled = false) {
  const [depth, setDepth] = useState(0);
  const dragging = depth > 0 && !disabled;

  const handlers = {
    onDragEnter: (event: DragEvent) => {
      if (disabled || !dragHasFiles(event)) return;
      event.preventDefault();
      setDepth((d) => d + 1);
    },
    onDragOver: (event: DragEvent) => {
      if (disabled || !dragHasFiles(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    },
    onDragLeave: (event: DragEvent) => {
      if (disabled || !dragHasFiles(event)) return;
      setDepth((d) => Math.max(0, d - 1));
    },
    onDrop: (event: DragEvent) => {
      if (disabled || !dragHasFiles(event)) return;
      event.preventDefault();
      setDepth(0);
      const file = firstDroppedFile(event);
      if (file) onFile(file);
    },
  };

  return { dragging, handlers };
}

const UploadIcon = (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="size-5"
  >
    <path d="M12 15V4M7.5 8.5 12 4l4.5 4.5" />
    <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
  </svg>
);

type FileDropzoneProps = {
  /** The id of the file input this zone labels (clicking the zone opens the picker). */
  inputId: string;
  onFile: (file: File) => void;
  disabled?: boolean;
  /** What's chosen, shown in the zone. */
  chosen?: ReactNode;
  className?: string;
};

/**
 * A dashed drop area that is also the file input's label: drop a file on it, or
 * click (or press Enter/Space on the focused input) to browse. The input itself is
 * visually hidden but stays focusable; its focus ring shows on the zone.
 */
export function FileDropzone({
  inputId,
  onFile,
  disabled = false,
  chosen,
  className,
}: FileDropzoneProps) {
  const { dragging, handlers } = useFileDrop(onFile, disabled);
  return (
    <label
      htmlFor={inputId}
      data-dragging={dragging}
      {...handlers}
      className={cn(
        "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-panel border border-dashed px-4 py-8 text-center",
        "transition-colors motion-safe:transition-[color,background-color,border-color,scale]",
        "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring",
        dragging
          ? "border-foreground bg-surface-hover motion-safe:scale-[1.01]"
          : "border-border-strong bg-surface hover:bg-surface-hover",
        disabled && "cursor-not-allowed opacity-60",
        className,
      )}
    >
      <span className="flex size-10 items-center justify-center rounded-pill border border-border bg-glass text-muted">
        {UploadIcon}
      </span>
      <span className="text-sm font-medium">
        {dragging ? "Drop to choose this file" : "Drop a file here, or click to browse"}
      </span>
      <span className="text-xs text-muted">PDF, Markdown or TXT · up to 10 MB</span>
      {chosen ? <span className="mt-1 max-w-full text-xs">{chosen}</span> : null}
    </label>
  );
}
