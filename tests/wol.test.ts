import { describe, expect, it } from "vitest";
import {
  buildMagicPacket,
  formatMac,
  isPrivateLanIp,
  isTailscaleIp,
  parseIPv4,
  parseMac,
  subnetBroadcast,
  wolTargets,
} from "@nexus/protocol";

describe("MAC handling and magic packets", () => {
  it("parses colon, dash, dotted and bare MACs", () => {
    for (const input of ["AA:BB:CC:DD:EE:FF", "aa-bb-cc-dd-ee-ff", "aabb.ccdd.eeff", "AABBCCDDEEFF"]) {
      const mac = parseMac(input);
      expect(mac).not.toBeNull();
      expect(formatMac(mac as Uint8Array)).toBe("AA:BB:CC:DD:EE:FF");
    }
    expect(parseMac("AA:BB:CC:DD:EE")).toBeNull();
    expect(parseMac("GG:BB:CC:DD:EE:FF")).toBeNull();
  });

  it("builds a 102-byte broadcast + 16 repeats packet", () => {
    const packet = buildMagicPacket("AA:BB:CC:DD:EE:FF");
    expect(packet.byteLength).toBe(102);
    expect([...packet.slice(0, 6)]).toEqual([255, 255, 255, 255, 255, 255]);
    for (let repeat = 0; repeat < 16; repeat += 1) {
      expect([...packet.slice(6 + repeat * 6, 12 + repeat * 6)]).toEqual([0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff]);
    }
  });

  it("appends a SecureOn password and rejects invalid lengths", () => {
    const packet = buildMagicPacket("AA:BB:CC:DD:EE:FF", { password: new Uint8Array([1, 2, 3, 4]) });
    expect(packet.byteLength).toBe(106);
    expect([...packet.slice(102)]).toEqual([1, 2, 3, 4]);
    expect(() => buildMagicPacket("nope")).toThrow();
    expect(() => buildMagicPacket("AA:BB:CC:DD:EE:FF", { password: new Uint8Array(5) })).toThrow();
  });
});

describe("address classification", () => {
  it("recognises the Tailscale CGNAT range", () => {
    expect(isTailscaleIp("100.64.0.1")).toBe(true);
    expect(isTailscaleIp("100.127.255.254")).toBe(true);
    expect(isTailscaleIp("100.128.0.1")).toBe(false);
    expect(isTailscaleIp("192.168.1.4")).toBe(false);
  });

  it("recognises private LAN ranges", () => {
    expect(isPrivateLanIp("192.168.1.42")).toBe(true);
    expect(isPrivateLanIp("10.2.3.4")).toBe(true);
    expect(isPrivateLanIp("172.20.1.1")).toBe(true);
    expect(isPrivateLanIp("8.8.8.8")).toBe(false);
  });

  it("validates octets and computes subnet broadcast", () => {
    expect(parseIPv4("256.1.1.1")).toBeNull();
    expect(parseIPv4("192.168.1")).toBeNull();
    expect(subnetBroadcast("192.168.1.42", 24)).toBe("192.168.1.255");
    expect(subnetBroadcast("10.4.5.6", 8)).toBe("10.255.255.255");
    expect(subnetBroadcast("bad", 24)).toBeNull();
  });

  it("only targets LAN subnets for Wake-on-LAN", () => {
    const targets = wolTargets("192.168.1.42", 24);
    expect(targets).toEqual([
      { address: "192.168.1.255", port: 9 },
      { address: "192.168.1.255", port: 7 },
    ]);
    expect(wolTargets("100.64.1.2", 24)).toEqual([]);
    expect(wolTargets("8.8.8.8", 24)).toEqual([]);
  });
});
