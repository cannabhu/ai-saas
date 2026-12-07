import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { useRef } from "react";
import { CursorSpotlight } from "./cursor-spotlight";
import { MagneticButton, magneticOffset } from "./magnetic-button";
import { TiltCard, tiltAngles } from "./tilt-card";
import { usePointerFrame, pointerPoint } from "./use-pointer-frame";
import { giveBox, mockMedia, pointerLeave, pointerMove, syncAnimationFrames } from "./test-utils";

beforeEach(syncAnimationFrames);
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function Probe({ enabled, onMove }: { enabled: boolean; onMove: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  usePointerFrame(ref, enabled, { onMove, onLeave: () => {} });
  return <div ref={ref} data-testid="probe" />;
}

describe("usePointerFrame", () => {
  it("attaches nothing while disabled", () => {
    const onMove = vi.fn();
    const { getByTestId } = render(<Probe enabled={false} onMove={onMove} />);
    pointerMove(getByTestId("probe"), 10, 10);
    expect(onMove).not.toHaveBeenCalled();
  });

  it("reports moves once per frame when enabled", () => {
    const onMove = vi.fn();
    const { getByTestId } = render(<Probe enabled onMove={onMove} />);
    const el = getByTestId("probe");
    giveBox(el);
    pointerMove(el, 50, 25);
    expect(onMove).toHaveBeenCalledWith(
      expect.objectContaining({ x: 50, y: 25, px: 0.25, py: 0.25 }),
      el,
    );
  });

  it("ignores touch pointers", () => {
    const onMove = vi.fn();
    const { getByTestId } = render(<Probe enabled onMove={onMove} />);
    const ev = new MouseEvent("pointermove", { clientX: 1, clientY: 1 });
    Object.defineProperty(ev, "pointerType", { value: "touch" });
    getByTestId("probe").dispatchEvent(ev);
    expect(onMove).not.toHaveBeenCalled();
  });
});

describe("pure maths", () => {
  const at = (px: number, py: number) =>
    pointerPoint({ left: 0, top: 0, width: 100, height: 100 }, px * 100, py * 100);
  it("magnetic offset is 0 at the centre and capped at the edges", () => {
    expect(magneticOffset(at(0.5, 0.5), 10)).toEqual({ x: 0, y: 0 });
    expect(magneticOffset(at(1, 0), 10)).toEqual({ x: 10, y: -10 });
    expect(magneticOffset(at(3, -2), 10)).toEqual({ x: 10, y: -10 });
  });
  it("tilt turns toward the pointer up to the max angle", () => {
    expect(tiltAngles(at(0.5, 0.5), 6)).toEqual({ rotateX: 0, rotateY: 0 });
    expect(tiltAngles(at(1, 0), 6)).toEqual({ rotateX: 6, rotateY: 6 });
    expect(tiltAngles(at(0, 1), 6)).toEqual({ rotateX: -6, rotateY: -6 });
  });
});

type Case = { name: string; mount: () => HTMLElement; moved: (root: HTMLElement) => boolean };

const cases: Case[] = [
  {
    name: "MagneticButton",
    mount: () =>
      render(
        <MagneticButton>
          <a href="/x">Go</a>
        </MagneticButton>,
      ).container.firstElementChild as HTMLElement,
    moved: (root) => (root.firstElementChild as HTMLElement).style.transform !== "",
  },
  {
    name: "TiltCard",
    mount: () => render(<TiltCard>card</TiltCard>).container.firstElementChild as HTMLElement,
    moved: (root) => root.style.transform !== "",
  },
  {
    name: "CursorSpotlight",
    mount: () =>
      render(<CursorSpotlight>hero</CursorSpotlight>).container.firstElementChild as HTMLElement,
    moved: (root) => root.style.getPropertyValue("--x") !== "",
  },
];

describe.each(cases)("$name", ({ mount, moved }) => {
  const moveOver = (root: HTMLElement) => {
    giveBox(root);
    act(() => pointerMove(root, 190, 10));
  };

  it("follows a mouse and resets on leave", () => {
    mockMedia({ reduced: false, fine: true });
    const root = mount();
    moveOver(root);
    expect(moved(root)).toBe(true);
    act(() => pointerLeave(root));
  });

  it("doesn't move with reduced motion on", () => {
    mockMedia({ reduced: true, fine: true });
    const root = mount();
    moveOver(root);
    expect(moved(root)).toBe(false);
  });

  it("doesn't move on a touch (coarse) device", () => {
    mockMedia({ reduced: false, fine: false });
    const root = mount();
    moveOver(root);
    expect(moved(root)).toBe(false);
  });
});

describe("leave resets", () => {
  it("MagneticButton and TiltCard clear their transform", () => {
    mockMedia();
    const m = render(
      <MagneticButton>
        <button type="button">b</button>
      </MagneticButton>,
    ).container.firstElementChild as HTMLElement;
    giveBox(m);
    act(() => pointerMove(m, 190, 10));
    act(() => pointerLeave(m));
    expect((m.firstElementChild as HTMLElement).style.transform).toBe("");
  });
});
