/**
 * Browser/pointer event → NEXUS input event mapping.
 *
 * Produces hardware scancodes (Windows Set 1) plus a modifier mask. The host
 * translates scancodes to SendInput (Windows) or CGEvent with the
 * `kCGEventSourceStateHIDSystemState` source (macOS).
 */

export const MODIFIER = {
  SHIFT: 1 << 0,
  CONTROL: 1 << 1,
  ALT: 1 << 2,
  META: 1 << 3,
  CAPS_LOCK: 1 << 4,
} as const;

export type ModifierMask = number;

/** Windows Set 1 make codes. Extended keys carry `SCANCODE_EXTENDED`. */
export const SCANCODE_EXTENDED = 0xe000;

export const SCANCODES: Record<string, number> = {
  Escape: 0x01,
  Digit1: 0x02,
  Digit2: 0x03,
  Digit3: 0x04,
  Digit4: 0x05,
  Digit5: 0x06,
  Digit6: 0x07,
  Digit7: 0x08,
  Digit8: 0x09,
  Digit9: 0x0a,
  Digit0: 0x0b,
  Minus: 0x0c,
  Equal: 0x0d,
  Backspace: 0x0e,
  Tab: 0x0f,
  KeyQ: 0x10,
  KeyW: 0x11,
  KeyE: 0x12,
  KeyR: 0x13,
  KeyT: 0x14,
  KeyY: 0x15,
  KeyU: 0x16,
  KeyI: 0x17,
  KeyO: 0x18,
  KeyP: 0x19,
  BracketLeft: 0x1a,
  BracketRight: 0x1b,
  Enter: 0x1c,
  ControlLeft: 0x1d,
  KeyA: 0x1e,
  KeyS: 0x1f,
  KeyD: 0x20,
  KeyF: 0x21,
  KeyG: 0x22,
  KeyH: 0x23,
  KeyJ: 0x24,
  KeyK: 0x25,
  KeyL: 0x26,
  Semicolon: 0x27,
  Quote: 0x28,
  Backquote: 0x29,
  ShiftLeft: 0x2a,
  Backslash: 0x2b,
  KeyZ: 0x2c,
  KeyX: 0x2d,
  KeyC: 0x2e,
  KeyV: 0x2f,
  KeyB: 0x30,
  KeyN: 0x31,
  KeyM: 0x32,
  Comma: 0x33,
  Period: 0x34,
  Slash: 0x35,
  ShiftRight: 0x36,
  NumpadMultiply: 0x37,
  AltLeft: 0x38,
  Space: 0x39,
  CapsLock: 0x3a,
  F1: 0x3b,
  F2: 0x3c,
  F3: 0x3d,
  F4: 0x3e,
  F5: 0x3f,
  F6: 0x40,
  F7: 0x41,
  F8: 0x42,
  F9: 0x43,
  F10: 0x44,
  NumLock: 0x45,
  ScrollLock: 0x46,
  Numpad7: 0x47,
  Numpad8: 0x48,
  Numpad9: 0x49,
  NumpadSubtract: 0x4a,
  Numpad4: 0x4b,
  Numpad5: 0x4c,
  Numpad6: 0x4d,
  NumpadAdd: 0x4e,
  Numpad1: 0x4f,
  Numpad2: 0x50,
  Numpad3: 0x51,
  Numpad0: 0x52,
  NumpadDecimal: 0x53,
  F11: 0x57,
  F12: 0x58,
  F13: 0x64,
  F14: 0x65,
  F15: 0x66,
  F16: 0x67,
  F17: 0x68,
  F18: 0x69,
  F19: 0x6a,
  F20: 0x6b,
  // Extended
  ArrowUp: 0x48 | SCANCODE_EXTENDED,
  ArrowDown: 0x50 | SCANCODE_EXTENDED,
  ArrowLeft: 0x4b | SCANCODE_EXTENDED,
  ArrowRight: 0x4d | SCANCODE_EXTENDED,
  Insert: 0x52 | SCANCODE_EXTENDED,
  Delete: 0x53 | SCANCODE_EXTENDED,
  Home: 0x47 | SCANCODE_EXTENDED,
  End: 0x4f | SCANCODE_EXTENDED,
  PageUp: 0x49 | SCANCODE_EXTENDED,
  PageDown: 0x51 | SCANCODE_EXTENDED,
  ControlRight: 0x1d | SCANCODE_EXTENDED,
  AltRight: 0x38 | SCANCODE_EXTENDED,
  MetaLeft: 0x5b | SCANCODE_EXTENDED,
  MetaRight: 0x5c | SCANCODE_EXTENDED,
  ContextMenu: 0x5d | SCANCODE_EXTENDED,
  NumpadEnter: 0x1c | SCANCODE_EXTENDED,
  NumpadDivide: 0x35 | SCANCODE_EXTENDED,
  PrintScreen: 0x37 | SCANCODE_EXTENDED,
  Pause: 0x45 | SCANCODE_EXTENDED,
  AudioVolumeMute: 0x20 | SCANCODE_EXTENDED,
  AudioVolumeDown: 0x2e | SCANCODE_EXTENDED,
  AudioVolumeUp: 0x30 | SCANCODE_EXTENDED,
};

export interface KeyEventLike {
  code: string;
  key?: string;
  repeat?: boolean;
  shiftKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
  capsLock?: boolean;
}

export interface KeyInput {
  kind: "key";
  action: "down" | "up";
  scancode: number;
  extended: boolean;
  modifierMask: ModifierMask;
  repeat: boolean;
  /** Unicode fallback for layouts the scancode table cannot express. */
  unicode?: number;
}

export interface PointerInput {
  kind: "pointer";
  action: "move" | "down" | "up" | "drag";
  /** Absolute, 0..65535 in the virtual-desktop coordinate space. */
  x: number;
  y: number;
  button: 0 | 1 | 2;
  modifierMask: ModifierMask;
}

export interface WheelInput {
  kind: "wheel";
  deltaX: number;
  deltaY: number;
  modifierMask: ModifierMask;
}

export interface HoverInput {
  kind: "hover";
  x: number;
  y: number;
  pressure: number;
  tiltX: number;
  tiltY: number;
}

export type InputEvent = KeyInput | PointerInput | WheelInput | HoverInput;

export function modifierMask(event: {
  shiftKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
  capsLock?: boolean;
}): ModifierMask {
  let mask = 0;
  if (event.shiftKey) mask |= MODIFIER.SHIFT;
  if (event.ctrlKey) mask |= MODIFIER.CONTROL;
  if (event.altKey) mask |= MODIFIER.ALT;
  if (event.metaKey) mask |= MODIFIER.META;
  if (event.capsLock) mask |= MODIFIER.CAPS_LOCK;
  return mask;
}

export function mapKeyEvent(event: KeyEventLike, action: "down" | "up"): KeyInput | null {
  const base = SCANCODES[event.code];
  const mask = modifierMask(event);
  const unrepeatable = action === "down" && event.repeat === true;

  if (base !== undefined) {
    return {
      kind: "key",
      action,
      scancode: base & 0xff,
      extended: (base & SCANCODE_EXTENDED) !== 0,
      modifierMask: mask,
      repeat: unrepeatable,
    };
  }

  if (event.key && [...event.key].length === 1) {
    const unicode = event.key.codePointAt(0) ?? 0;
    if (unicode > 0) {
      return {
        kind: "key",
        action,
        scancode: 0,
        extended: false,
        modifierMask: mask,
        repeat: unrepeatable,
        unicode,
      };
    }
  }
  return null;
}

function toAbsolute(value: number, extent: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(extent) || extent <= 1) return 0;
  const clamped = Math.min(Math.max(value, 0), extent - 1);
  return Math.round((clamped / (extent - 1)) * 0xffff);
}

export interface PointerEventLike {
  type: "move" | "down" | "up" | "drag" | "wheel";
  x: number;
  y: number;
  width: number;
  height: number;
  button?: number;
  deltaX?: number;
  deltaY?: number;
  shiftKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
}

export function mapPointerEvent(event: PointerEventLike): PointerInput | WheelInput | null {
  const mask = modifierMask(event);
  const x = toAbsolute(event.x, event.width);
  const y = toAbsolute(event.y, event.height);

  if (event.type === "wheel") {
    const deltaX = Math.round(event.deltaX ?? 0);
    const deltaY = Math.round(event.deltaY ?? 0);
    if (deltaX === 0 && deltaY === 0) return null;
    return { kind: "wheel", deltaX, deltaY, modifierMask: mask };
  }

  const rawButton = event.button ?? 0;
  const button = (rawButton === 1 ? 1 : rawButton === 2 ? 2 : 0) as 0 | 1 | 2;
  const action: PointerInput["action"] =
    event.type === "down" ? "down" : event.type === "up" ? "up" : event.type === "drag" ? "drag" : "move";
  return { kind: "pointer", action, x, y, button, modifierMask: mask };
}

export interface TwoFingerSample {
  dx: number;
  dy: number;
  /** Ratio between current and previous finger spread; 1 means no pinch. */
  scale?: number;
}

export function mapTwoFingerGesture(
  sample: TwoFingerSample,
  threshold = 0.02,
): { kind: "scroll"; deltaX: number; deltaY: number } | { kind: "pinch"; deltaY: number } | null {
  const scale = sample.scale ?? 1;
  if (Math.abs(scale - 1) >= threshold) {
    return { kind: "pinch", deltaY: Math.round((1 - scale) * 600) };
  }
  const dx = Math.round(sample.dx);
  const dy = Math.round(sample.dy);
  if (dx === 0 && dy === 0) return null;
  return { kind: "scroll", deltaX: dx, deltaY: dy };
}

export interface PencilHoverLike {
  x: number;
  y: number;
  width: number;
  height: number;
  pressure?: number;
  tiltX?: number;
  tiltY?: number;
}

export function mapPencilHover(event: PencilHoverLike): HoverInput {
  const clamp = (value: number) => Math.min(1, Math.max(0, value));
  return {
    kind: "hover",
    x: toAbsolute(event.x, event.width),
    y: toAbsolute(event.y, event.height),
    pressure: clamp(event.pressure ?? 0),
    tiltX: event.tiltX ?? 0,
    tiltY: event.tiltY ?? 0,
  };
}
