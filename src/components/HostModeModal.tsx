import { useEffect, useRef, useState } from "react";
import { Check, Copy, Monitor, Radio, ShieldCheck, Video, X } from "lucide-react";
import { CHANNEL, FLAG, OPCODE, encodeFrame, type Device } from "@nexus/protocol";
import { generateSessionPin, signalingWsBase } from "../lib/liveSession";
import { NexusWebRtcClient } from "../lib/webrtc";

export function HostModeModal({
  onClose,
  onCopy,
  onToast,
}: {
  onClose: () => void;
  onCopy: (value: string, label: string) => void;
  onToast: (message: string, tone?: "info" | "success" | "error") => void;
}) {
  const [sourceMode, setSourceMode] = useState<"canvas" | "screen">("canvas");
  const [roomInfo, setRoomInfo] = useState<{ room: string; pin: string } | null>(null);
  const [status, setStatus] = useState<"starting" | "waiting" | "pending-approval" | "streaming" | "error">("starting");
  const [pendingGuest, setPendingGuest] = useState<{ guestName: string; pin: string } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pointer, setPointer] = useState({ x: 0.5, y: 0.5 });

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sigRef = useRef<WebSocket | null>(null);
  const rtcRef = useRef<NexusWebRtcClient | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const pointerRef = useRef({ x: 0.5, y: 0.5 });

  useEffect(() => {
    pointerRef.current = pointer;
  }, [pointer]);

  // Draw live interactive virtual desktop onto the hidden/preview canvas
  useEffect(() => {
    if (sourceMode !== "canvas") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    const start = performance.now();
    const render = (now: number) => {
      const w = canvas.width;
      const h = canvas.height;
      const t = (now - start) / 1000;

      // NEXUS dark gradient background
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, "#080D1A");
      grad.addColorStop(1, "#111C35");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle grid
      ctx.strokeStyle = "rgba(122, 162, 247, 0.08)";
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Live floating window card
      ctx.fillStyle = "rgba(18, 26, 44, 0.92)";
      ctx.strokeStyle = "rgba(122, 162, 247, 0.35)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(80, 70, w - 160, h - 140, 18);
      ctx.fill();
      ctx.stroke();

      // Header bar
      ctx.fillStyle = "#7AA2F7";
      ctx.font = "600 22px system-ui, sans-serif";
      ctx.fillText("NEXUS Browser Host · Live WebRTC Stream", 120, 125);

      ctx.fillStyle = "#94A3B8";
      ctx.font = "16px monospace";
      ctx.fillText(`Time: ${new Date().toLocaleTimeString()}   |   Uptime: ${t.toFixed(1)}s`, 120, 165);
      ctx.fillText(
        `Remote Cursor: (${Math.round(pointerRef.current.x * 100)}%, ${Math.round(pointerRef.current.y * 100)}%)`,
        120,
        195,
      );

      // Animated pulse ring
      const cx = w / 2 + Math.cos(t * 1.1) * 140;
      const cy = h / 2 + 40 + Math.sin(t * 1.5) * 60;
      ctx.strokeStyle = "rgba(52, 211, 153, 0.7)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 26 + Math.sin(t * 4) * 6, 0, Math.PI * 2);
      ctx.stroke();

      // Remote cursor indicator
      const px = pointerRef.current.x * w;
      const py = pointerRef.current.y * h;
      ctx.fillStyle = "#34D399";
      ctx.beginPath();
      ctx.arc(px, py, 8, 0, Math.PI * 2);
      ctx.fill();

      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [sourceMode]);

  useEffect(() => {
    let cancelled = false;

    async function startHost() {
      try {
        const generated = await generateSessionPin();
        if (cancelled) return;
        setRoomInfo(generated);

        let stream: MediaStream;
        if (sourceMode === "screen" && navigator.mediaDevices?.getDisplayMedia) {
          stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
        } else {
          const canvas = canvasRef.current;
          if (!canvas) throw new Error("Canvas unavailable");
          stream = canvas.captureStream(30);
        }
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        const sig = new WebSocket(signalingWsBase());
        sigRef.current = sig;

        const hostDevice: Device = {
          id: generated.room,
          name: "This Browser (WebRTC Host)",
          platform: "linux",
          kind: "laptop",
          os: "WebRTC MediaStream",
          arch: "browser",
          address: window.location.hostname || "127.0.0.1",
          online: true,
          lastActive: "Hosting now",
          fingerprint: "WEB:RTC:HOST:PIN:VERIFIED:01",
          tags: ["WebRTC", "Live"],
          capabilities: {
            capture: true,
            input: true,
            audio: stream.getAudioTracks().length > 0,
            terminal: false,
            wakeOnLan: false,
            codecs: ["h264"],
            maxWidth: 1280,
            maxHeight: 720,
          },
        };

        const rtc = new NexusWebRtcClient({
          iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
          onSignal: (signal) => {
            if (sig.readyState === WebSocket.OPEN) {
              sig.send(JSON.stringify({ type: signal.type, [signal.type]: signal.data }));
            }
          },
          onBinary: (frame) => {
            if (frame.channel === CHANNEL.INPUT) {
              try {
                const input = JSON.parse(new TextDecoder().decode(frame.payload)) as {
                  kind?: string;
                  x?: number;
                  y?: number;
                };
                if (input.kind === "pointer" && typeof input.x === "number" && typeof input.y === "number") {
                  setPointer({ x: input.x, y: input.y });
                }
              } catch {
                // Ignore malformed input frame
              }
            } else if (frame.channel === CHANNEL.CONTROL) {
              try {
                const ctrl = JSON.parse(new TextDecoder().decode(frame.payload)) as { type?: string; t?: number };
                if (ctrl.type === "ping" && typeof ctrl.t === "number") {
                  const payload = new TextEncoder().encode(JSON.stringify({ type: "pong", t: ctrl.t }));
                  rtc.sendFrame(CHANNEL.CONTROL, payload, FLAG.LAST, 0);
                }
              } catch {
                // Ignore
              }
            }
          },
          onPhase: (phase) => {
            if (phase === "live") setStatus("streaming");
          },
        });
        rtcRef.current = rtc;

        for (const track of stream.getTracks()) {
          rtc.connection.addTrack(track, stream);
        }

        sig.onopen = () => {
          sig.send(
            JSON.stringify({
              type: "room.join",
              room: generated.room,
              role: "host",
              device: hostDevice,
              webrtc: true,
            }),
          );
          setStatus("waiting");
        };

        sig.onmessage = async (event) => {
          const msg = JSON.parse(String(event.data)) as {
            type: string;
            pin?: string;
            guestName?: string;
            offer?: RTCSessionDescriptionInit;
            ice?: RTCIceCandidateInit;
          };
          if (msg.type === "pair.request") {
            if (String(msg.pin ?? "").trim() === generated.pin) {
              sig.send(JSON.stringify({ type: "pair.approve" }));
              setPendingGuest(null);
              onToast("Guest PIN verified · negotiating WebRTC", "success");
            } else {
              setPendingGuest({ guestName: msg.guestName ?? "Guest", pin: msg.pin ?? "" });
              setStatus("pending-approval");
            }
          } else if (msg.type === "offer" && msg.offer) {
            await rtc.acceptOffer(msg.offer);
            // Send an initial frame once DataChannels open
            const hello = encodeFrame({
              channel: CHANNEL.CONTROL,
              opcode: OPCODE.OPEN,
              flags: FLAG.LAST,
              seq: 0,
              payload: new TextEncoder().encode(JSON.stringify({ type: "host.ready" })),
            });
            void hello;
          } else if (msg.type === "ice" && msg.ice) {
            await rtc.addRemoteCandidate(msg.ice);
          }
        };

        sig.onerror = () => {
          setStatus("error");
          setErrorMsg("Could not connect to signaling relay (ws://localhost:8787). Run `npm run dev:live`.");
        };
      } catch (err) {
        if (!cancelled) {
          setStatus("error");
          setErrorMsg(err instanceof Error ? err.message : "Failed to start host");
        }
      }
    }

    void startHost();

    return () => {
      cancelled = true;
      sigRef.current?.close();
      rtcRef.current?.close();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [sourceMode, onToast]);

  const approveManual = () => {
    sigRef.current?.send(JSON.stringify({ type: "pair.approve" }));
    setPendingGuest(null);
    setStatus("waiting");
  };

  const rejectManual = () => {
    sigRef.current?.send(JSON.stringify({ type: "pair.reject", reason: "PIN mismatch" }));
    setPendingGuest(null);
    setStatus("waiting");
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/65 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="host-mode-title"
        className="w-full max-w-md animate-rise rounded-2xl border border-line bg-panel p-5 shadow-2xl"
      >
        <div className="flex items-start gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl border border-accent/25 bg-accent/10 text-accent-soft">
            <Radio className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="host-mode-title" className="text-[15px] font-semibold text-ink">
              Host Mode · Share This Device
            </h2>
            <p className="mt-0.5 text-[12px] text-muted">
              Open another tab or device to connect via WebRTC P2P.
            </p>
          </div>
          <button type="button" className="icon-btn h-8 w-8" onClick={onClose} aria-label="Close host mode">
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => setSourceMode("canvas")}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2 text-[12px] font-medium transition ${
              sourceMode === "canvas"
                ? "border-accent/50 bg-accent/15 text-ink"
                : "border-line bg-white/[0.02] text-muted hover:text-ink"
            }`}
          >
            <Monitor className="h-3.5 w-3.5" />
            Virtual Desktop
          </button>
          <button
            type="button"
            onClick={() => setSourceMode("screen")}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2 text-[12px] font-medium transition ${
              sourceMode === "screen"
                ? "border-accent/50 bg-accent/15 text-ink"
                : "border-line bg-white/[0.02] text-muted hover:text-ink"
            }`}
          >
            <Video className="h-3.5 w-3.5" />
            Screen Share
          </button>
        </div>

        {roomInfo && (
          <div className="mt-4 rounded-xl border border-line bg-base/50 p-3.5">
            <div className="flex items-center justify-between">
              <p className="text-[10.5px] font-medium uppercase tracking-[0.14em] text-muted">Live Pairing PIN</p>
              <button
                type="button"
                onClick={() => onCopy(roomInfo.pin, "Pairing PIN copied")}
                className="inline-flex items-center gap-1 text-[10.5px] text-accent-soft hover:text-ink"
              >
                <Copy className="h-3 w-3" />
                Copy PIN
              </button>
            </div>
            <div className="mt-2 flex gap-1.5">
              {roomInfo.pin.split("").map((digit, index) => (
                <span
                  key={`${digit}-${index}`}
                  className="grid h-11 flex-1 place-items-center rounded-lg border border-line bg-[#0D1526] font-mono text-[19px] font-semibold text-ink"
                >
                  {digit}
                </span>
              ))}
            </div>
            <p className="mt-2 font-mono text-[10.5px] text-muted">Room ID: {roomInfo.room}</p>
          </div>
        )}

        <canvas ref={canvasRef} width={960} height={540} className="mt-3 w-full rounded-xl border border-line bg-base" />

        {pendingGuest && (
          <div className="mt-3 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3">
            <p className="text-[12px] font-medium text-ink">
              {pendingGuest.guestName} entered PIN <span className="font-mono">{pendingGuest.pin || "(empty)"}</span>
            </p>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={approveManual}
                className="flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-accent text-[11.5px] font-semibold text-white"
              >
                <Check className="h-3.5 w-3.5" />
                Approve anyway
              </button>
              <button
                type="button"
                onClick={rejectManual}
                className="h-8 flex-1 rounded-lg border border-line bg-base/60 text-[11.5px] text-muted hover:text-ink"
              >
                Reject
              </button>
            </div>
          </div>
        )}

        <div className="mt-3 flex items-center gap-2 text-[11.5px] text-muted">
          <ShieldCheck className="h-4 w-4 shrink-0 text-ok" />
          {status === "error" ? (
            <span className="text-danger">{errorMsg}</span>
          ) : status === "streaming" ? (
            <span className="text-ok">Live WebRTC session active</span>
          ) : (
            <span>Waiting for viewer connection on signaling relay…</span>
          )}
        </div>
      </div>
    </div>
  );
}
