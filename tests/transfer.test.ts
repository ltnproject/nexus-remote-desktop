import { describe, expect, it } from "vitest";
import {
  FileReceiver,
  TransferError,
  iterChunks,
  planTransfer,
  sha256Hex,
  windowIndices,
  type SliceSource,
} from "@nexus/protocol";

function sourceFrom(bytes: Uint8Array): SliceSource {
  return {
    size: bytes.byteLength,
    slice(start: number, end: number) {
      return { arrayBuffer: async () => bytes.slice(start, end).buffer as ArrayBuffer };
    },
  };
}

function sample(bytes: number): Uint8Array {
  const out = new Uint8Array(bytes);
  for (let i = 0; i < bytes; i += 1) out[i] = (i * 17 + 3) & 0xff;
  return out;
}

describe("transfer plan", () => {
  it("computes chunk counts and the tail size", () => {
    expect(planTransfer(1000, 256)).toEqual({ size: 1000, chunkSize: 256, totalChunks: 4, lastChunkSize: 232 });
    expect(planTransfer(0, 256)).toEqual({ size: 0, chunkSize: 256, totalChunks: 1, lastChunkSize: 0 });
    expect(planTransfer(512, 256).lastChunkSize).toBe(256);
    expect(() => planTransfer(-1)).toThrow();
    expect(() => planTransfer(10, 0)).toThrow();
  });

  it("provides a bounded send window", () => {
    expect(windowIndices(10, 0, 3)).toEqual([0, 1, 2]);
    expect(windowIndices(10, 8, 3)).toEqual([8, 9]);
    expect(windowIndices(10, 10, 3)).toEqual([]);
  });
});

describe("chunk iteration", () => {
  it("yields every chunk with offsets that reconstruct the input", async () => {
    const bytes = sample(1000);
    const chunks = [];
    for await (const chunk of iterChunks(sourceFrom(bytes), 256)) chunks.push(chunk);
    expect(chunks.map((c) => c.data.byteLength)).toEqual([256, 256, 256, 232]);
    expect(chunks.map((c) => c.offset)).toEqual([0, 256, 512, 768]);
    const joined = new Uint8Array(1000);
    for (const chunk of chunks) joined.set(chunk.data, chunk.offset);
    expect([...joined]).toEqual([...bytes]);
  });
});

describe("FileReceiver", () => {
  it("accepts out-of-order chunks and verifies SHA-256", async () => {
    const bytes = sample(700);
    const hash = await sha256Hex(bytes);
    const plan = planTransfer(bytes.byteLength, 256);
    const receiver = new FileReceiver({ size: bytes.byteLength, sha256: hash, chunkSize: 256 });

    receiver.accept(2, bytes.slice(512, 700));
    receiver.accept(0, bytes.slice(0, 256));
    expect(receiver.complete).toBe(false);
    expect(receiver.progress).toMatchObject({ receivedChunks: 2, totalChunks: 3, totalBytes: 700 });

    receiver.accept(1, bytes.slice(256, 512));
    expect(receiver.complete).toBe(true);
    expect([...receiver.assemble()]).toEqual([...bytes]);
    await expect(receiver.verify()).resolves.toEqual({ ok: true, actualHash: hash });
    expect(plan.totalChunks).toBe(3);
  });

  it("rejects duplicates, bad indices and bad chunk sizes", async () => {
    const bytes = sample(300);
    const hash = await sha256Hex(bytes);
    const receiver = new FileReceiver({ size: 300, sha256: hash, chunkSize: 256 });
    receiver.accept(0, bytes.slice(0, 256));
    expect(() => receiver.accept(0, bytes.slice(0, 256))).toThrow(TransferError);
    expect(() => receiver.accept(2, new Uint8Array(0))).toThrow(/outside/);
    expect(() => receiver.accept(1, new Uint8Array(10))).toThrow(/expected 44/);
    expect(() => receiver.assemble()).toThrow(/before all chunks/);
  });

  it("reports a hash mismatch without throwing", async () => {
    const bytes = sample(64);
    const receiver = new FileReceiver({ size: 64, sha256: "00".repeat(32), chunkSize: 64 });
    receiver.accept(0, bytes);
    const result = await receiver.verify();
    expect(result.ok).toBe(false);
    expect(result.actualHash).toHaveLength(64);
  });
});
