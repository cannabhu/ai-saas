import { afterEach, describe, expect, it, vi } from "vitest";
import { motionAllowed, pointerEffectsAllowed, prefersReducedMotion } from "./media";

const win = (reduced: boolean, fine: boolean) => ({
  matchMedia: (q: string) =>
    ({
      matches: q.includes("reduced") ? reduced : q.includes("pointer: fine") ? fine : false,
    }) as MediaQueryList,
});

afterEach(() => vi.unstubAllGlobals());

describe("motion guards", () => {
  it("pointer effects need a fine pointer and no reduced motion", () => {
    expect(pointerEffectsAllowed(win(false, true))).toBe(true);
    expect(pointerEffectsAllowed(win(true, true))).toBe(false);
    expect(pointerEffectsAllowed(win(false, false))).toBe(false);
  });

  it("reduced motion turns motion off", () => {
    expect(prefersReducedMotion(win(true, true))).toBe(true);
    expect(motionAllowed(win(true, true))).toBe(false);
    expect(motionAllowed(win(false, false))).toBe(true);
  });

  it("is safe with no matchMedia (SSR, old browsers): no pointer effects, no reduced-motion claim", () => {
    expect(pointerEffectsAllowed(undefined)).toBe(false);
    expect(pointerEffectsAllowed({} as Window)).toBe(false);
    expect(prefersReducedMotion(undefined)).toBe(false);
  });
});
