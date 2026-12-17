import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Clipboard,
  Circle,
  FileUp,
  Keyboard,
  Loader2,
  Lock,
  Maximize,
  Minimize,
  Monitor,
  MousePointer2,
  Power,
  Square,
  Terminal,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { sha256Hex, type Device, type DisplayTarget, type EndpointRoute } from "@nexus/protocol";
import { DeviceGlyph, platformName } from "../components/DeviceGlyph";
import { StatusPill } from "../components/StatusPill";
import {
  formatBytes,
  formatSeconds,
  initialTelemetry,
  latencyQuality,
  nextTelemetry,
  resolutionLabel,
  shortFingerprint,
  type Quality,
} from "../lib/telemetry";

const ROUTE_LABEL: Record<EndpointRoute, string> = {
  lan: "LAN",
  tailscale: "Tailscale",
  manual: "Manual IP",
  relay: "Relay",
};

const QUALITY_DOT: Record<Quality, string> = {
  excellent: "bg-ok",
  good: "bg-emerald-300",
  fair: "bg-amber-300",
  poor: "bg-danger",
};

const HANDSHAKE_STEPS = ["Resolve route + mDNS", "TLS 1.3 signaling", "DTLS-SRTP + certificate pin", "Attach data channels"];

export interface SessionSummary {
  elapsedSeconds: number;
  avgLatencyMs: number;
  targetName: string;
  recording: boolean;
  route: EndpointRoute;
}

type Sheet = "clipboard" | "terminal" | "files" | null;
type TransferStatus = "sending" | "verifying" | "done";

interface Transfer {
  id: string;
  name: string;
  size: number;
  progress: number;
  status: TransferStatus;
  hash?: string;
}

interface TerminalLine {
  text: string;
  tone: "cmd" | "out" | "sys";
}

const REMOTE_CLIPBOARD = "ssh lightning@gaming-pc.tailnet.ts.net — tail -f ~/logs/nexus.log";

function terminalSeed(shell: "powershell" | "zsh"): TerminalLine[] {
  return shell === "powershell"
    ? [
        { text: "NEXUS PTY · channel 5 · DTLS-SRTP", tone: "sys" },
        { text: "PowerShell 7.4.6 · Windows 11 Pro", tone: "sys" },
        { text: "", tone: "out" },
      ]
    : [
        { text: "NEXUS PTY · channel 5 · DTLS-SRTP", tone: "sys" },
        { text: "zsh 5.9 (arm64-apple-darwin24.0)", tone: "sys" },
        { text: "", tone: "out" },
      ];
}

function terminalOutput(command: string, shell: "powershell" | "zsh"): string[] {
  const first = command.split(/\s+/)[0].toLowerCase();
  switch (first) {
    case "help":
      return ["help  ls  pwd  whoami  ping  clear  exit", "Commands run on the host PTY, never in the browser."];
    case "ls":
    case "dir":
      return shell === "powershell"
        ? ["    Directory: C:\\Users\\lightning\\nexus", "Mode   Name", "d----  src", "d----  src-tauri", "-a---  README.md"]
        : ["src   src-tauri   shared-protocol   tests", "README.md   BUILD_STATUS.md"];
    case "pwd":
      return [shell === "powershell" ? "C:\\Users\\lightning\\nexus" : "/Users/lightning/nexus"];
    case "whoami":
      return [shell === "powershell" ? "gaming-pc\\lightning" : "lightning"];
    case "ping":
      return [
        "PING 192.168.1.42 (192.168.1.42): 56 data bytes",
        "64 bytes: icmp_seq=0 ttl=64 time=0.42 ms",
        "64 bytes: icmp_seq=1 ttl=64 time=0.38 ms",
      ];
    case "nexus":
      return ["nexus 0.1.0 · session encrypted · host healthy", "capture: dxgi · encoder: h265 (nvenc) · input: SendInput"];
    default:
      return [`${first}: command not found`];
  }
}

export function Viewer({
  device,
  route,
  targets,
  onDisconnect,
  onToast,
}: {
  device: Device;
  route: EndpointRoute;
  targets: DisplayTarget[];
  onDisconnect: (summary: SessionSummary) => void;
  onToast: (message: string, tone?: "info" | "success" | "error") => void;
}) {
  const [phase, setPhase] = useState<"handshake" | "live">("handshake");
  const [step, setStep] = useState(0);
  const [target, setTarget] = useState<DisplayTarget | undefined>(targets[0]);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [sample, setSample] = useState(() => initialTelemetry(route));
  const [actions, setActions] = useState({ keyboard: true, mouse: true, audio: true });
  const [fullscreen, setFullscreen] = useState(false);
  const [recording, setRecording] = useState<{ startedAt: number; elapsed: number } | null>(null);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [dragOver, setDragOver] = useState(false);

  const [clipboard, setClipboard] = useState("Build finished in 42.8s. Artifacts are ready for review.");
  const [clipboardSyncedAt, setClipboardSyncedAt] = useState<string | null>(null);
  const [terminalShell, setTerminalShell] = useState<"powershell" | "zsh">(device.platform === "macos" ? "zsh" : "powershell");
  const [terminalLines, setTerminalLines] = useState<TerminalLine[]>(() => terminalSeed(device.platform === "macos" ? "zsh" : "powershell"));
  const [terminalInput, setTerminalInput] = useState("");

  const stageRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const terminalEndRef = useRef<HTMLDivElement>(null);
  const startedAtRef = useRef(Date.now());
  const latencyRef = useRef({ sum: 0, count: 0 });

  useEffect(() => {
    const stepTimer = window.setInterval(() => setStep((current) => Math.min(current + 1, HANDSHAKE_STEPS.length - 1)), 380);
    const liveTimer = window.setTimeout(() => setPhase("live"), 1600);
    return () => {
      window.clearInterval(stepTimer);
      window.clearTimeout(liveTimer);
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setSample((previous) => nextTelemetry(previous, route)), 1300);
    return () => window.clearInterval(timer);
  }, [route]);

  useEffect(() => {
    latencyRef.current.sum += sample.latencyMs;
    latencyRef.current.count += 1;
  }, [sample]);

  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => {
      setRecording((current) => (current ? { ...current, elapsed: Math.floor((Date.now() - current.startedAt) / 1000) } : current));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [recording]);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    terminalEndRef.current?.scrollIntoView({ block: "end" });
  }, [terminalLines, sheet]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setTransfers((current) => {
        const active = current.some((item) => item.status !== "done");
        if (!active) return current;
        return current.map((item) => {
          if (item.status === "sending") {
            const progress = Math.min(100, item.progress + 9 + Math.random() * 15);
            const nextStatus: TransferStatus = progress >= 100 ? (item.hash ? "done" : "verifying") : "sending";
            return { ...item, progress, status: nextStatus };
          }
          if (item.status === "verifying" && item.hash) return { ...item, status: "done" };
          return item;
        });
      });
    }, 650);
    return () => window.clearInterval(timer);
  }, []);

  const quality = latencyQuality(sample.latencyMs, sample.lossPct);

  const toggle = (key: "keyboard" | "mouse" | "audio") => {
    setActions((current) => {
      const next = { ...current, [key]: !current[key] };
      if (key === "audio") {
        onToast(next.audio ? "Audio stream on · Opus 48 kHz stereo" : "Audio stream muted", "info");
      }
      return next;
    });
  };

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (stageRef.current) await stageRef.current.requestFullscreen();
    } catch {
      onToast("Fullscreen is blocked in this preview frame", "error");
    }
  };

  const startRecording = () => {
    setRecording({ startedAt: Date.now(), elapsed: 0 });
    onToast("Recording · ~/Movies/NEXUS/session.mkv", "info");
  };

  const stopRecording = () => {
    setRecording(null);
    onToast("Recording saved · 1080p H.265 with Opus audio", "success");
  };

  const disconnect = () => {
    const avg = latencyRef.current.count > 0 ? Math.round(latencyRef.current.sum / latencyRef.current.count) : sample.latencyMs;
    onDisconnect({
      elapsedSeconds: Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000)),
      avgLatencyMs: avg,
      targetName: target?.name ?? "Display",
      recording: Boolean(recording),
      route,
    });
  };

  const onFiles = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;
    const base = Date.now();
    const draft: Transfer[] = list.map((file, index) => ({
      id: `${base}-${index}`,
      name: file.name,
      size: file.size,
      progress: 0,
      status: "sending",
    }));
    setTransfers((current) => [...current, ...draft]);
    onToast(`Sending ${list.length} file${list.length > 1 ? "s" : ""} over the encrypted channel`, "info");

    await Promise.all(
      list.map(async (file, index) => {
        if (file.size > 16 * 1024 * 1024) return;
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          const hash = await sha256Hex(bytes);
          setTransfers((current) => current.map((item) => (item.id === `${base}-${index}` ? { ...item, hash } : item)));
        } catch {
          // Hashing is best-effort in the preview; the host always verifies.
        }
      }),
    );
  };

  const runCommand = (raw: string) => {
    const command = raw.trim();
    if (!command) return;
    if (command === "clear") {
      setTerminalLines([]);
      return;
    }
    if (command === "exit") {
      setSheet(null);
      return;
    }
    setTerminalLines((current) => [...current, { text: `${promptFor(terminalShell)} ${command}`, tone: "cmd" }, ...terminalOutput(command, terminalShell).map((text) => ({ text, tone: "out" as const }))]);
    setTerminalInput("");
  };

  const doneTransfers = transfers.filter((item) => item.status === "done").length;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-base">
      <header className="z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-line/70 bg-base/85 px-3 backdrop-blur sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-accent/20 bg-accent/10 text-accent-soft">
            <DeviceGlyph device={device} className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-[13.5px] font-semibold text-ink">{device.name}</p>
            <p className="truncate text-[10.5px] text-muted">
              {device.os ?? platformName(device.platform)} · {ROUTE_LABEL[route]} · {device.address}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {recording && (
            <StatusPill tone="recording" pulse className="hidden sm:inline-flex">
              REC {formatSeconds(recording.elapsed)}
            </StatusPill>
          )}
          <StatusPill tone={phase === "live" ? "connected" : "connecting"} pulse={phase !== "live"}>
            {phase === "live" ? "Connected" : "Connecting"}
          </StatusPill>

          <div className="relative">
            <button
              type="button"
              onClick={() => setSwitcherOpen((open) => !open)}
              aria-expanded={switcherOpen}
              className="flex h-8 max-w-[190px] items-center gap-1.5 rounded-lg border border-line bg-white/[0.03] px-2 text-[11.5px] text-ink transition hover:bg-white/[0.07]"
            >
              <Monitor className="h-3.5 w-3.5 text-muted" aria-hidden />
              <span className="truncate">{target?.name ?? "Select target"}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden />
            </button>

            {switcherOpen && (
              <>
                <button
                  type="button"
                  className="fixed inset-0 z-30 cursor-default"
                  aria-label="Close target switcher"
                  tabIndex={-1}
                  onClick={() => setSwitcherOpen(false)}
                />
                <div className="absolute right-0 top-10 z-40 w-[290px] max-w-[calc(100vw-1.5rem)] rounded-xl border border-line bg-[#121A2C] p-1.5 shadow-2xl">
                  {(["display", "window"] as const).map((kind) => {
                    const items = targets.filter((item) => item.kind === kind);
                    if (items.length === 0) return null;
                    return (
                      <div key={kind} className="py-1">
                        <p className="px-2 py-1 text-[9.5px] font-medium uppercase tracking-[0.14em] text-muted">
                          {kind === "display" ? "Displays" : "Windows"}
                        </p>
                        {items.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setTarget(item);
                              setSwitcherOpen(false);
                              onToast(`Switched to ${item.name}`, "info");
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[12px] text-ink/90 transition hover:bg-white/[0.06]"
                          >
                            <span className="min-w-0 flex-1 truncate">{item.name}</span>
                            <span className="shrink-0 font-mono text-[9.5px] text-muted">
                              {item.width}×{item.height}
                            </span>
                            {target?.id === item.id && <Check className="h-3.5 w-3.5 shrink-0 text-accent-soft" aria-hidden />}
                          </button>
                        ))}
                      </div>
                    );
                  })}
                  <p className="border-t border-line/70 px-2 py-1.5 text-[9.5px] leading-4 text-muted/70">
                    Window targets recover automatically if the app closes.
                  </p>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-3 py-3 sm:px-5 sm:py-4">
        <div
          ref={stageRef}
          className="stage-bg relative flex min-h-[260px] flex-1 items-center justify-center overflow-hidden rounded-2xl border border-line bg-[#0A0F1F]"
          onPointerMove={(event) => {
            if (!actions.mouse || !cursorRef.current) return;
            const rect = event.currentTarget.getBoundingClientRect();
            cursorRef.current.style.opacity = "1";
            cursorRef.current.style.transform = `translate(${event.clientX - rect.left}px, ${event.clientY - rect.top}px)`;
          }}
          onPointerLeave={() => {
            if (cursorRef.current) cursorRef.current.style.opacity = "0";
          }}
          onDragOver={(event) => {
            event.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragOver(false);
            void onFiles(event.dataTransfer.files);
          }}
        >
          <div className="absolute inset-0 grid place-items-center px-6">
            <div className="text-center">
              <Monitor className="mx-auto h-9 w-9 text-accent/70" strokeWidth={1.4} aria-hidden />
              <p className="mt-2.5 text-[16px] font-semibold text-ink">Remote Display</p>
              <p className="mt-1 font-mono text-[11px] text-muted">
                {target ? `${target.width} × ${target.height}` : "No target"} · 60 FPS target
              </p>
              <p className="mt-4 hidden text-[10.5px] text-muted/50 sm:block">Drag files here to send over the encrypted channel</p>
            </div>
          </div>

          <div
            ref={cursorRef}
            aria-hidden
            className="pointer-events-none absolute left-0 top-0 z-10 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/80 bg-white/20 opacity-0 transition-opacity duration-150"
          />

          {recording && (
            <div className="absolute left-3 top-3 z-20 flex items-center gap-1.5 rounded-full border border-danger/30 bg-base/80 px-2.5 py-1 text-[10.5px] text-danger backdrop-blur">
              <span className="h-1.5 w-1.5 animate-pulseDot rounded-full bg-danger" aria-hidden />
              REC {formatSeconds(recording.elapsed)}
            </div>
          )}

          {transfers.length > 0 && (
            <button
              type="button"
              onClick={() => setSheet("files")}
              className="absolute bottom-3 left-3 z-20 flex items-center gap-1.5 rounded-full border border-line bg-base/80 px-2.5 py-1 text-[10.5px] text-ink/80 backdrop-blur transition hover:border-accent/40"
            >
              <FileUp className="h-3 w-3 text-accent-soft" aria-hidden />
              {doneTransfers}/{transfers.length} files verified
            </button>
          )}

          {phase === "handshake" && (
            <div className="absolute inset-0 z-30 grid place-items-center bg-base/70 p-5 backdrop-blur-sm">
              <div className="w-full max-w-[290px]">
                <div className="flex items-center gap-2 text-[12.5px] font-medium text-ink">
                  <Loader2 className="h-4 w-4 animate-spin text-accent-soft" aria-hidden />
                  Establishing secure session
                </div>
                <ol className="mt-3 space-y-1.5">
                  {HANDSHAKE_STEPS.map((label, index) => (
                    <li key={label} className="flex items-center gap-2 text-[11px]">
                      <span
                        className={`grid h-4 w-4 place-items-center rounded-full border text-[9px] ${
                          index < step
                            ? "border-emerald-400/30 bg-emerald-400/10 text-ok"
                            : index === step
                              ? "border-accent/40 bg-accent/15 text-accent-soft"
                              : "border-line text-muted/50"
                        }`}
                      >
                        {index < step ? "✓" : index + 1}
                      </span>
                      <span className={index <= step ? "text-ink/85" : "text-muted/60"}>{label}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          )}

          {dragOver && (
            <div className="absolute inset-2 z-40 grid place-items-center rounded-xl border-2 border-dashed border-accent/60 bg-accent/10">
              <div className="text-center">
                <FileUp className="mx-auto h-7 w-7 text-accent-soft" strokeWidth={1.6} aria-hidden />
                <p className="mt-2 text-[13px] font-medium text-ink">Drop files to send</p>
                <p className="mt-0.5 text-[10.5px] text-muted">Chunked · SHA-256 verified · E2E encrypted</p>
              </div>
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-between gap-3 px-0.5 text-[11.5px]">
          <p className="flex items-center gap-1.5 text-muted">
            <span className={`h-1.5 w-1.5 rounded-full ${QUALITY_DOT[quality]}`} aria-hidden />
            Latency: <span className="font-medium text-ink">{sample.latencyMs} ms</span>
            <span className="hidden text-muted/80 sm:inline">· {sample.bitrateKbps} kbps</span>
          </p>
          <p className="font-mono text-[10.5px] text-muted">
            {target ? resolutionLabel(target.width, target.height) : "—"} • H.265 • {sample.fps} FPS
          </p>
        </div>

        <div className="grid shrink-0 grid-cols-2 gap-2 sm:grid-cols-4">
          <ActionTile icon={<Keyboard className="h-[18px] w-[18px]" />} label="Keyboard" active={actions.keyboard} onClick={() => toggle("keyboard")} />
          <ActionTile icon={<MousePointer2 className="h-[18px] w-[18px]" />} label="Mouse" active={actions.mouse} onClick={() => toggle("mouse")} />
          <ActionTile
            icon={actions.audio ? <Volume2 className="h-[18px] w-[18px]" /> : <VolumeX className="h-[18px] w-[18px]" />}
            label="Audio"
            active={actions.audio}
            onClick={() => toggle("audio")}
          />
          <ActionTile
            icon={fullscreen ? <Minimize className="h-[18px] w-[18px]" /> : <Maximize className="h-[18px] w-[18px]" />}
            label="Fullscreen"
            active={fullscreen}
            onClick={() => void toggleFullscreen()}
          />
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <Chip icon={<Clipboard className="h-3.5 w-3.5" />} label="Clipboard" active={sheet === "clipboard"} onClick={() => setSheet("clipboard")} />
          <Chip icon={<Terminal className="h-3.5 w-3.5" />} label="Terminal" active={sheet === "terminal"} onClick={() => setSheet("terminal")} />
          <Chip
            icon={<FileUp className="h-3.5 w-3.5" />}
            label={transfers.length > 0 ? `Files · ${transfers.length}` : "Files"}
            active={sheet === "files"}
            onClick={() => setSheet("files")}
          />
          <Chip
            icon={recording ? <Square className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5" />}
            label={recording ? `Stop · ${formatSeconds(recording.elapsed)}` : "Record"}
            active={Boolean(recording)}
            danger
            onClick={() => (recording ? stopRecording() : startRecording())}
          />
        </div>

        <div className="flex shrink-0 items-center justify-between gap-3 rounded-xl border border-line bg-panel-2/60 px-3 py-2">
          <p className="flex min-w-0 items-center gap-1.5 text-[11px] text-muted">
            <Lock className="h-3.5 w-3.5 shrink-0 text-ok" aria-hidden />
            <span className="truncate">Secure encrypted session</span>
            <span className="hidden truncate font-mono text-[9.5px] text-muted/60 md:inline">{shortFingerprint(device.fingerprint)}</span>
          </p>
          <button
            type="button"
            onClick={disconnect}
            className="flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 text-[11.5px] font-medium text-danger transition hover:bg-danger/10"
          >
            <Power className="h-3.5 w-3.5" aria-hidden />
            Disconnect
          </button>
        </div>
      </main>

      {sheet === "terminal" && (
        <div className="fixed inset-0 z-40">
          <button type="button" aria-label="Close terminal" className="absolute inset-0 bg-black/40 backdrop-blur-[1px]" onClick={() => setSheet(null)} />
          <section className="absolute inset-x-0 bottom-0 flex max-h-[72dvh] flex-col rounded-t-2xl border border-line bg-[#0C1322] shadow-2xl sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[600px] sm:rounded-2xl">
            <div className="flex items-center gap-2 border-b border-line/70 px-3.5 py-2.5">
              <Terminal className="h-3.5 w-3.5 text-accent-soft" aria-hidden />
              <p className="text-[12px] font-medium text-ink">Terminal</p>
              <span className="rounded-md border border-line px-1.5 py-0.5 font-mono text-[9.5px] text-muted">PTY · ch 5</span>
              <select
                aria-label="Terminal shell"
                value={terminalShell}
                onChange={(event) => {
                  const nextShell = event.target.value as "powershell" | "zsh";
                  setTerminalShell(nextShell);
                  setTerminalLines(terminalSeed(nextShell));
                }}
                className="ml-auto h-7 rounded-md border border-line bg-base/60 px-1.5 text-[10.5px] text-ink focus:outline-none"
              >
                <option value="powershell" className="bg-panel">PowerShell</option>
                <option value="zsh" className="bg-panel">zsh</option>
              </select>
              <button type="button" className="icon-btn h-7 w-7" onClick={() => setSheet(null)} aria-label="Close terminal">
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-3.5 py-3 font-mono text-[11.5px] leading-5">
              {terminalLines.map((line, index) => (
                <p
                  key={`${index}-${line.text.slice(0, 12)}`}
                  className={line.tone === "cmd" ? "text-ink" : line.tone === "sys" ? "text-accent-soft/80" : "text-[#AEB9CD]"}
                >
                  {line.text || "\u00a0"}
                </p>
              ))}
              <div ref={terminalEndRef} />
            </div>
            <form
              className="flex items-center gap-2 border-t border-line/70 px-3.5 py-2"
              onSubmit={(event) => {
                event.preventDefault();
                runCommand(terminalInput);
              }}
            >
              <span className="shrink-0 font-mono text-[10.5px] text-ok">{promptFor(terminalShell)}</span>
              <input
                value={terminalInput}
                onChange={(event) => setTerminalInput(event.target.value)}
                aria-label="Terminal command"
                autoComplete="off"
                spellCheck={false}
                placeholder="help"
                className="h-7 min-w-0 flex-1 bg-transparent font-mono text-[11.5px] text-ink placeholder:text-muted/40 focus:outline-none"
              />
              <span className="shrink-0 rounded border border-line px-1 py-0.5 text-[9px] text-muted">↵</span>
            </form>
          </section>
        </div>
      )}

      {sheet === "clipboard" && (
        <div className="fixed inset-0 z-40">
          <button type="button" aria-label="Close clipboard" className="absolute inset-0 bg-black/40 backdrop-blur-[1px]" onClick={() => setSheet(null)} />
          <section className="absolute inset-x-0 bottom-0 rounded-t-2xl border border-line bg-[#0C1322] p-4 shadow-2xl sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[400px] sm:rounded-2xl">
            <div className="flex items-center gap-2">
              <Clipboard className="h-3.5 w-3.5 text-accent-soft" aria-hidden />
              <p className="text-[12px] font-medium text-ink">Clipboard sync</p>
              <button type="button" className="icon-btn ml-auto h-7 w-7" onClick={() => setSheet(null)} aria-label="Close clipboard">
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
            <p className="mt-1 text-[10.5px] text-muted">
              {clipboardSyncedAt ? `Last sync ${clipboardSyncedAt}` : "Bidirectional over an encrypted channel"}
            </p>
            <label htmlFor="clipboard-text" className="sr-only">
              Clipboard text
            </label>
            <textarea
              id="clipboard-text"
              value={clipboard}
              onChange={(event) => setClipboard(event.target.value)}
              rows={5}
              className="mt-2.5 w-full resize-none rounded-xl border border-line bg-base/60 p-2.5 text-[12px] leading-5 text-ink focus:border-accent/60 focus:outline-none"
            />
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setClipboardSyncedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
                  onToast("Clipboard sent to remote", "success");
                }}
                className="h-8 flex-1 rounded-lg bg-accent text-[11.5px] font-medium text-white transition hover:bg-accent-soft"
              >
                Send to remote
              </button>
              <button
                type="button"
                onClick={() => {
                  setClipboard(REMOTE_CLIPBOARD);
                  setClipboardSyncedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
                  onToast("Pulled remote clipboard", "info");
                }}
                className="h-8 flex-1 rounded-lg border border-line bg-white/[0.02] text-[11.5px] text-ink transition hover:bg-white/[0.06]"
              >
                Pull from remote
              </button>
            </div>
            <p className="mt-2 text-[10px] text-muted/70">Images sync automatically when clipboard sync is enabled on both devices.</p>
          </section>
        </div>
      )}

      {sheet === "files" && (
        <div className="fixed inset-0 z-40">
          <button type="button" aria-label="Close transfers" className="absolute inset-0 bg-black/40 backdrop-blur-[1px]" onClick={() => setSheet(null)} />
          <section className="absolute inset-x-0 bottom-0 flex max-h-[72dvh] flex-col rounded-t-2xl border border-line bg-[#0C1322] shadow-2xl sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[440px] sm:rounded-2xl">
            <div className="flex items-center gap-2 border-b border-line/70 px-3.5 py-2.5">
              <FileUp className="h-3.5 w-3.5 text-accent-soft" aria-hidden />
              <p className="text-[12px] font-medium text-ink">File transfers</p>
              <span className="rounded-md border border-line px-1.5 py-0.5 text-[9.5px] text-muted">{transfers.length}</span>
              <button type="button" className="icon-btn ml-auto h-7 w-7" onClick={() => setSheet(null)} aria-label="Close transfers">
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-2">
              {transfers.length === 0 && (
                <div className="px-3 py-8 text-center">
                  <FileUp className="mx-auto h-6 w-6 text-muted/50" aria-hidden />
                  <p className="mt-2 text-[12px] text-ink">No transfers yet</p>
                  <p className="mt-0.5 text-[10.5px] text-muted">Drag files onto the remote display.</p>
                </div>
              )}
              {transfers.map((item) => (
                <div key={item.id} className="rounded-xl px-2 py-2.5">
                  <div className="flex items-center gap-2">
                    <FileUp className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden />
                    <p className="min-w-0 flex-1 truncate text-[11.5px] text-ink">{item.name}</p>
                    <span className="shrink-0 text-[10px] text-muted">{formatBytes(item.size)}</span>
                    {item.status === "done" ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-ok" aria-label="Verified" />
                    ) : (
                      <span className="shrink-0 text-[9.5px] text-muted">{Math.round(item.progress)}%</span>
                    )}
                  </div>
                  <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-line">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${item.status === "done" ? "bg-ok" : "bg-accent"}`}
                      style={{ width: `${item.progress}%` }}
                    />
                  </div>
                  <p className="mt-1 truncate font-mono text-[9px] text-muted/70">
                    {item.status === "done"
                      ? item.hash
                        ? `SHA-256 ${item.hash.slice(0, 20)}…`
                        : "SHA-256 verified by host"
                      : item.status === "verifying"
                        ? "Verifying SHA-256…"
                        : "Sending chunks…"}
                  </p>
                </div>
              ))}
            </div>
            <p className="border-t border-line/70 px-3.5 py-2 text-[9.5px] text-muted/70">
              Files never touch the signaling relay. Chunks travel on DataChannel 3.
            </p>
          </section>
        </div>
      )}
    </div>
  );
}

function promptFor(shell: "powershell" | "zsh"): string {
  return shell === "powershell" ? "PS C:\\Users\\lightning>" : "lightning@nexus ~ %";
}

function ActionTile({
  icon,
  label,
  active,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex h-[64px] flex-col items-center justify-center gap-1.5 rounded-xl border text-[11.5px] transition sm:h-[70px] ${
        active
          ? "border-accent/40 bg-accent/[0.12] text-ink"
          : "border-line bg-panel/80 text-muted hover:bg-white/[0.05] hover:text-ink"
      }`}
    >
      <span className={active ? "text-accent-soft" : "text-muted"}>{icon}</span>
      {label}
    </button>
  );
}

function Chip({
  icon,
  label,
  active,
  danger = false,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  active: boolean;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] transition ${
        active
          ? danger
            ? "border-danger/40 bg-danger/10 text-danger"
            : "border-accent/40 bg-accent/10 text-ink"
          : "border-line bg-white/[0.02] text-muted hover:text-ink"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
