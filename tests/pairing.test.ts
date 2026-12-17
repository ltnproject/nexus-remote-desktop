import { describe, expect, it } from "vitest";
import {
  DEFAULT_PAIRING_POLICY,
  attemptPolicy,
  certificateFingerprint,
  derivePairingPin,
  pairingTranscriptHash,
  verifyPin,
} from "@nexus/protocol";

const SECRET = new Uint8Array(32).fill(7);

describe("pairing PINs", () => {
  it("derives a stable six-digit PIN", async () => {
    const pin = await derivePairingPin(SECRET, 0);
    expect(pin).toMatch(/^\d{6}$/);
    expect(await derivePairingPin(SECRET, 0)).toBe(pin);
  });

  it("rotates with the counter and the secret", async () => {
    const pins = new Set<string>();
    for (let counter = 0; counter < 8; counter += 1) pins.add(await derivePairingPin(SECRET, counter));
    expect(pins.size).toBeGreaterThan(6);
    const other = await derivePairingPin(new Uint8Array(32).fill(8), 0);
    expect(other).not.toBe(await derivePairingPin(SECRET, 0));
  });

  it("honours custom digit counts", async () => {
    expect(await derivePairingPin(SECRET, 3, { digits: 8 })).toMatch(/^\d{8}$/);
    await expect(derivePairingPin(SECRET, 3, { digits: 2 })).rejects.toThrow();
  });

  it("compares PINs without early exit", () => {
    expect(verifyPin("123456", "123456")).toBe(true);
    expect(verifyPin("123456", "123457")).toBe(false);
    expect(verifyPin("123456", "12345")).toBe(false);
  });
});

describe("fingerprints", () => {
  it("formats SHA-256 as colon-separated uppercase pairs", async () => {
    const fingerprint = await certificateFingerprint(new Uint8Array(0));
    expect(fingerprint.startsWith("E3:B0:C4:42:98:FC:1C:14")).toBe(true);
    expect(fingerprint.split(":")).toHaveLength(32);
  });
});

describe("transcript and lock-out", () => {
  it("binds the transcript to both peers and the nonce", async () => {
    const base = { hostFingerprint: "AA", clientFingerprint: "BB", pin: "123456", nonce: "n1" };
    const hash = await pairingTranscriptHash(base);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(await pairingTranscriptHash({ ...base, pin: "654321" })).not.toBe(hash);
    expect(await pairingTranscriptHash({ ...base, nonce: "n2" })).not.toBe(hash);
  });

  it("escalates backoff and locks after the fifth failure", () => {
    expect(attemptPolicy(0)).toEqual({ locked: false, attemptsRemaining: 5, backoffMs: 0, cooldownMs: 30_000 });
    expect(attemptPolicy(2).backoffMs).toBe(0);
    expect(attemptPolicy(3).backoffMs).toBe(2000);
    expect(attemptPolicy(4)).toMatchObject({ locked: false, attemptsRemaining: 1, backoffMs: 4000 });
    expect(attemptPolicy(5)).toMatchObject({
      locked: true,
      attemptsRemaining: 0,
      backoffMs: DEFAULT_PAIRING_POLICY.cooldownMs,
    });
  });
});
