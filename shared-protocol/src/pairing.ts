/**
 * Pairing primitives: PIN derivation, certificate fingerprints, transcript
 * hashes and attempt lock-out policy.
 *
 * The PIN is derived from a 32-byte pairing secret that never leaves the
 * devices. The signaling server only relays opaque blobs, so a compromised
 * relay learns nothing that lets it brute-force the PIN offline.
 */

export interface PairingPolicy {
  maxAttempts: number;
  cooldownMs: number;
}

export const DEFAULT_PAIRING_POLICY: PairingPolicy = { maxAttempts: 5, cooldownMs: 30_000 };

/** WebCrypto's BufferSource typing rejects Uint8Array<ArrayBufferLike>; copy into a plain buffer. */
function bufferOf(input: Uint8Array | ArrayBuffer): ArrayBuffer {
  if (input instanceof ArrayBuffer) return input;
  const copy = new Uint8Array(input.byteLength);
  copy.set(input);
  return copy.buffer;
}

function subtle(): SubtleCrypto {
  const webcrypto = globalThis.crypto;
  if (!webcrypto?.subtle) throw new Error("WebCrypto is unavailable in this runtime");
  return webcrypto.subtle;
}

export async function hmacSha256(secret: Uint8Array | ArrayBuffer, message: Uint8Array | ArrayBuffer): Promise<Uint8Array> {
  const key = await subtle().importKey("raw", bufferOf(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await subtle().sign("HMAC", key, bufferOf(message));
  return new Uint8Array(signature);
}

export async function sha256(data: Uint8Array | ArrayBuffer): Promise<Uint8Array> {
  return new Uint8Array(await subtle().digest("SHA-256", bufferOf(data)));
}

export function toHex(bytes: Uint8Array): string {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function fingerprintToHex(bytes: Uint8Array): string {
  const hex = toHex(bytes).toUpperCase();
  return (hex.match(/.{2}/g) ?? []).join(":");
}

/** SPKI/DER bytes → `AB:CD:...` certificate fingerprint used for pinning. */
export async function certificateFingerprint(spki: Uint8Array | ArrayBuffer): Promise<string> {
  return fingerprintToHex(await sha256(spki));
}

export interface DerivePinOptions {
  digits?: number;
}

/** Deterministic 6-digit PIN from the pairing secret and a monotonic counter. */
export async function derivePairingPin(
  secret: Uint8Array | ArrayBuffer,
  counter: number,
  options: DerivePinOptions = {},
): Promise<string> {
  const digits = options.digits ?? 6;
  if (!Number.isInteger(digits) || digits < 4 || digits > 10) throw new Error("digits must be 4..10");
  if (!Number.isInteger(counter) || counter < 0) throw new Error("counter must be a non-negative integer");
  const label = new TextEncoder().encode(`nexus-pair|v1|${counter}`);
  const digest = await hmacSha256(secret, label);
  const value = new DataView(digest.buffer, digest.byteOffset, 4).getUint32(0, false);
  const modulus = 10 ** digits;
  return String(value % modulus).padStart(digits, "0");
}

/** Constant-time comparison for user-entered PINs. */
export function verifyPin(expected: string, candidate: string): boolean {
  if (typeof expected !== "string" || typeof candidate !== "string") return false;
  if (expected.length !== candidate.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i += 1) diff |= expected.charCodeAt(i) ^ candidate.charCodeAt(i);
  return diff === 0;
}

export interface PairingTranscript {
  hostFingerprint: string;
  clientFingerprint: string;
  pin: string;
  nonce: string;
}

/** Binds both identities, the PIN and the session nonce into one transcript. */
export async function pairingTranscriptHash(transcript: PairingTranscript): Promise<string> {
  const material = [
    "nexus-transcript|v1",
    transcript.hostFingerprint,
    transcript.clientFingerprint,
    transcript.pin,
    transcript.nonce,
  ].join("\n");
  return toHex(await sha256(new TextEncoder().encode(material)));
}

export interface AttemptState {
  locked: boolean;
  attemptsRemaining: number;
  backoffMs: number;
  cooldownMs: number;
}

/** Host-side throttle: 3rd attempt slows down, 5th locks the room. */
export function attemptPolicy(failedAttempts: number, policy: PairingPolicy = DEFAULT_PAIRING_POLICY): AttemptState {
  const attempts = Math.max(0, Math.floor(failedAttempts));
  const remaining = Math.max(0, policy.maxAttempts - attempts);
  const locked = attempts >= policy.maxAttempts;
  const backoffMs = attempts < 3 ? 0 : locked ? policy.cooldownMs : Math.min(8000, 1000 * 2 ** (attempts - 2));
  return {
    locked,
    attemptsRemaining: remaining,
    backoffMs,
    cooldownMs: policy.cooldownMs,
  };
}
