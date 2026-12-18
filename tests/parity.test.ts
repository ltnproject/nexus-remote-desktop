import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { decodeHeader, encodeFrame } from "@nexus/protocol";

interface FrameFixture {
  name: string;
  channel: number;
  opcode: number;
  seq: number;
  flags: number;
  payloadHex: string;
  expectedHex: string;
}

const fixtures: FrameFixture[] = JSON.parse(
  readFileSync(resolve(process.cwd(), "tests/fixtures/frames.json"), "utf8"),
);

const unhex = (value: string) => Uint8Array.from(Buffer.from(value, "hex"));
const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

describe("cross-language frame fixtures", () => {
  it("are present and cover every channel family", () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(5);
    expect(new Set(fixtures.map((fixture) => fixture.channel)).size).toBeGreaterThanOrEqual(4);
  });

  for (const fixture of fixtures) {
    it(`encodes ${fixture.name} identically`, () => {
      const encoded = encodeFrame({
        channel: fixture.channel as never,
        opcode: fixture.opcode as never,
        seq: fixture.seq,
        flags: fixture.flags,
        payload: unhex(fixture.payloadHex),
      });

      expect(toHex(encoded)).toBe(fixture.expectedHex);

      const header = decodeHeader(encoded);
      expect(header.channel).toBe(fixture.channel);
      expect(header.opcode).toBe(fixture.opcode);
      expect(header.seq).toBe(fixture.seq);
      expect(header.flags).toBe(fixture.flags);
      expect(header.payloadLength).toBe(fixture.payloadHex.length / 2);
    });
  }
});
