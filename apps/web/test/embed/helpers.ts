import { vi } from "vitest";

/** A fake parent window that records postMessage calls. */
export function fakeParent() {
  return { postMessage: vi.fn<(message: unknown, targetOrigin: string) => void>() };
}

/** A minimal fake window whose parent is `parent`, with real event listeners. */
export function fakeWindow(parent: ReturnType<typeof fakeParent>) {
  const target = new EventTarget();
  return {
    parent,
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    dispatch(data: unknown, origin: string, source: unknown = parent) {
      const event = new MessageEvent("message", { data, origin });
      Object.defineProperty(event, "source", { value: source });
      target.dispatchEvent(event);
    },
  };
}
