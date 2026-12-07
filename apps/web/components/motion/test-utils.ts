import { vi } from "vitest";

/**
 * Installs a fake `window.matchMedia` answering the motion kit's two queries.
 * `reduced`: the OS asks for less motion. `fine`: a mouse or trackpad.
 */
export function mockMedia({
  reduced = false,
  fine = true,
}: { reduced?: boolean; fine?: boolean } = {}) {
  const answer = (query: string) =>
    query.includes("prefers-reduced-motion")
      ? reduced
      : query.includes("pointer: fine")
        ? fine
        : false;
  const matchMedia = vi.fn((query: string) => ({
    matches: answer(query),
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
  vi.stubGlobal("matchMedia", matchMedia);
  Object.defineProperty(window, "matchMedia", {
    value: matchMedia,
    configurable: true,
    writable: true,
  });
  return matchMedia;
}

/**
 * Runs requestAnimationFrame callbacks synchronously. Returns id 0, so code that
 * stores the id and clears it in the callback sees "no frame pending" afterwards.
 */
export function syncAnimationFrames() {
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    cb(0);
    return 0;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {});
}

/** Gives an element a 200×100 box at (0, 0). */
export function giveBox(el: Element, width = 200, height = 100) {
  el.getBoundingClientRect = () =>
    ({
      left: 0,
      top: 0,
      width,
      height,
      right: width,
      bottom: height,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }) as DOMRect;
}

/** A mouse pointermove at (x, y). jsdom has no PointerEvent, so it's a MouseEvent with the right type. */
export function pointerMove(el: Element, x: number, y: number) {
  el.dispatchEvent(new MouseEvent("pointermove", { clientX: x, clientY: y, bubbles: true }));
}

export function pointerLeave(el: Element) {
  el.dispatchEvent(new MouseEvent("pointerleave"));
}
