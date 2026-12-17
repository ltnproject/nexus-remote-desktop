import { Play } from "lucide-react";
import { DeviceGlyph } from "../components/DeviceGlyph";
import { deviceById, type HistoryEntry } from "../lib/data";
import { formatDurationMinutes, summarizeHistory } from "../lib/telemetry";

const ROUTE_LABEL: Record<string, string> = {
  lan: "LAN",
  tailscale: "Tailscale",
  manual: "Manual",
  relay: "Relay",
};

export function HistoryScreen({
  entries,
  onReconnect,
}: {
  entries: HistoryEntry[];
  onReconnect: (deviceName: string) => void;
}) {
  const stats = summarizeHistory(entries);

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-[24px] font-semibold tracking-[-0.01em] text-ink">History</h1>
        <p className="mt-1 text-[12.5px] text-muted">Encrypted sessions across your paired devices.</p>
      </header>

      <div className="grid grid-cols-3 gap-2.5">
        <StatCard label="Sessions" value={String(stats.sessions)} />
        <StatCard label="Time" value={formatDurationMinutes(stats.totalMinutes)} />
        <StatCard label="Avg latency" value={`${stats.avgLatencyMs} ms`} />
      </div>

      <section className="card divide-y divide-line/70">
        {entries.map((entry) => {
          const device = deviceById(entry.deviceId);
          return (
            <div key={entry.id} className="flex flex-wrap items-center gap-3 p-4 sm:flex-nowrap">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line bg-white/[0.03] text-muted">
                {device ? <DeviceGlyph device={device} className="h-4 w-4" /> : null}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium text-ink">{entry.deviceName}</p>
                <p className="mt-0.5 truncate text-[11px] text-muted">
                  {entry.startedLabel} · {ROUTE_LABEL[entry.route] ?? entry.route} · {entry.codec} · {entry.targetName}
                </p>
              </div>
              <div className="flex items-center gap-3 sm:shrink-0">
                <div className="text-right">
                  <p className="text-[12px] font-medium text-ink">{formatDurationMinutes(entry.durationMin)}</p>
                  <p className="text-[10.5px] text-muted">{entry.avgLatencyMs} ms avg</p>
                </div>
                <button
                  type="button"
                  onClick={() => onReconnect(entry.deviceName)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white/[0.02] px-2.5 py-1.5 text-[11.5px] text-muted transition hover:text-ink"
                >
                  <Play className="h-3 w-3" aria-hidden />
                  Reconnect
                </button>
              </div>
            </div>
          );
        })}
        {entries.length === 0 && <p className="p-6 text-center text-[12.5px] text-muted">No sessions yet.</p>}
      </section>
      <p className="px-1 text-[10.5px] leading-4 text-muted/70">
        Session metadata stays on this device. Recordings and transferred files never pass through the signaling relay.
      </p>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-3 sm:p-3.5">
      <p className="text-[10px] uppercase tracking-[0.12em] text-muted">{label}</p>
      <p className="mt-1 text-[17px] font-semibold text-ink">{value}</p>
    </div>
  );
}
