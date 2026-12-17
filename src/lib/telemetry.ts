import type { EndpointRoute } from "@nexus/protocol";

export interface TelemetrySample {
  latencyMs: number;
  fps: number;
  bitrateKbps: number;
  lossPct: number;
}

export type Quality = "excellent" | "good" | "fair" | "poor";

const ROUTE_LATENCY: Record<EndpointRoute, number> = {
  lan: 11,
  tailscale: 27,
  manual: 44,
  relay: 72,
};

export function greetingFor(hour: number): string {
  if (hour < 12) return "Good morning.";
  if (hour < 18) return "Good afternoon.";
  return "Good evening.";
}

export function initialTelemetry(route: EndpointRoute): TelemetrySample {
  return { latencyMs: ROUTE_LATENCY[route], fps: 60, bitrateKbps: 7200, lossPct: 0 };
}

export function nextTelemetry(prev: TelemetrySample, route: EndpointRoute, rand: () => number = Math.random): TelemetrySample {
  const base = ROUTE_LATENCY[route];
  const jitter = (rand() - 0.5) * (route === "lan" ? 8 : 18);
  const target = base + jitter;
  const latencyMs = Math.max(3, Math.round(prev.latencyMs * 0.35 + target * 0.65));
  const fps = Math.min(60, Math.max(52, Math.round(58 + rand() * 3)));
  const bitrateKbps = Math.round(5600 + rand() * 2400 + (route === "lan" ? 600 : 0));
  const lossPct = Math.round(rand() * (route === "lan" ? 2 : 8)) / 10;
  return { latencyMs, fps, bitrateKbps, lossPct };
}

export function latencyQuality(latencyMs: number, lossPct = 0): Quality {
  if (latencyMs <= 20 && lossPct < 0.5) return "excellent";
  if (latencyMs <= 50 && lossPct < 1.5) return "good";
  if (latencyMs <= 120) return "fair";
  return "poor";
}

export function resolutionLabel(width: number, height: number): string {
  if (height >= 2160) return "4K";
  if (height >= 1440) return "1440p";
  if (height >= 1080) return "1080p";
  if (height >= 720) return "720p";
  return `${width}×${height}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const exponent = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / 1024 ** exponent;
  return `${value >= 10 || exponent === 0 ? Math.round(value) : value.toFixed(1)} ${units[exponent]}`;
}

export function formatSeconds(totalSeconds: number): string {
  const total = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
}

export function formatDurationMinutes(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return "0m";
  if (minutes < 1) return `${Math.max(1, Math.round(minutes * 60))}s`;
  const whole = Math.round(minutes);
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;
  if (hours === 0) return `${rest}m`;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

export function shortFingerprint(fingerprint: string): string {
  const groups = fingerprint.split(":");
  return groups.length <= 3 ? fingerprint : `${groups.slice(0, 3).join(":")}:…`;
}

export interface HistoryLike {
  durationMin: number;
  avgLatencyMs: number;
}

export function summarizeHistory(entries: HistoryLike[]): { sessions: number; totalMinutes: number; avgLatencyMs: number } {
  if (entries.length === 0) return { sessions: 0, totalMinutes: 0, avgLatencyMs: 0 };
  const totalMinutes = entries.reduce((sum, entry) => sum + entry.durationMin, 0);
  const avgLatencyMs = Math.round(entries.reduce((sum, entry) => sum + entry.avgLatencyMs, 0) / entries.length);
  return { sessions: entries.length, totalMinutes: Math.round(totalMinutes), avgLatencyMs };
}
