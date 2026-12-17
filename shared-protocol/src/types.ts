/**
 * NEXUS shared wire types.
 *
 * These types are mirrored by the Rust crate `nexus-protocol`
 * (src-tauri/crates/nexus-protocol/src/messages.rs) and by the Swift/Kotlin
 * clients. Field names are stable JSON keys; every message is versioned.
 */

export const PROTOCOL_VERSION = 1;

export type Platform = "windows" | "macos" | "ios" | "ipados" | "android" | "web" | "linux";

export type DeviceKind = "desktop" | "laptop" | "tablet" | "phone";

export interface Device {
  id: string;
  name: string;
  platform: Platform;
  kind: DeviceKind;
  /** Human-readable OS, e.g. "Windows 11 Pro". */
  os?: string;
  arch?: string;
  /** Last known address (LAN, Tailscale or manual). */
  address: string;
  online: boolean;
  lastActive: string;
  /** Short SHA-256 fingerprint of the pinned device certificate. */
  fingerprint: string;
  tags?: string[];
  capabilities?: DeviceCapabilities;
}

export interface DeviceCapabilities {
  capture: boolean;
  input: boolean;
  audio: boolean;
  terminal: boolean;
  wakeOnLan: boolean;
  codecs: VideoCodec[];
  maxWidth: number;
  maxHeight: number;
}

export type VideoCodec = "h264" | "h265" | "av1";

export type EndpointRoute = "lan" | "tailscale" | "manual" | "relay";

export interface Endpoint {
  route: EndpointRoute;
  address: string;
  port: number;
  latencyMs?: number;
}

export type DisplayKind = "display" | "window";

export interface DisplayTarget {
  id: string;
  kind: DisplayKind;
  name: string;
  width: number;
  height: number;
  /** Windows only: owning process for window targets. */
  app?: string;
  primary?: boolean;
  scaleFactor?: number;
}

export type SessionState = "idle" | "pairing" | "connecting" | "connected" | "reconnecting" | "closed";

export type Codec = VideoCodec;

export interface SessionTelemetry {
  latencyMs: number;
  fps: number;
  targetFps: number;
  width: number;
  height: number;
  codec: Codec;
  bitrateKbps: number;
  packetLossPct: number;
  rttJitterMs: number;
}

export type ClipboardPayload =
  | { kind: "text"; text: string; ts: number }
  | { kind: "image"; mime: string; dataBase64: string; ts: number };

export type TerminalSignal =
  | { kind: "open"; shell: "powershell" | "zsh" | "bash" | "cmd" }
  | { kind: "stdin"; data: string }
  | { kind: "resize"; cols: number; rows: number }
  | { kind: "close" };

export interface FileBegin {
  transferId: string;
  name: string;
  size: number;
  mime: string;
  sha256: string;
  chunkSize: number;
  totalChunks: number;
  direction: "upload" | "download";
}

export interface FileProgress {
  transferId: string;
  receivedChunks: number;
  totalChunks: number;
  bytes: number;
  totalBytes: number;
  status: "queued" | "sending" | "verifying" | "done" | "failed" | "canceled";
  error?: string;
}

/** Control-plane messages, also usable over the signaling WebSocket. */
export type ControlMessage =
  | { type: "session.hello"; version: number; deviceId: string; capabilities: DeviceCapabilities }
  | { type: "session.accept"; sessionId: string; hostFingerprint: string }
  | { type: "session.reject"; reason: "denied" | "busy" | "version" | "auth" }
  | { type: "session.bye"; reason: string }
  | { type: "targets.list"; targets: DisplayTarget[] }
  | { type: "targets.select"; targetId: string }
  | { type: "clipboard.update"; payload: ClipboardPayload }
  | { type: "telemetry"; sample: SessionTelemetry }
  | { type: "file.begin"; meta: FileBegin }
  | { type: "file.progress"; progress: FileProgress }
  | { type: "terminal.signal"; signal: TerminalSignal };
