/**
 * Wake-on-LAN magic packets and address classification helpers.
 *
 * Packet: 6 × 0xFF, then the target MAC repeated 16 times, optionally followed
 * by a 4- or 6-byte SecureOn password.
 */

export const WOL_PORTS = [9, 7] as const;
export const BROADCAST_MAC = "FF:FF:FF:FF:FF:FF";

export function parseMac(input: string): Uint8Array | null {
  if (typeof input !== "string") return null;
  const cleaned = input.trim().replace(/[\s:-]/g, "").replace(/\./g, "");
  if (!/^[0-9a-fA-F]{12}$/.test(cleaned)) return null;
  const bytes = new Uint8Array(6);
  for (let i = 0; i < 6; i += 1) bytes[i] = Number.parseInt(cleaned.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

export function formatMac(mac: Uint8Array): string {
  if (mac.byteLength !== 6) throw new RangeError("MAC must be 6 bytes");
  return [...mac].map((b) => b.toString(16).padStart(2, "0").toUpperCase()).join(":");
}

export interface MagicPacketOptions {
  /** Optional SecureOn password, 4 or 6 bytes. */
  password?: Uint8Array;
}

export function buildMagicPacket(mac: Uint8Array | string, options: MagicPacketOptions = {}): Uint8Array {
  const parsed = typeof mac === "string" ? parseMac(mac) : mac;
  if (!parsed || parsed.byteLength !== 6) throw new RangeError("invalid MAC address");
  const password = options.password;
  if (password && password.byteLength !== 4 && password.byteLength !== 6) {
    throw new RangeError("SecureOn password must be 4 or 6 bytes");
  }
  const packet = new Uint8Array(6 + 16 * 6 + (password?.byteLength ?? 0));
  packet.fill(0xff, 0, 6);
  for (let repeat = 0; repeat < 16; repeat += 1) packet.set(parsed, 6 + repeat * 6);
  if (password) packet.set(password, 102);
  return packet;
}

export function parseIPv4(address: string): [number, number, number, number] | null {
  if (typeof address !== "string") return null;
  const parts = address.trim().split(".");
  if (parts.length !== 4) return null;
  const octets = parts.map((part) => (/^\d{1,3}$/.test(part) ? Number(part) : Number.NaN));
  if (octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) return null;
  return octets as [number, number, number, number];
}

export function ipv4ToInt(address: string): number | null {
  const parsed = parseIPv4(address);
  if (!parsed) return null;
  return parsed.reduce((acc, octet) => ((acc << 8) | octet) >>> 0, 0);
}

export function intToIPv4(value: number): string {
  const n = value >>> 0;
  return [n >>> 24, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff].join(".");
}

/** Tailscale uses the CGNAT range 100.64.0.0/10. */
export function isTailscaleIp(address: string): boolean {
  const value = ipv4ToInt(address);
  if (value === null) return false;
  const prefix = ipv4ToInt("100.64.0.0");
  const mask = ipv4ToInt("255.192.0.0");
  if (prefix === null || mask === null) return false;
  return (value & mask) === (prefix & mask);
}

export function isPrivateLanIp(address: string): boolean {
  const value = ipv4ToInt(address);
  if (value === null) return false;
  const inRange = (cidr: string, bits: number) => {
    const base = ipv4ToInt(cidr);
    if (base === null) return false;
    const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
    return (value & mask) === (base & mask);
  };
  return inRange("10.0.0.0", 8) || inRange("172.16.0.0", 12) || inRange("192.168.0.0", 16) || inRange("169.254.0.0", 16);
}

export function subnetBroadcast(address: string, prefixLength = 24): string | null {
  const value = ipv4ToInt(address);
  if (value === null || prefixLength < 0 || prefixLength > 32) return null;
  const mask = prefixLength === 0 ? 0 : (0xffffffff << (32 - prefixLength)) >>> 0;
  return intToIPv4((value & mask) | (~mask >>> 0));
}

export interface WolTarget {
  address: string;
  port: number;
}

/**
 * Picks broadcast destinations. Tailscale peers cannot receive L2 broadcast,
 * so only LAN/private targets are considered.
 */
export function wolTargets(address: string, prefixLength = 24): WolTarget[] {
  if (!isPrivateLanIp(address)) return [];
  const broadcast = subnetBroadcast(address, prefixLength);
  if (!broadcast) return [];
  return WOL_PORTS.map((port) => ({ address: broadcast, port }));
}
