import { Laptop, Monitor, Smartphone, Tablet } from "lucide-react";
import type { Device, Platform } from "@nexus/protocol";

const ICONS = {
  desktop: Monitor,
  laptop: Laptop,
  tablet: Tablet,
  phone: Smartphone,
} as const;

export function DeviceGlyph({ device, className = "h-5 w-5" }: { device: Device; className?: string }) {
  const Icon = ICONS[device.kind] ?? Monitor;
  return <Icon className={className} strokeWidth={1.7} aria-hidden />;
}

export function platformName(platform: Platform): string {
  switch (platform) {
    case "windows":
      return "Windows";
    case "macos":
      return "macOS";
    case "ios":
    case "ipados":
      return "iOS / iPadOS";
    case "android":
      return "Android";
    case "linux":
      return "Linux";
    default:
      return "Web";
  }
}
