import { renderButton, HOST_ATTRIBUTE, type RenderedButton } from "./button";
import { fetchConfig } from "./config";
import { attachPanel, type PanelController } from "./panel";

/** Where the loader came from: its `data-key` and the app origin (from its own src). */
export interface LoaderScript {
  key: string;
  origin: string;
}

export function readScript(script: HTMLOrSVGScriptElement | null): LoaderScript | null {
  if (!(script instanceof HTMLScriptElement) || !script.src) return null;
  const key = script.dataset.key?.trim();
  if (!key) return null;
  try {
    return { key, origin: new URL(script.src).origin };
  } catch {
    return null;
  }
}

function warn(message: string): void {
  console.warn(`[widget] ${message}`);
}

function whenBodyReady(doc: Document): Promise<void> {
  if (doc.body) return Promise.resolve();
  return new Promise((resolve) =>
    doc.addEventListener("DOMContentLoaded", () => resolve(), { once: true }),
  );
}

/**
 * Starts the widget for one loader script. Never throws: on a missing or bad
 * key, a failed request or a bad config it renders nothing and logs one warning.
 */
export async function init(
  script: HTMLOrSVGScriptElement | null,
  doc: Document = document,
): Promise<(RenderedButton & { panel: PanelController }) | null> {
  try {
    const source = readScript(script);
    if (!source) {
      warn("Missing data-key on the script tag; nothing rendered.");
      return null;
    }
    if (doc.querySelector(`[${HOST_ATTRIBUTE}]`)) return null; // loaded twice
    const config = await fetchConfig(source.origin, source.key);
    if (!config) {
      warn("Could not load the widget for this key; nothing rendered.");
      return null;
    }
    await whenBodyReady(doc);
    const rendered = renderButton(config, doc);
    const panel = attachPanel(rendered, {
      config,
      appOrigin: source.origin,
      key: source.key,
      win: doc.defaultView ?? window,
    });
    return { ...rendered, panel };
  } catch {
    warn("The widget failed to load; nothing rendered.");
    return null;
  }
}
