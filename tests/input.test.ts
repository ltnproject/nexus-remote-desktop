import { describe, expect, it } from "vitest";
import {
  MODIFIER,
  mapKeyEvent,
  mapPencilHover,
  mapPointerEvent,
  mapTwoFingerGesture,
  modifierMask,
} from "@nexus/protocol";

describe("keyboard mapping", () => {
  it("maps letters and modifiers to Set 1 scancodes", () => {
    const event = mapKeyEvent({ code: "KeyA", key: "a", shiftKey: true }, "down");
    expect(event).toEqual({
      kind: "key",
      action: "down",
      scancode: 0x1e,
      extended: false,
      modifierMask: MODIFIER.SHIFT,
      repeat: false,
    });
  });

  it("flags extended keys", () => {
    const arrow = mapKeyEvent({ code: "ArrowUp", key: "ArrowUp" }, "down");
    expect(arrow?.scancode).toBe(0x48);
    expect(arrow?.extended).toBe(true);
    const meta = mapKeyEvent({ code: "MetaLeft", key: "Meta", metaKey: true }, "up");
    expect(meta?.extended).toBe(true);
    expect((meta?.modifierMask ?? 0) & MODIFIER.META).toBe(MODIFIER.META);
  });

  it("marks repeats and unmapped keys", () => {
    expect(mapKeyEvent({ code: "KeyA", key: "a", repeat: true }, "down")?.repeat).toBe(true);
    expect(mapKeyEvent({ code: "Dead", key: "Dead" }, "down")).toBeNull();
  });

  it("falls back to unicode for unmapped printable keys", () => {
    const event = mapKeyEvent({ code: "Unknown", key: "ß" }, "down");
    expect(event?.scancode).toBe(0);
    expect(event?.unicode).toBe("ß".codePointAt(0));
  });

  it("combines modifier bits", () => {
    expect(modifierMask({ shiftKey: true, ctrlKey: true, altKey: true, metaKey: true, capsLock: true })).toBe(31);
  });
});

describe("pointer mapping", () => {
  it("maps the centre of the viewport to the middle of the absolute space", () => {
    const move = mapPointerEvent({ type: "move", x: 959.5, y: 539.5, width: 1920, height: 1080 });
    expect(move).toMatchObject({ kind: "pointer", action: "move", x: 32768, y: 32768 });
  });

  it("clamps out-of-bounds coordinates", () => {
    const outside = mapPointerEvent({ type: "down", x: -40, y: 5000, width: 100, height: 100, button: 2 });
    expect(outside).toMatchObject({ x: 0, y: 65535, button: 2, action: "down" });
  });

  it("maps wheel deltas and drops empty wheels", () => {
    expect(mapPointerEvent({ type: "wheel", x: 0, y: 0, width: 10, height: 10, deltaY: 120 })).toEqual({
      kind: "wheel",
      deltaX: 0,
      deltaY: 120,
      modifierMask: 0,
    });
    expect(mapPointerEvent({ type: "wheel", x: 0, y: 0, width: 10, height: 10 })).toBeNull();
  });

  it("maps middle and right buttons", () => {
    expect(mapPointerEvent({ type: "down", x: 1, y: 1, width: 10, height: 10, button: 1 })).toMatchObject({ button: 1 });
    expect(mapPointerEvent({ type: "down", x: 1, y: 1, width: 10, height: 10, button: 2 })).toMatchObject({ button: 2 });
    expect(mapPointerEvent({ type: "drag", x: 1, y: 1, width: 10, height: 10 })).toMatchObject({ action: "drag" });
  });
});

describe("trackpad and pencil", () => {
  it("turns a two-finger pinch into zoom", () => {
    expect(mapTwoFingerGesture({ dx: 0, dy: 0, scale: 1.2 })).toMatchObject({ kind: "pinch" });
    expect(mapTwoFingerGesture({ dx: 0, dy: 0, scale: 1.2 })?.deltaY).toBeLessThan(0);
  });

  it("passes two-finger scroll deltas through", () => {
    expect(mapTwoFingerGesture({ dx: 4, dy: -12, scale: 1 })).toEqual({ kind: "scroll", deltaX: 4, deltaY: -12 });
    expect(mapTwoFingerGesture({ dx: 0, dy: 0, scale: 1 })).toBeNull();
  });

  it("supports Apple Pencil hover with clamped pressure", () => {
    const hover = mapPencilHover({ x: 50, y: 50, width: 100, height: 100, pressure: 3, tiltX: 10, tiltY: -4 });
    expect(hover.kind).toBe("hover");
    expect(hover.pressure).toBe(1);
    expect(hover.x).toBe(33098);
    expect(hover.tiltY).toBe(-4);
  });
});
