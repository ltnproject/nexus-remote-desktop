import type { Device, DisplayTarget, EndpointRoute } from "@nexus/protocol";

export const DEVICES: Device[] = [
  {
    id: "nxs-7F3A-21C9",
    name: "Gaming PC",
    platform: "windows",
    kind: "desktop",
    os: "Windows 11 Pro",
    arch: "x64",
    address: "192.168.1.42",
    online: true,
    lastActive: "Now",
    fingerprint: "9C:41:7A:2E:8B:05:D3:66:1F:AA:72:40:5E:B9:11:CD",
    tags: ["LAN", "Wake-on-LAN"],
    capabilities: {
      capture: true,
      input: true,
      audio: true,
      terminal: true,
      wakeOnLan: true,
      codecs: ["h264", "h265"],
      maxWidth: 3840,
      maxHeight: 2160,
    },
  },
  {
    id: "nxs-2B8D-55E1",
    name: "MacBook Neo",
    platform: "macos",
    kind: "laptop",
    os: "macOS 15.3",
    arch: "Apple Silicon",
    address: "100.84.12.7",
    online: true,
    lastActive: "2 min ago",
    fingerprint: "3D:88:C1:64:0A:BC:E2:19:F7:55:24:8D:6B:03:9E:A1",
    tags: ["Tailscale"],
    capabilities: {
      capture: true,
      input: true,
      audio: true,
      terminal: true,
      wakeOnLan: false,
      codecs: ["h264", "h265", "av1"],
      maxWidth: 3456,
      maxHeight: 2234,
    },
  },
  {
    id: "nxs-9C14-8A02",
    name: "Studio Mini",
    platform: "macos",
    kind: "desktop",
    os: "macOS 14.7",
    arch: "Intel",
    address: "192.168.1.87",
    online: false,
    lastActive: "Yesterday",
    fingerprint: "71:22:BE:9A:5C:14:0D:83:6A:F1:94:38:27:CC:50:0B",
    tags: ["LAN", "Wake-on-LAN"],
    capabilities: {
      capture: true,
      input: true,
      audio: true,
      terminal: true,
      wakeOnLan: true,
      codecs: ["h264", "h265"],
      maxWidth: 2560,
      maxHeight: 1440,
    },
  },
  {
    id: "nxs-4E6B-70FD",
    name: "Pixel Fold",
    platform: "android",
    kind: "tablet",
    os: "Android 16",
    address: "100.84.12.9",
    online: true,
    lastActive: "18 min ago",
    fingerprint: "B4:19:6F:03:EE:72:48:A5:D0:3B:C9:61:57:82:2A:F4",
    tags: ["Tailscale"],
    capabilities: {
      capture: true,
      input: false,
      audio: false,
      terminal: false,
      wakeOnLan: false,
      codecs: ["h264", "h265"],
      maxWidth: 2208,
      maxHeight: 1840,
    },
  },
];

export const TARGETS: Record<string, DisplayTarget[]> = {
  "nxs-7F3A-21C9": [
    { id: "disp-1", kind: "display", name: "Display 1", width: 1920, height: 1080, primary: true, scaleFactor: 1 },
    { id: "disp-2", kind: "display", name: "Display 2", width: 2560, height: 1440, scaleFactor: 1.25 },
    { id: "win-code", kind: "window", name: "Visual Studio Code", width: 1512, height: 982, app: "Code.exe" },
    { id: "win-figma", kind: "window", name: "Figma — NEXUS", width: 1440, height: 900, app: "Figma.exe" },
  ],
  "nxs-2B8D-55E1": [
    { id: "disp-1", kind: "display", name: "Built-in Retina Display", width: 2560, height: 1664, primary: true, scaleFactor: 2 },
    { id: "disp-2", kind: "display", name: "Studio Display", width: 2560, height: 1440 },
    { id: "win-xcode", kind: "window", name: "Xcode — NexusApp", width: 1680, height: 1050, app: "Xcode" },
    { id: "win-terminal", kind: "window", name: "Terminal — zsh", width: 1200, height: 720, app: "Terminal" },
  ],
  "nxs-9C14-8A02": [
    { id: "disp-1", kind: "display", name: "Display 1", width: 2560, height: 1440, primary: true },
  ],
  "nxs-4E6B-70FD": [
    { id: "disp-1", kind: "display", name: "Inner Display", width: 2208, height: 1840, primary: true },
  ],
};

export type HistoryEntry = {
  id: string;
  deviceId: string;
  deviceName: string;
  startedLabel: string;
  durationMin: number;
  avgLatencyMs: number;
  route: EndpointRoute;
  codec: string;
  targetName: string;
};

export const HISTORY: HistoryEntry[] = [
  {
    id: "h-1042",
    deviceId: "nxs-7F3A-21C9",
    deviceName: "Gaming PC",
    startedLabel: "Today, 18:04",
    durationMin: 48,
    avgLatencyMs: 12,
    route: "lan",
    codec: "H.265",
    targetName: "Display 1",
  },
  {
    id: "h-1041",
    deviceId: "nxs-2B8D-55E1",
    deviceName: "MacBook Neo",
    startedLabel: "Today, 09:21",
    durationMin: 26,
    avgLatencyMs: 27,
    route: "tailscale",
    codec: "H.265",
    targetName: "Built-in Retina Display",
  },
  {
    id: "h-1038",
    deviceId: "nxs-7F3A-21C9",
    deviceName: "Gaming PC",
    startedLabel: "Yesterday, 21:40",
    durationMin: 112,
    avgLatencyMs: 14,
    route: "lan",
    codec: "AV1",
    targetName: "Visual Studio Code",
  },
  {
    id: "h-1031",
    deviceId: "nxs-2B8D-55E1",
    deviceName: "MacBook Neo",
    startedLabel: "Mon, 14:02",
    durationMin: 19,
    avgLatencyMs: 31,
    route: "tailscale",
    codec: "H.264",
    targetName: "Studio Display",
  },
  {
    id: "h-1024",
    deviceId: "nxs-9C14-8A02",
    deviceName: "Studio Mini",
    startedLabel: "Sun, 11:16",
    durationMin: 7,
    avgLatencyMs: 9,
    route: "lan",
    codec: "H.264",
    targetName: "Display 1",
  },
];

export function deviceById(id: string): Device | undefined {
  return DEVICES.find((device) => device.id === id);
}
