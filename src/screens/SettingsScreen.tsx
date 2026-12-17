import { useEffect, useState, type ReactNode } from "react";
import { Copy, Lock, ShieldCheck } from "lucide-react";

const STORAGE_KEY = "nexus.settings.v1";

interface Settings {
  tailscale: boolean;
  mdns: boolean;
  clipboard: boolean;
  audio: boolean;
  autoRecord: boolean;
  codec: "h264" | "h265" | "av1";
  fps: "30" | "60" | "120";
  recordPath: string;
}

const DEFAULTS: Settings = {
  tailscale: true,
  mdns: true,
  clipboard: true,
  audio: true,
  autoRecord: false,
  codec: "h265",
  fps: "60",
  recordPath: "~/Movies/NEXUS",
};

function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Settings>) };
  } catch {
    return DEFAULTS;
  }
}

export function SettingsScreen({ onCopy }: { onCopy: (value: string, label: string) => void }) {
  const [settings, setSettings] = useState<Settings>(loadSettings);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Storage can be unavailable in private/incognito contexts.
    }
  }, [settings]);

  const patch = (next: Partial<Settings>) => setSettings((current) => ({ ...current, ...next }));

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-[24px] font-semibold tracking-[-0.01em] text-ink">Settings</h1>
        <p className="mt-1 text-[12.5px] text-muted">Defaults apply to new sessions. Changes save on this device.</p>
      </header>

      <Group title="Connection">
        <Row
          title="Tailscale fallback"
          description="Use 100.64.0.0/10 peers when the LAN route is unavailable."
          control={<Toggle label="Tailscale fallback" checked={settings.tailscale} onChange={(v) => patch({ tailscale: v })} />}
        />
        <Row
          title="mDNS discovery"
          description="Find hosts advertising _nexus._tcp.local. on this network."
          control={<Toggle label="mDNS discovery" checked={settings.mdns} onChange={(v) => patch({ mdns: v })} />}
        />
        <Row
          title="Preferred codec"
          description="Falls back automatically when the host lacks hardware support."
          control={
            <Select
              label="Preferred codec"
              value={settings.codec}
              onChange={(value) => patch({ codec: value as Settings["codec"] })}
              options={[
                { value: "h265", label: "H.265" },
                { value: "h264", label: "H.264" },
                { value: "av1", label: "AV1" },
              ]}
            />
          }
        />
        <Row
          title="Target frame rate"
          description="Adaptive bitrate may lower FPS under congestion."
          control={
            <Select
              label="Target frame rate"
              value={settings.fps}
              onChange={(value) => patch({ fps: value as Settings["fps"] })}
              options={[
                { value: "120", label: "120 FPS" },
                { value: "60", label: "60 FPS" },
                { value: "30", label: "30 FPS" },
              ]}
            />
          }
        />
      </Group>

      <Group title="Privacy & security">
        <Row
          title="Host approval"
          description="Every connection requires an explicit tap on the host."
          control={
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-[10.5px] font-medium text-emerald-300">
              <Lock className="h-3 w-3" aria-hidden />
              Required
            </span>
          }
        />
        <Row
          title="Clipboard sync"
          description="Bidirectional text and image clipboard over an encrypted channel."
          control={<Toggle label="Clipboard sync" checked={settings.clipboard} onChange={(v) => patch({ clipboard: v })} />}
        />
        <Row
          title="Audio streaming"
          description="WASAPI loopback or ScreenCaptureKit audio encoded with Opus."
          control={<Toggle label="Audio streaming" checked={settings.audio} onChange={(v) => patch({ audio: v })} />}
        />
        <Row
          title="Auto-record sessions"
          description="Record incoming video and audio locally to .mkv."
          control={<Toggle label="Auto-record sessions" checked={settings.autoRecord} onChange={(v) => patch({ autoRecord: v })} />}
        />
        <Row
          title="Recording folder"
          description="Local only. Never uploaded."
          control={
            <input
              aria-label="Recording folder"
              value={settings.recordPath}
              onChange={(event) => patch({ recordPath: event.target.value })}
              className="h-9 w-44 rounded-lg border border-line bg-base/60 px-2.5 font-mono text-[11px] text-ink focus:border-accent/60 focus:outline-none"
            />
          }
        />
      </Group>

      <Group title="This device">
        <Row
          title="Certificate fingerprint"
          description="Pinned by peers during pairing."
          control={
            <button
              type="button"
              onClick={() => onCopy("9C:41:7A:2E:8B:05:D3:66:1F:AA:72:40:5E:B9:11:CD", "Fingerprint copied")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white/[0.02] px-2.5 py-1.5 text-[11px] text-muted transition hover:text-ink"
            >
              <Copy className="h-3 w-3" aria-hidden />
              Copy
            </button>
          }
        />
        <Row
          title="Device ID"
          description="nxs-7F3A-21C9"
          control={
            <button
              type="button"
              onClick={() => onCopy("nxs-7F3A-21C9", "Device ID copied")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white/[0.02] px-2.5 py-1.5 text-[11px] text-muted transition hover:text-ink"
            >
              <Copy className="h-3 w-3" aria-hidden />
              Copy
            </button>
          }
        />
      </Group>

      <div className="rounded-2xl border border-line/70 bg-panel-2/40 p-4">
        <div className="flex items-center gap-2 text-[12px] text-ink">
          <ShieldCheck className="h-4 w-4 text-ok" aria-hidden />
          NEXUS 0.1.0 · protocol v1
        </div>
        <p className="mt-1.5 text-[10.5px] leading-4 text-muted">
          This web client is the optional browser fallback. It renders a simulated host session in preview builds; the
          Tauri desktop host runs native capture, encoding and input injection.
        </p>
      </div>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card overflow-hidden">
      <h2 className="border-b border-line/70 px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-[0.13em] text-muted">
        {title}
      </h2>
      <div className="divide-y divide-line/60 px-4">{children}</div>
    </section>
  );
}

function Row({ title, description, control }: { title: string; description: string; control: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3.5">
      <div className="min-w-0">
        <p className="text-[12.5px] font-medium text-ink">{title}</p>
        <p className="mt-0.5 text-[10.5px] leading-4 text-muted">{description}</p>
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-10 rounded-full border transition ${
        checked ? "border-accent/50 bg-accent" : "border-line bg-white/[0.06]"
      }`}
    >
      <span
        className={`absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full bg-white shadow transition-all ${
          checked ? "left-[21px]" : "left-[3px]"
        }`}
      />
    </button>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="h-9 rounded-lg border border-line bg-base/60 px-2 text-[11.5px] text-ink focus:border-accent/60 focus:outline-none"
    >
      {options.map((option) => (
        <option key={option.value} value={option.value} className="bg-panel">
          {option.label}
        </option>
      ))}
    </select>
  );
}
