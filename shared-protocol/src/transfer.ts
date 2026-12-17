/**
 * Chunked file transfer over an encrypted DataChannel with SHA-256
 * verification at completion.
 */

import { ProtocolError } from "./framing";
import { sha256, toHex } from "./pairing";

export const DEFAULT_CHUNK_SIZE = 256 * 1024;
export const MAX_CHUNK_SIZE = 4 * 1024 * 1024;

export interface TransferPlan {
  size: number;
  chunkSize: number;
  totalChunks: number;
  lastChunkSize: number;
}

export interface SliceSource {
  size: number;
  slice(start: number, end: number): { arrayBuffer(): Promise<ArrayBuffer> };
}

export function planTransfer(size: number, chunkSize = DEFAULT_CHUNK_SIZE): TransferPlan {
  if (!Number.isInteger(size) || size < 0) throw new RangeError("size must be a non-negative integer");
  if (!Number.isInteger(chunkSize) || chunkSize <= 0 || chunkSize > MAX_CHUNK_SIZE) {
    throw new RangeError(`chunkSize must be 1..${MAX_CHUNK_SIZE}`);
  }
  if (size === 0) return { size, chunkSize, totalChunks: 1, lastChunkSize: 0 };
  const totalChunks = Math.ceil(size / chunkSize);
  return { size, chunkSize, totalChunks, lastChunkSize: size - (totalChunks - 1) * chunkSize };
}

export async function sha256Hex(data: Uint8Array | ArrayBuffer): Promise<string> {
  return toHex(await sha256(data));
}

export async function hashSliceSource(source: SliceSource, chunkSize = DEFAULT_CHUNK_SIZE): Promise<string> {
  const plan = planTransfer(source.size, chunkSize);
  const joined = new Uint8Array(source.size);
  let offset = 0;
  for (let index = 0; index < plan.totalChunks; index += 1) {
    const start = index * plan.chunkSize;
    const end = Math.min(start + plan.chunkSize, source.size);
    if (end > start) {
      const bytes = new Uint8Array(await source.slice(start, end).arrayBuffer());
      joined.set(bytes, offset);
      offset += bytes.byteLength;
    }
  }
  return sha256Hex(joined.slice(0, offset));
}

export interface Chunk {
  index: number;
  offset: number;
  data: Uint8Array;
}

export async function* iterChunks(source: SliceSource, chunkSize = DEFAULT_CHUNK_SIZE): AsyncGenerator<Chunk> {
  const plan = planTransfer(source.size, chunkSize);
  for (let index = 0; index < plan.totalChunks; index += 1) {
    const offset = index * plan.chunkSize;
    const end = Math.min(offset + plan.chunkSize, source.size);
    const data = end === offset ? new Uint8Array(0) : new Uint8Array(await source.slice(offset, end).arrayBuffer());
    yield { index, offset, data };
  }
}

export class TransferError extends Error {
  constructor(
    readonly code: "duplicate" | "out-of-range" | "size-mismatch" | "hash-mismatch" | "incomplete",
    message: string,
  ) {
    super(message);
    this.name = "TransferError";
  }
}

export interface ReceiverMeta {
  size: number;
  sha256: string;
  chunkSize?: number;
}

/** Host or client side sink. Chunks may arrive out of order on unordered channels. */
export class FileReceiver {
  readonly plan: TransferPlan;
  private readonly chunks: (Uint8Array | undefined)[];
  private received = 0;
  private bytes = 0;

  constructor(private readonly meta: ReceiverMeta) {
    this.plan = planTransfer(meta.size, meta.chunkSize ?? DEFAULT_CHUNK_SIZE);
    this.chunks = new Array(this.plan.totalChunks).fill(undefined);
  }

  get progress(): { receivedChunks: number; totalChunks: number; bytes: number; totalBytes: number } {
    return {
      receivedChunks: this.received,
      totalChunks: this.plan.totalChunks,
      bytes: this.bytes,
      totalBytes: this.plan.size,
    };
  }

  accept(index: number, data: Uint8Array): void {
    if (!Number.isInteger(index) || index < 0 || index >= this.plan.totalChunks) {
      throw new TransferError("out-of-range", `chunk ${index} outside 0..${this.plan.totalChunks - 1}`);
    }
    if (this.chunks[index]) throw new TransferError("duplicate", `chunk ${index} already received`);
    const expected = index === this.plan.totalChunks - 1 ? this.plan.lastChunkSize : this.plan.chunkSize;
    if (data.byteLength !== expected) {
      throw new TransferError("size-mismatch", `chunk ${index} is ${data.byteLength} bytes, expected ${expected}`);
    }
    this.chunks[index] = data;
    this.received += 1;
    this.bytes += data.byteLength;
  }

  get complete(): boolean {
    return this.received === this.plan.totalChunks;
  }

  assemble(): Uint8Array {
    if (!this.complete) throw new TransferError("incomplete", "cannot assemble before all chunks arrive");
    const out = new Uint8Array(this.plan.size);
    let offset = 0;
    for (const chunk of this.chunks) {
      const data = chunk ?? new Uint8Array(0);
      out.set(data, offset);
      offset += data.byteLength;
    }
    return out;
  }

  async verify(): Promise<{ ok: boolean; actualHash: string }> {
    const bytes = this.assemble();
    const actualHash = await sha256Hex(bytes);
    return { ok: actualHash.toLowerCase() === this.meta.sha256.toLowerCase(), actualHash };
  }
}

/** Sliding window of chunk indices for a bounded number of in-flight sends. */
export function windowIndices(totalChunks: number, nextStart: number, window: number): number[] {
  if (totalChunks <= 0 || window <= 0 || nextStart >= totalChunks) return [];
  const start = Math.max(0, nextStart);
  return Array.from({ length: Math.min(window, totalChunks - start) }, (_, i) => start + i);
}

export function assertChunkWithinPlan(plan: TransferPlan, index: number, length: number): void {
  const expected = index === plan.totalChunks - 1 ? plan.lastChunkSize : plan.chunkSize;
  if (length !== expected) {
    throw new ProtocolError("truncated", `chunk ${index} length ${length} != ${expected}`);
  }
}
