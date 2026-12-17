import { Bell, Monitor, Settings } from "lucide-react";
import { StatusPill } from "./StatusPill";

export function TopBar({
  onlineCount,
  onNotify,
  onOpenSettings,
}: {
  onlineCount: number;
  onNotify: () => void;
  onOpenSettings: () => void;
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-base/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-[860px] items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="grid h-9 w-9 place-items-center rounded-[11px] bg-gradient-to-br from-accent to-accent-dim shadow-glow">
            <Monitor className="h-[18px] w-[18px] text-white" strokeWidth={2} aria-hidden />
          </div>
          <span className="text-[17px] font-semibold tracking-[0.12em] text-ink">NEXUS</span>
        </div>

        <div className="flex items-center gap-1.5">
          <StatusPill tone="online" pulse className="mr-1">
            Online{onlineCount > 0 ? ` · ${onlineCount}` : ""}
          </StatusPill>
          <button type="button" className="icon-btn" onClick={onNotify} aria-label="Notifications">
            <Bell className="h-[18px] w-[18px]" strokeWidth={1.8} />
          </button>
          <button type="button" className="icon-btn" onClick={onOpenSettings} aria-label="Settings">
            <Settings className="h-[18px] w-[18px]" strokeWidth={1.8} />
          </button>
        </div>
      </div>
    </header>
  );
}
