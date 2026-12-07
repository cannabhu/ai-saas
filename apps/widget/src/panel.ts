import {
  isPanelMessage,
  parseWidgetMessage,
  widgetMessage,
  type LoaderMessage,
  type WidgetConfig,
} from "@askwell/shared";
import { FONT_STACK, type RenderedButton } from "./button";

/** Gap between the button and the panel, and the panel's max size. */
const GAP = 60;
const MAX_WIDTH = 380;
const DEFAULT_HEIGHT = 600;

// Appended to the shadow root's stylesheet. `.panel` is positioned against the
// fixed host element (the button's corner).
export const PANEL_STYLES = `
.panel {
  position: absolute;
  width: min(${MAX_WIDTH}px, calc(100vw - 40px));
  height: min(var(--panel-height, ${DEFAULT_HEIGHT}px), calc(100vh - ${GAP + 40}px));
  border-radius: 20px;
  overflow: hidden;
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.22);
  background: #fff;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: opacity 200ms ease, transform 200ms ease, visibility 0s linear 200ms;
}
.panel[data-open="true"] {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
  transform: none;
  transition: opacity 200ms ease, transform 200ms ease, visibility 0s;
}
.panel[data-animation="slide"] { transform: translateY(var(--slide, 16px)); }
.panel[data-animation="scale"] { transform: scale(0.92); }
.panel[data-animation="none"] { transition: none; }
.frame { display: block; width: 100%; height: 100%; border: 0; }
.badge {
  min-width: 20px; height: 20px; padding: 0 6px; box-sizing: border-box;
  border-radius: 9999px; background: #e11d48; color: #fff;
  font: 600 12px/20px ${FONT_STACK}; text-align: center;
}
.badge[hidden] { display: none; }
`;

export interface PanelOptions {
  config: WidgetConfig;
  /** The app origin (where the loader and /embed come from). */
  appOrigin: string;
  key: string;
  win?: Window;
}

export interface PanelController {
  open(): void;
  close(): void;
  toggle(): void;
  readonly isOpen: boolean;
  readonly iframe: HTMLIFrameElement | null;
  readonly unread: number;
  destroy(): void;
}

function prefersReducedMotion(win: Window): boolean {
  try {
    return win.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  } catch {
    return false;
  }
}

/**
 * Connects the button to the chat panel: an iframe of `{appOrigin}/embed`,
 * created on first open, inside the same shadow root.
 *
 * Messages from the panel are accepted only from the iframe's window, from
 * `appOrigin`, and when `parseWidgetMessage` passes. Messages to the panel are
 * posted to `appOrigin` only, never "*".
 */
export function attachPanel(
  { host, root, button }: RenderedButton,
  { config, appOrigin, key, win = window }: PanelOptions,
): PanelController {
  const doc = host.ownerDocument;
  const [vertical, horizontal] = config.position.split("-") as ["top" | "bottom", "left" | "right"];
  const label = config.label;

  const style = doc.createElement("style");
  style.textContent = PANEL_STYLES;
  root.appendChild(style);

  const badge = doc.createElement("span");
  badge.className = "badge";
  badge.hidden = true;
  badge.setAttribute("aria-hidden", "true");
  button.appendChild(badge);

  const panel = doc.createElement("div");
  panel.className = "panel";
  panel.id = "askwell-panel";
  panel.dataset.open = "false";
  panel.dataset.animation = prefersReducedMotion(win) ? "none" : config.animation;
  panel.style[vertical] = `${GAP}px`;
  panel.style[horizontal] = "0";
  panel.style.setProperty("--slide", vertical === "bottom" ? "16px" : "-16px");
  root.appendChild(panel);

  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-controls", panel.id);

  let iframe: HTMLIFrameElement | null = null;
  let panelReady = false;
  let isOpen = false;
  let unread = 0;

  function post(message: Omit<LoaderMessage, "source">) {
    if (!iframe?.contentWindow || !panelReady) return;
    iframe.contentWindow.postMessage(widgetMessage<LoaderMessage>(message), appOrigin);
  }

  function setUnread(count: number) {
    unread = count;
    badge.hidden = count === 0;
    badge.textContent = count === 0 ? "" : count > 99 ? "99+" : String(count);
    button.setAttribute("aria-label", count > 0 ? `${label}, ${count} unread` : label);
  }

  function ensureIframe() {
    if (iframe) return;
    iframe = doc.createElement("iframe");
    iframe.className = "frame";
    iframe.title = config.headerText;
    const src = new URL("/embed", appOrigin);
    src.searchParams.set("key", key);
    src.searchParams.set("origin", win.location.origin);
    iframe.src = src.toString();
    panel.appendChild(iframe);
  }

  function open() {
    if (isOpen) return;
    ensureIframe();
    isOpen = true;
    panel.dataset.open = "true";
    button.setAttribute("aria-expanded", "true");
    setUnread(0);
    post({ type: "opened" });
    iframe?.focus();
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    panel.dataset.open = "false";
    button.setAttribute("aria-expanded", "false");
    button.focus();
  }

  function onMessage(event: MessageEvent) {
    if (event.origin !== appOrigin) return;
    if (!iframe || event.source !== iframe.contentWindow) return;
    const message = parseWidgetMessage(event.data);
    if (!message || !isPanelMessage(message)) return;
    switch (message.type) {
      case "ready":
        panelReady = true;
        if (isOpen) post({ type: "opened" });
        break;
      case "close":
        close();
        break;
      case "resize":
        panel.style.setProperty("--panel-height", `${Math.round(message.height)}px`);
        break;
      case "unread":
        if (!isOpen) setUnread(message.count);
        break;
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape" && isOpen) close();
  }

  const toggle = () => (isOpen ? close() : open());
  button.addEventListener("click", toggle);
  win.addEventListener("message", onMessage);
  doc.addEventListener("keydown", onKeyDown);
  setUnread(0);

  return {
    open,
    close,
    toggle,
    get isOpen() {
      return isOpen;
    },
    get iframe() {
      return iframe;
    },
    get unread() {
      return unread;
    },
    destroy() {
      button.removeEventListener("click", toggle);
      win.removeEventListener("message", onMessage);
      doc.removeEventListener("keydown", onKeyDown);
    },
  };
}
