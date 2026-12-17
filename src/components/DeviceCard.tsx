import { useState, type ReactNode } from "react";
import { Check, Copy, MoreHorizontal, Power, Wifi, Zap } from "lucide-react";
import type { Device } from "@nexus/protocol";
import { DeviceGlyph, platformName } from "./DeviceGlyph";
import { StatusPill } from "./StatusPill";

export function DeviceCard({
  device,
  primary = false,
  onConnect,
  onWake,
  onCopy,
}: {
  device: Device;
  primary?: boolean;
  onConnect: (device: Device) => void;
  onWake: (device: Device) => void;
  onCopy: (value: string, label: string) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <article className="card relative p-4 sm:p-[18px]">
      <div className="flex items-start gap-3">
        <div
          className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl border ${
            device.online ? "border-accent/20 bg-accent/10 text-accent-soft" : "border-line bg-white/[0.03] text-muted"
          }`}
        >
          <DeviceGlyph device={device} />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-[15px] font-semibold text-ink">{device.name}</h3>
            <span className="hidden shrink-0 rounded-md border border-line bg-white/[0.03] px-1.5 py-0.5 text-[10px] font-medium text-muted sm:inline">
              {platformName(device.platform)}
            </span>
          </div>
          <p className="mt-0.5 truncate font-mono text-[11.5px] text-muted">
            {device.os ?? platformName(device.platform)} · {device.address}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <StatusPill tone={device.online ? "online" : "offline"}>{device.online ? "Online" : "Offline"}</StatusPill>
            <span className="text-[11px] text-muted">Last active: {device.lastActive}</span>
          </div>
        </div>

        <div className="relative shrink-0">
          <button
            type="button"
            className="icon-btn h-8 w-8"
            aria-label={`Options for ${device.name}`}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <MoreHorizontal className="h-[18px] w-[18px]" aria-hidden />
          </button>
          {menuOpen && (
            <>
              <button
                type="button"
                className="fixed inset-0 z-30 cursor-default"
                aria-label="Close menu"
                tabIndex={-1}
                onClick={() => setMenuOpen(false)}
              />
              <div className="absolute right-0 top-9 z-40 w-48 rounded-xl border border-line bg-[#121A2C] p-1 shadow-2xl">
                <MenuItem
                  icon={<Wifi className="h-3.5 w-3.5" />}
                  label="Connect"
                  onClick={() => {
                    setMenuOpen(false);
                    if (device.online) onConnect(device);
                    else onWake(device);
                  }}
                />
                <MenuItem
                  icon={<Copy className="h-3.5 w-3.5" />}
                  label="Copy device ID"
                  onClick={() => {
                    setMenuOpen(false);
                    onCopy(device.id, "Device ID copied");
                  }}
                />
                <MenuItem
                  icon={<Copy className="h-3.5 w-3.5" />}
                  label="Copy IP address"
                  onClick={() => {
                    setMenuOpen(false);
                    onCopy(device.address, "Address copied");
                  }}
                />
                <MenuItem
                  icon={<Zap className="h-3.5 w-3.5" />}
                  label="Wake on LAN"
                  disabled={!device.online && !device.capabilities?.wakeOnLan}
                  onClick={() => {
                    setMenuOpen(false);
                    onWake(device);
                  }}
                />
              </div>
            </>
          )}
        </div>
      </div>

      {device.online ? (
        <button
          type="button"
          onClick={() => onConnect(device)}
          className={`mt-3.5 flex h-10 w-full items-center justify-center gap-2 rounded-xl text-[13px] font-medium transition ${
            primary
              ? "bg-ink text-[#0B1020] hover:bg-white"
              : "border border-line bg-white/[0.02] text-ink hover:bg-white/[0.06]"
          }`}
        >
          {primary ? `Connect to ${device.name}` : "Connect"}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => onWake(device)}
          className="mt-3.5 flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-line bg-white/[0.02] text-[13px] font-medium text-muted transition hover:text-ink"
        >
          <Power className="h-3.5 w-3.5" aria-hidden />
          Wake device
        </button>
      )}
    </article>
  );
}

function MenuItem({
  icon,
  label,
  onClick,
  disabled = false,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] text-ink/90 transition hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:text-muted/40 disabled:hover:bg-transparent"
    >
      <span className="text-muted">{icon}</span>
      {label}
      {!disabled && label === "Copy device ID" ? <Check className="ml-auto h-3 w-3 text-transparent" aria-hidden /> : null}
    </button>
  );
}
