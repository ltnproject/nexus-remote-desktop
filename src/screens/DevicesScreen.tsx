import { useState } from "react";
import { Copy, QrCode, Search } from "lucide-react";
import type { Device } from "@nexus/protocol";
import { DeviceCard } from "../components/DeviceCard";
import { StatusPill } from "../components/StatusPill";

function hashSeed(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function isFinder(row: number, col: number, size: number): boolean {
  const inBox = (r0: number, c0: number) => {
    const r = row - r0;
    const c = col - c0;
    if (r < 0 || r > 6 || c < 0 || c > 6) return false;
    const border = r === 0 || r === 6 || c === 0 || c === 6;
    const core = r >= 2 && r <= 4 && c >= 2 && c <= 4;
    return border || core;
  };
  return inBox(0, 0) || inBox(0, size - 7) || inBox(size - 7, 0);
}

function QrPreview({ seed }: { seed: string }) {
  const size = 21;
  const base = hashSeed(seed);
  const cells = [];
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      const finder = isFinder(row, col, size);
      const inFinderArea =
        (row < 7 && col < 7) || (row < 7 && col >= size - 7) || (row >= size - 7 && col < 7);
      const value = ((base >>> ((row * 3 + col) % 24)) ^ (row * 17 + col * 31)) % 3 === 0;
      const filled = inFinderArea ? finder : value;
      cells.push(<span key={`${row}-${col}`} className={filled ? "bg-[#0B1020]" : "bg-transparent"} />);
    }
  }
  return (
    <div
      className="grid h-[92px] w-[92px] shrink-0 gap-px rounded-lg bg-[#E7EAF3] p-2"
      style={{ gridTemplateColumns: "repeat(21, minmax(0, 1fr))" }}
      aria-hidden
    >
      {cells}
    </div>
  );
}

export function DevicesScreen({
  devices,
  onConnect,
  onWake,
  onCopy,
}: {
  devices: Device[];
  onConnect: (device: Device) => void;
  onWake: (device: Device) => void;
  onCopy: (value: string, label: string) => void;
}) {
  const [query, setQuery] = useState("");
  const normalized = query.trim().toLowerCase();
  const filtered = devices.filter((device) =>
    [device.name, device.id, device.address, device.os ?? ""].some((field) => field.toLowerCase().includes(normalized)),
  );
  const online = devices.filter((device) => device.online).length;

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-[24px] font-semibold tracking-[-0.01em] text-ink">Devices</h1>
        <p className="mt-1 text-[12.5px] text-muted">
          {devices.length} paired · {online} online · end-to-end encrypted
        </p>
      </header>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
        <label htmlFor="device-search" className="sr-only">
          Search devices
        </label>
        <input
          id="device-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search name, ID or address"
          className="h-10 w-full rounded-xl border border-line bg-panel/60 pl-9 pr-3 text-[12.5px] text-ink placeholder:text-muted/60 focus:border-accent/60 focus:outline-none focus:ring-2 focus:ring-accent/20"
        />
      </div>

      <div className="space-y-2.5">
        {filtered.map((device) => (
          <DeviceCard key={device.id} device={device} onConnect={onConnect} onWake={onWake} onCopy={onCopy} />
        ))}
        {filtered.length === 0 && (
          <div className="card p-8 text-center">
            <p className="text-[13px] text-ink">No devices match “{query}”.</p>
            <p className="mt-1 text-[11.5px] text-muted">Check the device ID or pair a new device below.</p>
          </div>
        )}
      </div>

      <section className="card p-4 sm:p-[18px]" aria-labelledby="pair-new">
        <div className="flex items-start gap-3">
          <QrPreview seed="nexus-pair-482913" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="pair-new" className="text-[14px] font-semibold text-ink">
                Pair a device
              </h2>
              <StatusPill tone="online" pulse>
                Awaiting scan
              </StatusPill>
            </div>
            <p className="mt-1 text-[11.5px] leading-5 text-muted">
              Scan from NEXUS on iOS, iPadOS or Android, or enter the code shown on the host.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="rounded-lg border border-line bg-base/60 px-2 py-1 font-mono text-[11px] text-ink/80">
                nxs-pair · 482 913
              </span>
              <button
                type="button"
                onClick={() => onCopy("nexus://pair/482913", "Pairing link copied")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white/[0.02] px-2 py-1 text-[11px] text-muted transition hover:text-ink"
              >
                <Copy className="h-3 w-3" aria-hidden />
                Copy link
              </button>
            </div>
          </div>
        </div>
        <p className="mt-3 flex items-center gap-1.5 border-t border-line/70 pt-3 text-[10.5px] text-muted/70">
          <QrCode className="h-3.5 w-3.5" aria-hidden />
          QR expires in 4:58 · pinned certificates only
        </p>
      </section>
    </div>
  );
}
