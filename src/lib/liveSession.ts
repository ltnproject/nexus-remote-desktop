/**
 * Live session transport & discovery for NEXUS.
 *
 * Bridges the web UI to:
 *  1. The local NEXUS Host Agent (ws://<host>:8788) speaking @nexus/protocol
 *     16-byte framed binary channels (real shell, SHA-256 file upload,
 *     clipboard sync, input tracking, system telemetry).
 *  2. Browser-to-browser WebRTC P2P sessions via the signaling relay
 *     (ws://<host>:8787) using NexusWebRtcClient + real MediaStream tracks.
 *  3. Graceful fallback to simulated preview when no live backend is running.
 */

import {
  CHANNEL,
  DEFAULT_MTU,
  FLAG,
  FrameDecoder,
  OPCODE,
  derivePairingPin,
  encodeFrame,
  sha256Hex,
  type Device,
  type DisplayTarget,
  type Frame,
} from "@nexus/protocol";
import { NexusWebRtcClient } from "./webrtc";

export interface DiscoveredRoom {
  room: string;
  device: Device;
  hostEndpoint: string | null;
  webrtc: boolean;
  peers: number;
  approved: boolean;
}

export interface HostTelemetrySnapshot {
  hostname: string;
  uptimeSec: number;
  cpuPct: number;
  memUsedPct: number;
  freeMemMb: number;
  totalMemMb: number;
  load1: number;
  targetId: string;
  pointer: { x: number; y: number; buttons: number };
  lastKey: string;
  receivedCount: number;
  timestamp: number;
}

export function signalingHttpBase(): string {
  if (typeof window === "undefined") return "http://127.0.0.1:8787";
  const host = window.location.hostname || "127.0.0.1";
  return `http://${host}:8787`;
}

export function signalingWsBase(): string {
  if (typeof window === "undefined") return "ws://127.0.0.1:8787";
  const host = window.location.hostname || "127.0.0.1";
  return `ws://${host}:8787`;
}

export function hostHttpBase(): string {
  if (typeof window === "undefined") return "http://127.0.0.1:8788";
  const host = window.location.hostname || "127.0.0.1";
  return `http://${host}:8788`;
}

export async function fetchSignalingStatus(): Promise<{
  online: boolean;
  rooms: DiscoveredRoom[];
}> {
  try {
    const res = await fetch(`${signalingHttpBase()}/rooms`, { signal: AbortSignal.timeout(1200) });
    if (!res.ok) return { online: false, rooms: [] };
    const data = (await res.json()) as { rooms?: DiscoveredRoom[] };
    return { online: true, rooms: data.rooms ?? [] };
  } catch {
    return { online: false, rooms: [] };
  }
}

export async function fetchLocalHostDevPin(): Promise<string | null> {
  try {
    const res = await fetch(`${hostHttpBase()}/status`, { signal: AbortSignal.timeout(1000) });
    if (!res.ok) return null;
    const data = (await res.json()) as { pin?: string };
    return data.pin ?? null;
  } catch {
    return null;
  }
}

export interface LiveTransportCallbacks {
  onPhase?: (phase: "connecting" | "live" | "failed" | "closed") => void;
  onTelemetry?: (snapshot: HostTelemetrySnapshot) => void;
  onRtt?: (rttMs: number) => void;
  onTerminalOutput?: (payload: { lines: string[]; cwd: string; exitCode: number }) => void;
  onClipboardValue?: (text: string, syncedAt: number) => void;
  onClipboardAck?: (syncedAt: number) => void;
  onFileProgress?: (id: string, progressPct: number) => void;
  onFileVerified?: (payload: { id: string; name: string; sha256: string; verified: boolean; savedPath?: string }) => void;
  onStream?: (stream: MediaStream) => void;
  onTargets?: (targets: DisplayTarget[]) => void;
  onError?: (reason: string) => void;
}

export class LiveHostTransport {
  private ws: WebSocket | null = null;
  private sigWs: WebSocket | null = null;
  private webrtc: NexusWebRtcClient | null = null;
  private readonly decoder = new FrameDecoder();
  private readonly textEncoder = new TextEncoder();
  private readonly textDecoder = new TextDecoder();
  private pingTimer: number | null = null;
  private seq = 1;

  constructor(
    private readonly room: DiscoveredRoom,
    private readonly pin: string,
    private readonly callbacks: LiveTransportCallbacks,
  ) {}

  get mode(): "live-host" | "webrtc" {
    return this.room.hostEndpoint ? "live-host" : "webrtc";
  }

  connect(): void {
    this.callbacks.onPhase?.("connecting");
    if (this.room.hostEndpoint) {
      this.connectDirectHost(this.room.hostEndpoint);
    } else {
      this.connectWebRtc();
    }
  }

  private connectDirectHost(endpoint: string): void {
    const ws = new WebSocket(endpoint);
    ws.binaryType = "arraybuffer";
    this.ws = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: "pair.auth", pin: this.pin }));
    };

    ws.onmessage = (event) => {
      if (typeof event.data === "string") {
        try {
          const msg = JSON.parse(event.data) as {
            type: string;
            ok?: boolean;
            reason?: string;
            targets?: DisplayTarget[];
          };
          if (msg.type === "pair.result") {
            if (msg.ok) {
              if (msg.targets) this.callbacks.onTargets?.(msg.targets);
              this.callbacks.onPhase?.("live");
              this.startPingLoop();
            } else {
              this.callbacks.onError?.(msg.reason ?? "Pairing rejected");
              this.callbacks.onPhase?.("failed");
            }
          }
        } catch {
          // Ignore malformed JSON
        }
        return;
      }

      if (event.data instanceof ArrayBuffer) {
        this.decoder.push(new Uint8Array(event.data));
        for (const frame of this.decoder.read()) {
          this.handleFrame(frame);
        }
      }
    };

    ws.onerror = () => {
      this.callbacks.onError?.("Lost connection to host agent");
      this.callbacks.onPhase?.("failed");
    };

    ws.onclose = () => {
      this.stopPingLoop();
      this.callbacks.onPhase?.("closed");
    };
  }

  private connectWebRtc(): void {
    const sig = new WebSocket(signalingWsBase());
    this.sigWs = sig;

    const client = new NexusWebRtcClient({
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
      onSignal: (signal) => {
        if (sig.readyState === WebSocket.OPEN) {
          sig.send(JSON.stringify({ type: signal.type, [signal.type]: signal.data }));
        }
      },
      onBinary: (frame) => this.handleFrame(frame),
      onStream: (stream) => this.callbacks.onStream?.(stream),
      onPhase: (phase) => {
        if (phase === "live") {
          this.callbacks.onPhase?.("live");
          this.startPingLoop();
        } else if (phase === "failed") {
          this.callbacks.onPhase?.("failed");
        } else if (phase === "closed") {
          this.callbacks.onPhase?.("closed");
        }
      },
    });
    this.webrtc = client;

    sig.onopen = () => {
      sig.send(JSON.stringify({ type: "room.join", room: this.room.room, role: "guest" }));
    };

    sig.onmessage = async (event) => {
      let msg: {
        type: string;
        offer?: RTCSessionDescriptionInit;
        answer?: RTCSessionDescriptionInit;
        ice?: RTCIceCandidateInit;
        reason?: string;
      };
      try {
        msg = JSON.parse(String(event.data));
      } catch {
        return;
      }

      if (msg.type === "room.joined") {
        sig.send(JSON.stringify({ type: "pair.request", pin: this.pin, guestName: "NEXUS Web Viewer" }));
      } else if (msg.type === "pair.approved") {
        await client.createOffer();
      } else if (msg.type === "pair.rejected") {
        this.callbacks.onError?.(msg.reason ?? "Pairing rejected by host");
        this.callbacks.onPhase?.("failed");
      } else if (msg.type === "answer" && msg.answer) {
        await client.acceptAnswer(msg.answer);
      } else if (msg.type === "ice" && msg.ice) {
        await client.addRemoteCandidate(msg.ice);
      } else if (msg.type === "peer.left") {
        this.callbacks.onError?.("Host disconnected");
        this.callbacks.onPhase?.("closed");
      }
    };

    sig.onerror = () => {
      this.callbacks.onError?.("Signaling relay unreachable");
      this.callbacks.onPhase?.("failed");
    };
  }

  private handleFrame(frame: Frame): void {
    let json: Record<string, unknown>;
    try {
      json = JSON.parse(this.textDecoder.decode(frame.payload)) as Record<string, unknown>;
    } catch {
      return;
    }

    if (frame.channel === CHANNEL.CONTROL) {
      if (json.type === "host.telemetry") {
        this.callbacks.onTelemetry?.(json as unknown as HostTelemetrySnapshot);
      } else if (json.type === "pong" && typeof json.t === "number") {
        this.callbacks.onRtt?.(Math.max(1, Date.now() - json.t));
      }
    } else if (frame.channel === CHANNEL.TERMINAL) {
      if (json.type === "output") {
        this.callbacks.onTerminalOutput?.({
          lines: (json.lines as string[]) ?? [],
          cwd: String(json.cwd ?? "~"),
          exitCode: Number(json.exitCode ?? 0),
        });
      }
    } else if (frame.channel === CHANNEL.CLIPBOARD) {
      if (json.type === "value") {
        this.callbacks.onClipboardValue?.(String(json.text ?? ""), Number(json.syncedAt ?? Date.now()));
      } else if (json.type === "ack") {
        this.callbacks.onClipboardAck?.(Number(json.syncedAt ?? Date.now()));
      }
    } else if (frame.channel === CHANNEL.FILE) {
      if (json.type === "progress") {
        const total = Math.max(1, Number(json.totalBytes ?? 1));
        const pct = Math.min(99, Math.round((Number(json.receivedBytes ?? 0) / total) * 100));
        this.callbacks.onFileProgress?.(String(json.id), pct);
      } else if (json.type === "verified") {
        this.callbacks.onFileVerified?.({
          id: String(json.id),
          name: String(json.name),
          sha256: String(json.sha256),
          verified: Boolean(json.verified),
          savedPath: json.savedPath ? String(json.savedPath) : undefined,
        });
      }
    }
  }

  private sendBinary(
    channel: (typeof CHANNEL)[keyof typeof CHANNEL],
    payload: Uint8Array,
    opcode: (typeof OPCODE)[keyof typeof OPCODE] = OPCODE.DATA,
    flags: number = FLAG.LAST,
  ): void {
    const seq = this.seq++;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      const encoded = encodeFrame({ channel, opcode, flags, seq, payload });
      this.ws.send(encoded);
      return;
    }
    if (this.webrtc) {
      this.webrtc.sendFrame(channel, payload, flags, seq);
    }
  }

  private sendJson(
    channel: (typeof CHANNEL)[keyof typeof CHANNEL],
    obj: unknown,
    opcode: (typeof OPCODE)[keyof typeof OPCODE] = OPCODE.DATA,
  ): void {
    this.sendBinary(channel, this.textEncoder.encode(JSON.stringify(obj)), opcode, FLAG.LAST);
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    this.pingTimer = window.setInterval(() => {
      this.sendJson(CHANNEL.CONTROL, { type: "ping", t: Date.now() });
    }, 1500);
  }

  private stopPingLoop(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  sendTerminalCommand(command: string): void {
    this.sendJson(CHANNEL.TERMINAL, { type: "exec", command });
  }

  sendClipboard(text: string): void {
    this.sendJson(CHANNEL.CLIPBOARD, { type: "set", text });
  }

  pullClipboard(): void {
    this.sendJson(CHANNEL.CLIPBOARD, { type: "get" });
  }

  selectTarget(targetId: string): void {
    this.sendJson(CHANNEL.CONTROL, { type: "target.select", targetId });
  }

  sendInput(event: Record<string, unknown>): void {
    this.sendJson(CHANNEL.INPUT, event);
  }

  async sendFile(id: string, file: File): Promise<string | undefined> {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const hash = bytes.byteLength <= 16 * 1024 * 1024 ? await sha256Hex(bytes) : undefined;
    this.sendJson(
      CHANNEL.FILE,
      { id, name: file.name, size: file.size, sha256: hash ?? null },
      OPCODE.OPEN,
    );

    const chunkSize = DEFAULT_MTU - 64;
    const prefix = this.textEncoder.encode(`${id}\n`);
    let offset = 0;
    while (offset < bytes.byteLength || offset === 0) {
      const end = Math.min(bytes.byteLength, offset + chunkSize);
      const slice = bytes.subarray(offset, end);
      const isLast = end >= bytes.byteLength;
      const packet = new Uint8Array(prefix.byteLength + slice.byteLength);
      packet.set(prefix, 0);
      packet.set(slice, prefix.byteLength);
      this.sendBinary(CHANNEL.FILE, packet, OPCODE.DATA, isLast ? FLAG.LAST : 0);
      offset = end;
      if (bytes.byteLength === 0) break;
    }
    return hash;
  }

  close(): void {
    this.stopPingLoop();
    this.ws?.close();
    this.sigWs?.close();
    this.webrtc?.close();
  }
}

export async function generateSessionPin(): Promise<{ room: string; pin: string }> {
  const secret = crypto.getRandomValues(new Uint8Array(32));
  const pin = await derivePairingPin(secret, 1, { digits: 6 });
  const room = `nxs-web-${Array.from(secret.slice(0, 4))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`;
  return { room, pin };
}
