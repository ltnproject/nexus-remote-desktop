import { describe, expect, it } from "vitest";
import {
  formatBytes,
  formatDurationMinutes,
  formatSeconds,
  greetingFor,
  initialTelemetry,
  latencyQuality,
  nextTelemetry,
  resolutionLabel,
  shortFingerprint,
  summarizeHistory,
} from "@/lib/telemetry";

describe("greeting", () => {
  it("switches by hour boundaries", () => {
    expect(greetingFor(0)).toBe("Good morning.");
    expect(greetingFor(11)).toBe("Good morning.");
    expect(greetingFor(12)).toBe("Good afternoon.");
    expect(greetingFor(17)).toBe("Good afternoon.");
    expect(greetingFor(18)).toBe("Good evening.");
    expect(greetingFor(23)).toBe("Good evening.");
  });
});

describe("telemetry sampling", () => {
  it("stays within plausible bounds for every route", () => {
    for (const route of ["lan", "tailscale", "manual", "relay"] as const) {
      let sample = initialTelemetry(route);
      for (const value of [0, 0.25, 0.5, 0.75, 1]) {
        sample = nextTelemetry(sample, route, () => value);
        expect(sample.latencyMs).toBeGreaterThanOrEqual(3);
        expect(sample.latencyMs).toBeLessThan(120);
        expect(sample.fps).toBeGreaterThanOrEqual(52);
        expect(sample.fps).toBeLessThanOrEqual(60);
        expect(sample.lossPct).toBeGreaterThanOrEqual(0);
        expect(sample.lossPct).toBeLessThanOrEqual(0.8);
      }
    }
  });

  it("labels quality from latency and loss", () => {
    expect(latencyQuality(12, 0)).toBe("excellent");
    expect(latencyQuality(35, 0.2)).toBe("good");
    expect(latencyQuality(90, 0.2)).toBe("fair");
    expect(latencyQuality(300, 4)).toBe("poor");
    expect(latencyQuality(12, 2)).toBe("fair");
  });
});

describe("formatting", () => {
  it("labels resolutions by height", () => {
    expect(resolutionLabel(1920, 1080)).toBe("1080p");
    expect(resolutionLabel(2560, 1440)).toBe("1440p");
    expect(resolutionLabel(3840, 2160)).toBe("4K");
    expect(resolutionLabel(1280, 720)).toBe("720p");
    expect(resolutionLabel(800, 600)).toBe("800×600");
  });

  it("formats bytes and durations", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(900)).toBe("900 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(5 * 1024 * 1024)).toBe("5.0 MB");
    expect(formatSeconds(9)).toBe("0:09");
    expect(formatSeconds(65)).toBe("1:05");
    expect(formatSeconds(3661)).toBe("1:01:01");
    expect(formatDurationMinutes(0.5)).toBe("30s");
    expect(formatDurationMinutes(48)).toBe("48m");
    expect(formatDurationMinutes(60)).toBe("1h");
    expect(formatDurationMinutes(135)).toBe("2h 15m");
  });

  it("shortens fingerprints without changing short ones", () => {
    expect(shortFingerprint("AA:BB:CC:DD:EE:FF")).toBe("AA:BB:CC:…");
    expect(shortFingerprint("AA:BB")).toBe("AA:BB");
  });

  it("summarises history", () => {
    expect(summarizeHistory([])).toEqual({ sessions: 0, totalMinutes: 0, avgLatencyMs: 0 });
    expect(
      summarizeHistory([
        { durationMin: 10, avgLatencyMs: 20 },
        { durationMin: 31, avgLatencyMs: 31 },
      ]),
    ).toEqual({ sessions: 2, totalMinutes: 41, avgLatencyMs: 26 });
  });
});
