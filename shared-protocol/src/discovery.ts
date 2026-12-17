/**
 * LAN discovery and connection candidate ranking.
 *
 * mDNS service type is `_nexus._tcp.local.`. TXT records carry device
 * identity and capabilities without leaking session material.
 */

import type { Endpoint, EndpointRoute } from "./types";
import { isPrivateLanIp, isTailscaleIp } from "./wol";

export const SERVICE_TYPE = "_nexus._tcp.local.";
export const DEFAULT_SIGNAL_PORT = 47615;
export const DEFAULT_MEDIA_PORT = 47616;

export interface DiscoveryTxt {
  id: string;
  name: string;
  platform: string;
  proto: string;
  fp: string;
  caps: string;
}

export function buildTxtRecord(record: DiscoveryTxt): string[] {
  return [`id=${record.id}`, `name=${record.name}`, `platform=${record.platform}`, `proto=${record.proto}`, `fp=${record.fp}`, `caps=${record.caps}`];
}

export function parseTxtRecord(entries: string[]): Partial<DiscoveryTxt> {
  const result: Partial<DiscoveryTxt> = {};
  for (const entry of entries) {
    const eq = entry.indexOf("=");
    if (eq <= 0) continue;
    const key = entry.slice(0, eq).trim();
    const value = entry.slice(eq + 1).trim();
    if (key === "id" || key === "name" || key === "platform" || key === "proto" || key === "fp" || key === "caps") {
      result[key] = value;
    }
  }
  return result;
}

export function routeForAddress(address: string): EndpointRoute {
  if (isPrivateLanIp(address)) return "lan";
  if (isTailscaleIp(address)) return "tailscale";
  return "manual";
}

const ROUTE_SCORE: Record<EndpointRoute, number> = { lan: 400, tailscale: 300, manual: 200, relay: 100 };

/** Higher is better: LAN first, then Tailscale, then manual, then relay. */
export function scoreEndpoint(endpoint: Endpoint): number {
  const route = endpoint.route ?? routeForAddress(endpoint.address);
  const latency = endpoint.latencyMs ?? 250;
  return ROUTE_SCORE[route] - Math.min(latency, 250) / 5;
}

export function rankEndpoints(endpoints: Endpoint[]): Endpoint[] {
  return [...endpoints].sort((a, b) => {
    const diff = scoreEndpoint(b) - scoreEndpoint(a);
    if (diff !== 0) return diff;
    return a.address.localeCompare(b.address);
  });
}

export function selectBestEndpoint(endpoints: Endpoint[]): Endpoint | null {
  return rankEndpoints(endpoints)[0] ?? null;
}

/**
 * Merges mDNS discoveries with saved endpoints, preferring the highest-scoring
 * candidate per address while keeping the whole set for manual override.
 */
export function mergeDiscovered(saved: Endpoint[], discovered: Endpoint[]): Endpoint[] {
  const byAddress = new Map<string, Endpoint>();
  for (const endpoint of [...saved, ...discovered]) {
    const existing = byAddress.get(endpoint.address);
    if (!existing || scoreEndpoint(endpoint) > scoreEndpoint(existing)) byAddress.set(endpoint.address, endpoint);
  }
  return rankEndpoints([...byAddress.values()]);
}
