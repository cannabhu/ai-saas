import type { WidgetConfig, WidgetPosition } from "@askwell/shared";

/** Marks the one element the widget adds to the host page. */
export const HOST_ATTRIBUTE = "data-askwell-widget";

const OFFSET = "20px";

/**
 * The widget's own font stack. Named system fonts first, then generic sans-serif.
 * No `system-ui`: on Linux it resolves through fontconfig's default font, which can
 * be a monospace font. Because `system-ui` always matches, the stack then never
 * falls back to sans-serif.
 */
export const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", "Liberation Sans", sans-serif';

/** Black or white, whichever reads better on the button color. */
export function textColorFor(hex: string): "#000000" | "#ffffff" {
  const n = Number.parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // Contrast against black vs. white; pick the larger.
  return (luminance + 0.05) / 0.05 >= 1.05 / (luminance + 0.05) ? "#000000" : "#ffffff";
}

function cornerStyles(
  position: WidgetPosition,
): Record<"top" | "bottom" | "left" | "right", string> {
  const [vertical, horizontal] = position.split("-") as ["top" | "bottom", "left" | "right"];
  return {
    top: vertical === "top" ? OFFSET : "auto",
    bottom: vertical === "bottom" ? OFFSET : "auto",
    left: horizontal === "left" ? OFFSET : "auto",
    right: horizontal === "right" ? OFFSET : "auto",
  };
}

// Lives inside the shadow root, so it styles only the widget. `:host { all: initial }`
// stops inherited host-page styles (font, color, line-height…) from leaking in.
// The font is set on the button and on the label themselves, so neither relies
// on inheritance from the host element.
const STYLES = `
:host { all: initial; }
.button {
  all: initial;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 48px;
  max-width: calc(100vw - 40px);
  padding: 0 20px;
  border-radius: 9999px;
  font: 500 15px/1 ${FONT_STACK};
  cursor: pointer;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
  transition: transform 150ms ease;
}
.button:hover { transform: translateY(-1px); }
.button:focus-visible { outline: 3px solid var(--ring); outline-offset: 3px; }
.label { font: 500 15px/1 ${FONT_STACK}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.icon { flex: none; width: 18px; height: 18px; fill: currentColor; }
@media (prefers-reduced-motion: reduce) { .button { transition: none; } .button:hover { transform: none; } }
`;

const ICON_PATH =
  "M3 5.5A2.5 2.5 0 0 1 5.5 3h9A2.5 2.5 0 0 1 17 5.5v6a2.5 2.5 0 0 1-2.5 2.5H9l-3.6 2.7A.75.75 0 0 1 4.2 16v-2.1A2.5 2.5 0 0 1 3 11.5v-6Z";

export interface RenderedButton {
  host: HTMLElement;
  root: ShadowRoot;
  button: HTMLButtonElement;
}

/** Adds one host element to the page and draws the button inside its shadow root. */
export function renderButton(config: WidgetConfig, doc: Document = document): RenderedButton {
  const host = doc.createElement("div");
  host.setAttribute(HOST_ATTRIBUTE, "");
  const corner = cornerStyles(config.position);
  Object.assign(host.style, {
    position: "fixed",
    zIndex: "2147483647",
    ...corner,
  });

  const root = host.attachShadow({ mode: "open" });
  const style = doc.createElement("style");
  style.textContent = STYLES;

  const button = doc.createElement("button");
  button.type = "button";
  button.className = "button";
  const textColor = textColorFor(config.buttonColor);
  button.style.background = config.buttonColor;
  button.style.color = textColor;
  // The ring must show on the page behind the button, so use the button color,
  // falling back to a contrasting one for very light colors.
  button.style.setProperty("--ring", textColor === "#000000" ? "#000000" : config.buttonColor);

  const svgNs = "http://www.w3.org/2000/svg";
  const icon = doc.createElementNS(svgNs, "svg");
  icon.setAttribute("viewBox", "0 0 20 20");
  icon.setAttribute("aria-hidden", "true");
  icon.setAttribute("class", "icon");
  const path = doc.createElementNS(svgNs, "path");
  path.setAttribute("d", ICON_PATH);
  icon.appendChild(path);

  const label = doc.createElement("span");
  label.className = "label";
  label.textContent = config.label; // text, never HTML
  button.title = config.label;

  button.append(icon, label);
  root.append(style, button);
  doc.body.appendChild(host);
  return { host, root, button };
}
