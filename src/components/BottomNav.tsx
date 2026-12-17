import { Clock, Home, MonitorSmartphone, Settings } from "lucide-react";
import type { View } from "../lib/view";

const ITEMS: { id: View; label: string; icon: typeof Home }[] = [
  { id: "home", label: "Home", icon: Home },
  { id: "devices", label: "Devices", icon: MonitorSmartphone },
  { id: "history", label: "History", icon: Clock },
  { id: "settings", label: "Settings", icon: Settings },
];

export function BottomNav({ active, onChange }: { active: View; onChange: (view: View) => void }) {
  return (
    <nav className="sticky bottom-0 z-30 border-t border-line/70 bg-base/95 backdrop-blur-md" aria-label="Primary">
      <div className="mx-auto grid h-[68px] w-full max-w-[860px] grid-cols-4 px-2">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = active === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChange(item.id)}
              aria-current={isActive ? "page" : undefined}
              className={`relative flex flex-col items-center justify-center gap-1 rounded-lg text-[11px] transition ${
                isActive ? "text-ink" : "text-muted hover:text-ink"
              }`}
            >
              {isActive && <span className="absolute top-0 h-0.5 w-8 rounded-full bg-accent" aria-hidden />}
              <Icon className={`h-5 w-5 ${isActive ? "text-accent" : ""}`} strokeWidth={1.8} aria-hidden />
              {item.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
