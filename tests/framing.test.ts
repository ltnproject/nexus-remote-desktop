import { describe, expect, it } from "vitest";
import {
  CHANNEL,
  FLAG,
  FrameDecoder,
  HEADER_SIZE,
  OPCODE,
  ProtocolError,
  Reassembler,
  decodeHeader,
  encodeFrame,
  encodeFragments,
  fragment,
} from "@nexus/protocol";

function payloadOf(length: number, seed = 1): Uint8Array {
  const out = new Uint8Array(length);
  for (let i = 0; i < length; i += 1) out[i] = (i * 31 + seed) & 0xff;
  return out;
}

describe("frame encoding", () => {
  it("round-trips header fields", () => {
    const payload = payloadOf(64);
    const encoded = encodeFrame({ channel: CHANNEL.INPUT, opcode: OPCODE.DATA, seq: 42, flags: FLAG.KEYFRAME, payload });
    expect(encoded.byteLength).toBe(HEADER_SIZE + 64);

    const header = decodeHeader(encoded);
    expect(header).toEqual({ channel: CHANNEL.INPUT, opcode: OPCODE.DATA, seq: 42, flags: FLAG.KEYFRAME, payloadLength: 64 });
  });

  it("rejects oversized payloads and unknown channels", () => {
    expect(() => encodeFrame({ channel: CHANNEL.FILE, payload: new Uint8Array(1024 * 1024 + 1) })).toThrow(ProtocolError);
    expect(() => encodeFrame({ channel: 9 as never, payload: new Uint8Array(1) })).toThrow(/unknown channel/);
  });
});

describe("FrameDecoder", () => {
  it("decodes frames split across arbitrary chunks", () => {
    const first = encodeFrame({ channel: CHANNEL.TERMINAL, seq: 1, payload: new TextEncoder().encode("hello") });
    const second = encodeFrame({ channel: CHANNEL.CLIPBOARD, seq: 2, payload: new TextEncoder().encode("clip") });
    const stream = new Uint8Array(first.byteLength + second.byteLength);
    stream.set(first, 0);
    stream.set(second, first.byteLength);

    const decoder = new FrameDecoder();
    const frames = [];
    for (let i = 0; i < stream.byteLength; i += 5) {
      decoder.push(stream.slice(i, i + 5));
      frames.push(...decoder.read());
    }
    expect(frames).toHaveLength(2);
    expect(new TextDecoder().decode(frames[0].payload)).toBe("hello");
    expect(new TextDecoder().decode(frames[1].payload)).toBe("clip");
    expect(decoder.bufferedBytes).toBe(0);
  });

  it("throws on bad magic", () => {
    const encoded = encodeFrame({ channel: CHANNEL.AUDIO, payload: new Uint8Array(0) });
    encoded[0] = 0x00;
    expect(() => decodeHeader(encoded)).toThrowError(ProtocolError);
    try {
      decodeHeader(encoded);
    } catch (error) {
      expect((error as ProtocolError).code).toBe("bad-magic");
    }
  });
});

describe("fragmentation", () => {
  it("splits large payloads and flags the final frame", () => {
    const payload = payloadOf(100);
    const frames = fragment(payload, { channel: CHANNEL.FILE, mtu: 30, startSeq: 7 });
    expect(frames).toHaveLength(4);
    expect(frames.slice(0, 3).every((frame) => (frame.flags & FLAG.LAST) === 0)).toBe(true);
    expect(frames[3].flags & FLAG.LAST).toBe(FLAG.LAST);
    expect(frames.map((f) => f.seq)).toEqual([7, 8, 9, 10]);
  });

  it("encodes fragments that a decoder can read back", () => {
    const payload = payloadOf(90);
    const encoded = encodeFragments(payload, { channel: CHANNEL.TERMINAL, mtu: 16 });
    const decoder = new FrameDecoder();
    decoder.push(encoded.reduce((acc, part) => {
      const merged = new Uint8Array(acc.byteLength + part.byteLength);
      merged.set(acc, 0);
      merged.set(part, acc.byteLength);
      return merged;
    }, new Uint8Array(0)));
    expect(decoder.read()).toHaveLength(6);
  });

  it("reassembles out-of-order fragments", () => {
    const payload = payloadOf(120, 9);
    const frames = fragment(payload, { channel: CHANNEL.FILE, mtu: 32 });
    const reassembler = new Reassembler();
    const shuffled = [frames[2], frames[0], frames[3], frames[1]];
    let result: Uint8Array | null = null;
    for (const frame of shuffled) result = reassembler.add(frame) ?? result;
    expect(result).not.toBeNull();
    expect([...(result as Uint8Array)]).toEqual([...payload]);
  });

  it("waits for missing fragments instead of failing on an early LAST frame", () => {
    const frames = fragment(payloadOf(64), { channel: CHANNEL.FILE, mtu: 16 });
    const reassembler = new Reassembler();
    expect(reassembler.add(frames[0])).toBeNull();
    expect(reassembler.add(frames[2])).toBeNull();
    expect(reassembler.add(frames[3])).toBeNull();
    const complete = reassembler.add(frames[1]);
    expect(complete).not.toBeNull();
    expect(complete?.byteLength).toBe(64);
  });

  it("guards its memory budget", () => {
    const reassembler = new Reassembler(16);
    const frames = fragment(payloadOf(64), { channel: CHANNEL.FILE, mtu: 16 });
    expect(() => reassembler.add(frames[0])).not.toThrow();
    expect(() => {
      reassembler.add(frames[1]);
      reassembler.add(frames[2]);
    }).toThrowError(/limit exceeded/);
  });
});
