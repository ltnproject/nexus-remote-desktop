import type { ReactNode } from "react";

type PillTone = "online" | "connected" | "connecting" | "offline" | "recording";

const TONES: Record<PillTone, { wrap: string; dot: string }> = {
  online: { wrap: "border-emerald-400/20 bg-emerald-400/10 text-emerald-300", dot: "bg-ok" },
  connected: { wrap: "border-emerald-400/20 bg-emerald-400/10 text-emerald-300", dot: "bg-ok" },
  connecting: { wrap: "border-amber-400/20 bg-amber-400/10 text-amber-300", dot: "bg-amber-400" },
  offline: { wrap: "border-line bg-white/[0.04] text-muted", dot: "bg-slate-500" },
  recording: { wrap: "border-danger/30 bg-danger/10 text-danger", dot: "bg-danger" },
};

export function StatusPill({
  tone,
  children,
  pulse = false,
  className = "",
}: {
  tone: PillTone;
  children?: ReactNode;
  pulse?: boolean;
  className?: string;
}) {
  const theme = TONES[tone];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium leading-none ${theme.wrap} ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${theme.dot} ${pulse ? "animate-pulseDot" : ""}`} aria-hidden />
      {children}
    </span>
  );
}
