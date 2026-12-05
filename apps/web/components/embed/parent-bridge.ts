import {
  isLoaderMessage,
  parseWidgetMessage,
  widgetMessage,
  type LoaderMessage,
  type PanelMessage,
} from "@askwell/shared";

type WithoutSource<M> = M extends unknown ? Omit<M, "source"> : never;

export interface ParentBridge {
  /** Posts to the parent, always targeted at its exact origin (never "*"). */
  post(message: WithoutSource<PanelMessage>): void;
  /** Calls `onMessage` for valid loader messages from the parent origin. Returns an unsubscribe. */
  listen(onMessage: (message: LoaderMessage) => void): () => void;
}

/**
 * postMessage with the loader on the host page. Incoming messages must come from
 * the parent window, from `parentOrigin`, and pass `parseWidgetMessage`; anything
 * else is ignored.
 */
export function createParentBridge(parentOrigin: string, win: Window = window): ParentBridge {
  return {
    post(message) {
      if (win.parent === win) return; // not framed: nobody to tell
      win.parent.postMessage(widgetMessage<PanelMessage>(message), parentOrigin);
    },
    listen(onMessage) {
      const handler = (event: MessageEvent) => {
        if (event.origin !== parentOrigin) return;
        if (event.source !== win.parent) return;
        const message = parseWidgetMessage(event.data);
        if (message && isLoaderMessage(message)) onMessage(message);
      };
      win.addEventListener("message", handler);
      return () => win.removeEventListener("message", handler);
    },
  };
}
