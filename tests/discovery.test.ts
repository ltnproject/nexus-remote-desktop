import { describe, expect, it } from "vitest";
import {
  SERVICE_TYPE,
  buildTxtRecord,
  mergeDiscovered,
  parseTxtRecord,
  rankEndpoints,
  routeForAddress,
  scoreEndpoint,
  selectBestEndpoint,
  type Endpoint,
} from "@nexus/protocol";

describe("mDNS records", () => {
  it("round-trips TXT records", () => {
    const txt = buildTxtRecord({ id: "abc", name: "Gaming PC", platform: "windows", proto: "1", fp: "AA:BB", caps: "video,audio" });
    const parsed = parseTxtRecord(txt);
    expect(parsed.id).toBe("abc");
    expect(parsed.name).toBe("Gaming PC");
    expect(parsed.caps).toBe("video,audio");
    expect(parseTxtRecord(["ignored=1", "malformed"])).toEqual({});
    expect(SERVICE_TYPE).toBe("_nexus._tcp.local.");
  });
});

describe("endpoint ranking", () => {
  const lan: Endpoint = { route: "lan", address: "192.168.1.10", port: 47615, latencyMs: 4 };
  const tailscale: Endpoint = { route: "tailscale", address: "100.64.0.7", port: 47615, latencyMs: 18 };
  const manual: Endpoint = { route: "manual", address: "203.0.113.9", port: 47615, latencyMs: 40 };
  const relay: Endpoint = { route: "relay", address: "relay.nexus.dev", port: 443, latencyMs: 90 };

  it("classifies addresses", () => {
    expect(routeForAddress("10.0.0.4")).toBe("lan");
    expect(routeForAddress("100.82.3.1")).toBe("tailscale");
    expect(routeForAddress("203.0.113.9")).toBe("manual");
  });

  it("prefers LAN, then Tailscale, then manual, then relay", () => {
    expect(rankEndpoints([relay, manual, tailscale, lan]).map((e) => e.route)).toEqual([
      "lan",
      "tailscale",
      "manual",
      "relay",
    ]);
    expect(selectBestEndpoint([])).toBeNull();
    expect(scoreEndpoint(lan)).toBeGreaterThan(scoreEndpoint(tailscale));
  });

  it("merges discoveries by address, keeping the best route", () => {
    const merged = mergeDiscovered([manual], [{ ...tailscale, address: "100.64.0.7" }, { ...lan, address: "192.168.1.10" }]);
    expect(merged.map((e) => e.address)).toEqual(["192.168.1.10", "100.64.0.7", "203.0.113.9"]);
    const deduped = mergeDiscovered(
      [{ route: "manual", address: "192.168.1.10", port: 1 }],
      [{ route: "lan", address: "192.168.1.10", port: 2 }],
    );
    expect(deduped).toHaveLength(1);
    expect(deduped[0].port).toBe(2);
  });
});
