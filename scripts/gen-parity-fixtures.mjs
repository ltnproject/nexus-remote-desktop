// Regenerates tests/fixtures/frames.json from the TypeScript reference encoder.
// The Rust crate asserts against the same file, so both implementations are
// pinned to identical bytes. Run: node scripts/gen-parity-fixtures.mjs
import { build } from "esbuild";
import { writeFile, mkdir } from "node:fs/promises";

const outfile = "/tmp/nexus-framing.mjs";
await build({
  entryPoints: ["shared-protocol/src/framing.ts"],
  bundle: true,
  format: "esm",
  platform: "neutral",
  outfile,
  logLevel: "silent",
});

const { encodeFrame } = await import(`${outfile}?v=${Date.now()}`);

const cases = [
  { name: "empty video keyframe", channel: 0, opcode: 1, seq: 0, flags: 2, payload: "" },
  { name: "input pointer", channel: 2, opcode: 3, seq: 42, flags: 0, payload: "00ff10" },
  { name: "terminal last fragment", channel: 5, opcode: 1, seq: 4294967295, flags: 1, payload: "68656c6c6f" },
  { name: "file reset", channel: 3, opcode: 9, seq: 7, flags: 4, payload: "000102030405060708090a0b0c0d0e0f" },
  { name: "clipboard utf8", channel: 4, opcode: 2, seq: 1, flags: 3, payload: "4e4558555320e29c93" },
];

const toHex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

const fixtures = cases.map((testCase) => {
  const payload = Uint8Array.from(Buffer.from(testCase.payload, "hex"));
  const encoded = encodeFrame({
    channel: testCase.channel,
    opcode: testCase.opcode,
    seq: testCase.seq,
    flags: testCase.flags,
    payload,
  });
  return {
    name: testCase.name,
    channel: testCase.channel,
    opcode: testCase.opcode,
    seq: testCase.seq,
    flags: testCase.flags,
    payloadHex: testCase.payload,
    expectedHex: toHex(encoded),
  };
});

await mkdir("tests/fixtures", { recursive: true });
await writeFile("tests/fixtures/frames.json", `${JSON.stringify(fixtures, null, 2)}\n`);
console.log(`wrote ${fixtures.length} frame fixtures`);
