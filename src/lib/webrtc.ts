/**
 * Browser WebRTC fallback client.
 *
 * The web client has no native host, so it receives the host's video/audio
 * tracks and multiplexes input, clipboard and terminal traffic over framed
 * DataChannels. Signaling payloads are exchanged via the self-hosted relay.
 */

import {
  CHANNEL,
  FrameDecoder,
  OPCODE,
  encodeFrame,
  type ChannelId,
  type ControlMessage,
  type Frame,
} from "@nexus/protocol";

export type PeerPhase = "idle" | "offer" | "connecting" | "live" | "failed" | "closed";

export interface WebRtcOptions {
  iceServers?: RTCIceServer[];
  onSignal: (signal: { type: "offer" | "answer" | "ice"; data: unknown }) => void;
  onControl?: (message: ControlMessage) => void;
  onBinary?: (frame: Frame) => void;
  onStream?: (stream: MediaStream) => void;
  onPhase?: (phase: PeerPhase) => void;
}

export const DEFAULT_ICE_SERVERS: RTCIceServer[] = [{ urls: "stun:stun.nexus.dev:3478" }];

export class NexusWebRtcClient {
  private readonly pc: RTCPeerConnection;
  private control: RTCDataChannel;
  private fast: RTCDataChannel;
  private readonly decoder = new FrameDecoder();
  private phase: PeerPhase = "idle";

  constructor(private readonly options: WebRtcOptions) {
    this.pc = new RTCPeerConnection({ iceServers: options.iceServers ?? DEFAULT_ICE_SERVERS, bundlePolicy: "max-bundle" });
    this.control = this.pc.createDataChannel("nexus-control", { ordered: true });
    this.fast = this.pc.createDataChannel("nexus-fast", { ordered: false, maxRetransmits: 0 });

    this.wireChannel(this.control);
    this.wireChannel(this.fast);

    this.pc.ondatachannel = (event) => {
      const ch = event.channel;
      if (ch.label === "nexus-control") this.control = ch;
      else if (ch.label === "nexus-fast") this.fast = ch;
      this.wireChannel(ch);
    };

    this.pc.ontrack = (event) => {
      const [stream] = event.streams;
      if (stream) this.options.onStream?.(stream);
    };
    this.pc.onicecandidate = (event) => {
      if (event.candidate) this.options.onSignal({ type: "ice", data: event.candidate.toJSON() });
    };
    this.pc.onconnectionstatechange = () => {
      const state = this.pc.connectionState;
      const phase: PeerPhase =
        state === "connected" ? "live" : state === "failed" ? "failed" : state === "closed" ? "closed" : "connecting";
      this.setPhase(phase);
    };
  }

  private wireChannel(channel: RTCDataChannel): void {
    channel.binaryType = "arraybuffer";
    channel.onmessage = (event) => this.onMessage(event.data);
  }

  get connection(): RTCPeerConnection {
    return this.pc;
  }

  private setPhase(phase: PeerPhase): void {
    this.phase = phase;
    this.options.onPhase?.(phase);
  }

  async createOffer(): Promise<RTCSessionDescriptionInit> {
    const offer = await this.pc.createOffer();
    await this.pc.setLocalDescription(offer);
    this.setPhase("offer");
    this.options.onSignal({ type: "offer", data: offer });
    return offer;
  }

  async acceptOffer(offer: RTCSessionDescriptionInit): Promise<RTCSessionDescriptionInit> {
    await this.pc.setRemoteDescription(offer);
    const answer = await this.pc.createAnswer();
    await this.pc.setLocalDescription(answer);
    this.setPhase("connecting");
    this.options.onSignal({ type: "answer", data: answer });
    return answer;
  }

  async acceptAnswer(answer: RTCSessionDescriptionInit): Promise<void> {
    await this.pc.setRemoteDescription(answer);
    this.setPhase("connecting");
  }

  async addRemoteCandidate(candidate: RTCIceCandidateInit): Promise<void> {
    await this.pc.addIceCandidate(candidate);
  }

  attachRemoteMedia(element: HTMLVideoElement, stream?: MediaStream): void {
    element.srcObject = stream ?? new MediaStream(this.pc.getReceivers().map((receiver) => receiver.track).filter((track) => track.kind === "video" || track.kind === "audio"));
    void element.play().catch(() => undefined);
  }

  sendControl(message: ControlMessage): void {
    this.control.send(JSON.stringify(message));
  }

  sendFrame(channel: ChannelId, payload: Uint8Array, flags = 0, seq = 0): void {
    const target = channel === CHANNEL.INPUT ? this.fast : this.control;
    if (target.readyState !== "open") return;
    const encoded = encodeFrame({ channel, payload, flags, seq });
    const buffer = new Uint8Array(encoded.byteLength);
    buffer.set(encoded);
    target.send(buffer.buffer);
  }

  close(): void {
    this.control.close();
    this.fast.close();
    this.pc.close();
    this.setPhase("closed");
  }

  private onMessage(data: unknown): void {
    if (typeof data === "string") {
      try {
        this.options.onControl?.(JSON.parse(data) as ControlMessage);
      } catch {
        // Ignore malformed control JSON; framing errors are handled separately.
      }
      return;
    }
    if (data instanceof ArrayBuffer) {
      const bytes = new Uint8Array(data);
      this.decoder.push(bytes);
      for (const frame of this.decoder.read()) {
        if (frame.opcode === OPCODE.CLOSE) continue;
        this.options.onBinary?.(frame);
      }
    }
  }

  get phaseState(): PeerPhase {
    return this.phase;
  }
}
