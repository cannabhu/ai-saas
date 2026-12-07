"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { APP_NAME, type WidgetConfig } from "@askwell/shared";
import { Button } from "../ui/button";
import { textColorFor } from "./text-color";

/**
 * The real widget's font stack (apps/widget/src/button.ts, PBC-T07): named system
 * fonts, then sans-serif. No `system-ui`, which can resolve to a monospace font on Linux.
 */
export const WIDGET_FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", "Liberation Sans", sans-serif';

// The same sizes as the real widget (apps/widget/src/button.ts and panel.ts).
const OFFSET = 20;
const GAP = 60;
const ICON_PATH =
  "M3 5.5A2.5 2.5 0 0 1 5.5 3h9A2.5 2.5 0 0 1 17 5.5v6a2.5 2.5 0 0 1-2.5 2.5H9l-3.6 2.7A.75.75 0 0 1 4.2 16v-2.1A2.5 2.5 0 0 1 3 11.5v-6Z";
const CLOSE_DELAY_MS = 250;

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

/** The visitor's reduced-motion setting; false while rendering on the server. */
function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia?.(REDUCED_MOTION);
      query?.addEventListener("change", onChange);
      return () => query?.removeEventListener("change", onChange);
    },
    () => window.matchMedia?.(REDUCED_MOTION).matches ?? false,
    () => false,
  );
}

/** Where the button and the panel sit in the preview, from the configured corner. */
export function cornerLayout(position: WidgetConfig["position"]) {
  const [vertical, horizontal] = position.split("-") as ["top" | "bottom", "left" | "right"];
  return {
    vertical,
    horizontal,
    button: { [vertical]: OFFSET, [horizontal]: OFFSET } as CSSProperties,
    panel: { [vertical]: OFFSET + GAP, [horizontal]: OFFSET } as CSSProperties,
  };
}

/** The panel's closed-state transform for an animation, as the real widget draws it. */
export function closedTransform(animation: WidgetConfig["animation"], vertical: "top" | "bottom") {
  if (animation === "slide") return `translateY(${vertical === "bottom" ? 16 : -16}px)`;
  if (animation === "scale") return "scale(0.92)";
  return "none";
}

/**
 * A live preview of the widget on a mock page: the button in its corner with its
 * color and label, and the open panel with its header and badge. Click the
 * button, or Replay, to see the open animation.
 */
export function WidgetPreview({ config }: { config: WidgetConfig }) {
  const [open, setOpen] = useState(true);
  const reduced = useReducedMotion();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const layout = cornerLayout(config.position);
  const textColor = textColorFor(config.buttonColor);

  function replay() {
    if (timer.current) clearTimeout(timer.current);
    setOpen(false);
    timer.current = setTimeout(() => setOpen(true), reduced ? 0 : CLOSE_DELAY_MS);
  }

  const panelStyle: CSSProperties = {
    ...layout.panel,
    width: `min(380px, calc(100% - ${OFFSET * 2}px))`,
    height: `min(400px, calc(100% - ${OFFSET * 2 + GAP + 20}px))`,
    opacity: open ? 1 : 0,
    visibility: open ? "visible" : "hidden",
    transform: open ? "none" : closedTransform(config.animation, layout.vertical),
    transition: reduced
      ? "none"
      : `opacity 200ms ease, transform 200ms ease, visibility 0s linear ${open ? "0s" : "200ms"}`,
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Preview</h2>
        <Button variant="secondary" size="sm" onClick={replay}>
          Replay animation
        </Button>
      </div>
      <div
        data-testid="widget-preview"
        data-position={config.position}
        className="relative h-[560px] overflow-hidden rounded-panel border border-border bg-surface"
      >
        {/* A mock page behind the widget. */}
        <div aria-hidden="true" className="flex flex-col gap-3 p-6 opacity-60">
          <div className="h-4 w-1/3 rounded-pill bg-surface-hover" />
          <div className="h-3 w-2/3 rounded-pill bg-surface-hover" />
          <div className="h-3 w-1/2 rounded-pill bg-surface-hover" />
        </div>

        <section
          aria-label={`Chat panel preview: ${config.headerText}`}
          data-testid="preview-panel"
          data-animation={config.animation}
          data-open={open}
          style={panelStyle}
          className="absolute flex flex-col overflow-hidden rounded-[20px] border border-border bg-glass-strong text-foreground shadow-glass backdrop-blur-glass-strong"
        >
          <header className="flex h-14 flex-none items-center justify-between gap-2 border-b border-border px-4">
            <h3 className="truncate text-sm font-semibold">{config.headerText}</h3>
            <svg viewBox="0 0 20 20" className="size-4 flex-none text-muted" aria-hidden="true">
              <path
                d="M5 5l10 10M15 5L5 15"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
              />
            </svg>
          </header>
          <div className="flex flex-1 items-center justify-center p-4 text-center text-sm text-muted">
            Ask a question. We usually answer in seconds.
          </div>
          <div className="flex-none border-t border-border p-3">
            <div className="flex items-end gap-2" aria-hidden="true">
              <div className="h-10 flex-1 rounded-control border border-border bg-surface px-3 py-2 text-sm text-muted">
                Type your question…
              </div>
              <div className="flex h-10 flex-none items-center rounded-control bg-primary px-4 text-sm font-medium text-primary-foreground">
                Send
              </div>
            </div>
            {config.showBadge ? (
              <p className="mt-2 text-center text-[11px] text-muted">Powered by {APP_NAME}</p>
            ) : null}
          </div>
        </section>

        <button
          type="button"
          data-testid="preview-button"
          onClick={() => (open ? setOpen(false) : replay())}
          aria-label={`Preview button: ${config.label}. ${open ? "Close" : "Open"} the chat panel`}
          title={config.label}
          style={{
            ...layout.button,
            background: config.buttonColor,
            color: textColor,
            maxWidth: `calc(100% - ${OFFSET * 2}px)`,
            font: `500 15px/1 ${WIDGET_FONT_STACK}`,
            boxShadow: "0 8px 24px rgba(0, 0, 0, 0.18)",
          }}
          className="absolute inline-flex h-12 items-center gap-2 rounded-pill px-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <svg
            viewBox="0 0 20 20"
            aria-hidden="true"
            className="size-[18px] flex-none fill-current"
          >
            <path d={ICON_PATH} />
          </svg>
          <span className="truncate">{config.label}</span>
        </button>
      </div>
    </div>
  );
}
