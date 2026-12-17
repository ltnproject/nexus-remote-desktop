/**
 * NEXUS DataChannel framing.
 *
 * Every WebRTC DataChannel payload is wrapped in a fixed 16-byte header so a
 * single multiplexed channel can be demultiplexed, and so large payloads
 * (file chunks, terminal output) can be fragmented with a LAST flag.
 *
 *  0..1   magic 0x4E58 ("NX")
 *  2      version (1)
 *  3      channel id
 *  4      flags
 *  5      opcode
 *  6..7   reserved (0)
 *  8..11  sequence (u32, big endian)
 *  12..15 payload length (u32, big endian)
 *  16..   payload
 */

export const FRAME_MAGIC = 0x4e58;
export const FRAME_VERSION = 1;
export const HEADER_SIZE = 16;
export const MAX_PAYLOAD = 1024 * 1024; // 1 MiB per frame
export const DEFAULT_MTU = 16 * 1024;

export const CHANNEL = {
  VIDEO: 0,
  AUDIO: 1,
  INPUT: 2,
  FILE: 3,
  CLIPBOARD: 4,
  TERMINAL: 5,
  CONTROL: 6,
} as const;

export type ChannelId = (typeof CHANNEL)[keyof typeof CHANNEL];

export const OPCODE = {
  DATA: 0,
  OPEN: 1,
  CLOSE: 2,
  ACK: 3,
  ERROR: 4,
} as const;

export type Opcode = (typeof OPCODE)[keyof typeof OPCODE];

export const FLAG = {
  LAST: 1 << 0,
  KEYFRAME: 1 << 1,
  RESET: 1 << 2,
} as const;

export type ProtocolErrorCode =
  | "bad-magic"
  | "bad-version"
  | "oversize"
  | "truncated"
  | "bad-channel"
  | "reassembly-overflow"
  | "reassembly-gap";

export class ProtocolError extends Error {
  readonly code: ProtocolErrorCode;

  constructor(code: ProtocolErrorCode, message: string) {
    super(message);
    this.name = "ProtocolError";
    this.code = code;
  }
}

export interface Frame {
  channel: ChannelId;
  opcode: Opcode;
  seq: number;
  flags: number;
  payload: Uint8Array;
}

export interface EncodeOptions {
  channel: ChannelId;
  opcode?: Opcode;
  seq?: number;
  flags?: number;
  payload?: Uint8Array;
}

function assertChannel(channel: number): asserts channel is ChannelId {
  if (!Number.isInteger(channel) || channel < 0 || channel > 6) {
    throw new ProtocolError("bad-channel", `unknown channel ${channel}`);
  }
}

export function encodeFrame(options: EncodeOptions): Uint8Array {
  const { channel, opcode = OPCODE.DATA, seq = 0, flags = 0, payload = new Uint8Array(0) } = options;
  assertChannel(channel);
  if (payload.byteLength > MAX_PAYLOAD) {
    throw new ProtocolError("oversize", `payload ${payload.byteLength} exceeds ${MAX_PAYLOAD}`);
  }
  if (!Number.isInteger(seq) || seq < 0 || seq > 0xffffffff) {
    throw new ProtocolError("truncated", `invalid sequence ${seq}`);
  }
  const out = new Uint8Array(HEADER_SIZE + payload.byteLength);
  const view = new DataView(out.buffer);
  view.setUint16(0, FRAME_MAGIC, false);
  view.setUint8(2, FRAME_VERSION);
  view.setUint8(3, channel);
  view.setUint8(4, flags);
  view.setUint8(5, opcode);
  view.setUint16(6, 0, false);
  view.setUint32(8, seq, false);
  view.setUint32(12, payload.byteLength, false);
  out.set(payload, HEADER_SIZE);
  return out;
}

export interface FrameHeader {
  channel: ChannelId;
  opcode: number;
  seq: number;
  flags: number;
  payloadLength: number;
}

export function decodeHeader(bytes: Uint8Array, offset = 0): FrameHeader {
  if (bytes.byteLength - offset < HEADER_SIZE) {
    throw new ProtocolError("truncated", "header needs 16 bytes");
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset + offset, HEADER_SIZE);
  const magic = view.getUint16(0, false);
  if (magic !== FRAME_MAGIC) {
    throw new ProtocolError("bad-magic", `expected 0x4e58, got 0x${magic.toString(16)}`);
  }
  const version = view.getUint8(2);
  if (version !== FRAME_VERSION) {
    throw new ProtocolError("bad-version", `unsupported frame version ${version}`);
  }
  const channel = view.getUint8(3);
  assertChannel(channel);
  const payloadLength = view.getUint32(12, false);
  if (payloadLength > MAX_PAYLOAD) {
    throw new ProtocolError("oversize", `declared payload ${payloadLength} exceeds ${MAX_PAYLOAD}`);
  }
  return {
    channel,
    opcode: view.getUint8(5),
    seq: view.getUint32(8, false),
    flags: view.getUint8(4),
    payloadLength,
  };
}

/** Incremental decoder for stream-style transports (SCTP byte stream, TCP). */
export class FrameDecoder {
  private buffer: Uint8Array = new Uint8Array(0);

  constructor(private readonly maxBufferedBytes = 8 * 1024 * 1024) {}

  push(chunk: Uint8Array): void {
    if (this.buffer.byteLength + chunk.byteLength > this.maxBufferedBytes) {
      throw new ProtocolError("reassembly-overflow", "decoder buffer limit exceeded");
    }
    const merged = new Uint8Array(this.buffer.byteLength + chunk.byteLength);
    merged.set(this.buffer, 0);
    merged.set(chunk, this.buffer.byteLength);
    this.buffer = merged;
  }

  /** Pulls every complete frame currently buffered. */
  read(): Frame[] {
    const frames: Frame[] = [];
    let offset = 0;
    while (this.buffer.byteLength - offset >= HEADER_SIZE) {
      const header = decodeHeader(this.buffer, offset);
      const total = HEADER_SIZE + header.payloadLength;
      if (this.buffer.byteLength - offset < total) break;
      const payload = this.buffer.slice(offset + HEADER_SIZE, offset + total);
      frames.push({
        channel: header.channel,
        opcode: header.opcode as Opcode,
        seq: header.seq,
        flags: header.flags,
        payload,
      });
      offset += total;
    }
    if (offset > 0) this.buffer = this.buffer.slice(offset);
    return frames;
  }

  get bufferedBytes(): number {
    return this.buffer.byteLength;
  }
}

export interface FragmentOptions {
  channel: ChannelId;
  opcode?: Opcode;
  mtu?: number;
  startSeq?: number;
  flags?: number;
}

/** Splits a payload into ordered frames, setting LAST on the final frame. */
export function fragment(payload: Uint8Array, options: FragmentOptions): Frame[] {
  const { channel, opcode = OPCODE.DATA, startSeq = 0 } = options;
  const mtu = options.mtu ?? DEFAULT_MTU;
  if (!Number.isInteger(mtu) || mtu <= 0 || mtu > MAX_PAYLOAD) {
    throw new ProtocolError("oversize", `invalid mtu ${mtu}`);
  }
  const frames: Frame[] = [];
  const total = payload.byteLength;
  if (total === 0) {
    return [{ channel, opcode, seq: startSeq, flags: (options.flags ?? 0) | FLAG.LAST, payload: new Uint8Array(0) }];
  }
  let index = 0;
  for (let offset = 0; offset < total; offset += mtu) {
    const end = Math.min(offset + mtu, total);
    const last = end >= total;
    frames.push({
      channel,
      opcode,
      seq: startSeq + index,
      flags: (options.flags ?? 0) | (last ? FLAG.LAST : 0),
      payload: payload.slice(offset, end),
    });
    index += 1;
  }
  return frames;
}

export function encodeFragments(payload: Uint8Array, options: FragmentOptions): Uint8Array[] {
  return fragment(payload, options).map((frame) => encodeFrame(frame));
}

interface Assembly {
  parts: Map<number, Uint8Array>;
  bytes: number;
  firstSeq: number;
  lastSeq?: number;
}

/** Reassembles fragmented frames per channel, guarding total memory. */
export class Reassembler {
  private assemblies = new Map<ChannelId, Assembly>();

  constructor(private readonly maxBytes = 8 * 1024 * 1024) {}

  add(frame: Frame): Uint8Array | null {
    let assembly = this.assemblies.get(frame.channel);
    if (!assembly) {
      assembly = { parts: new Map(), bytes: 0, firstSeq: frame.seq };
      this.assemblies.set(frame.channel, assembly);
    }
    if (assembly.parts.has(frame.seq)) return null;
    assembly.parts.set(frame.seq, frame.payload);
    assembly.bytes += frame.payload.byteLength;
    if (assembly.bytes > this.maxBytes) {
      this.assemblies.delete(frame.channel);
      throw new ProtocolError("reassembly-overflow", "reassembled payload limit exceeded");
    }
    if ((frame.flags & FLAG.LAST) !== 0) assembly.lastSeq = frame.seq;
    // Fragments may arrive out of order, so only complete once LAST is known
    // and every sequence from the first received fragment through LAST exists.
    if (assembly.lastSeq === undefined) return null;

    const ordered = [...assembly.parts.entries()].filter(([seq]) => seq <= (assembly.lastSeq as number)).sort((a, b) => a[0] - b[0]);
    const start = ordered[0]?.[0] ?? 0;
    const end = assembly.lastSeq;
    if (ordered.length !== end - start + 1) return null;
    for (let i = 0; i < ordered.length; i += 1) {
      if (ordered[i][0] !== start + i) return null;
    }

    const out = new Uint8Array(ordered.reduce((sum, [, part]) => sum + part.byteLength, 0));
    let offset = 0;
    for (const [, part] of ordered) {
      out.set(part, offset);
      offset += part.byteLength;
    }
    this.assemblies.delete(frame.channel);
    return out;
  }

  reset(channel?: ChannelId): void {
    if (channel === undefined) this.assemblies.clear();
    else this.assemblies.delete(channel);
  }
}
