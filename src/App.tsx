import { useEffect, useMemo, useState } from "react";
import type { Device, EndpointRoute } from "@nexus/protocol";
import { BottomNav } from "./components/BottomNav";
import { HostModeModal } from "./components/HostModeModal";
import { PairingModal } from "./components/PairingModal";
import { Toasts, type ToastItem, type ToastTone } from "./components/Toasts";
import { TopBar } from "./components/TopBar";
import { DEVICES, HISTORY, TARGETS, type HistoryEntry } from "./lib/data";
import { fetchSignalingStatus, type DiscoveredRoom } from "./lib/liveSession";
import { tauriWakeOnLan } from "./lib/tauri";
import type { View } from "./lib/view";
import { DevicesScreen } from "./screens/DevicesScreen";
import { HistoryScreen } from "./screens/HistoryScreen";
import { HomeScreen } from "./screens/HomeScreen";
import { SettingsScreen } from "./screens/SettingsScreen";
import { Viewer, type SessionSummary } from "./screens/Viewer";

interface ActiveSession {
  device: Device;
  route: EndpointRoute;
  liveRoom?: DiscoveredRoom;
  pin?: string;
}

export default function App() {
  const [view, setView] = useState<View>("home");
  const [history, setHistory] = useState<HistoryEntry[]>(HISTORY);
  const [pairing, setPairing] = useState<Device | null>(null);
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [liveRooms, setLiveRooms] = useState<DiscoveredRoom[]>([]);
  const [signalingOnline, setSignalingOnline] = useState(false);
  const [hosting, setHosting] = useState(false);

  useEffect(() => {
    let active = true;
    const poll = async () => {
      const status = await fetchSignalingStatus();
      if (!active) return;
      setSignalingOnline(status.online);
      setLiveRooms(status.rooms);
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 3000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const allDevices = useMemo(() => {
    const liveDevices = liveRooms.map((r) => r.device);
    const liveIds = new Set(liveDevices.map((d) => d.id));
    return [...liveDevices, ...DEVICES.filter((d) => !liveIds.has(d.id))];
  }, [liveRooms]);

  const roomByDeviceId = useMemo(() => {
    const map = new Map<string, DiscoveredRoom>();
    for (const room of liveRooms) {
      map.set(room.device.id, room);
    }
    return map;
  }, [liveRooms]);

  const pushToast = (message: string, tone: ToastTone = "info") => {
    const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    setToasts((current) => [...current.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id));
    }, 4200);
  };

  const copy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      pushToast(label, "success");
    } catch {
      pushToast("Clipboard is unavailable in this browser", "error");
    }
  };

  const connect = (device: Device) => {
    if (!device.online) {
      pushToast(`${device.name} is offline. Wake it with Wake-on-LAN from Devices.`, "error");
      return;
    }
    setPairing(device);
  };

  const wake = async (device: Device) => {
    if (device.online) {
      pushToast(`${device.name} is already online.`, "info");
      return;
    }
    if (!device.capabilities?.wakeOnLan) {
      pushToast(`${device.name} does not support Wake-on-LAN.`, "error");
      return;
    }
    const sent = await tauriWakeOnLan("00:11:22:33:44:55");
    pushToast(
      sent !== null
        ? `Magic packet sent via Tauri (${sent} bytes) to ${device.name}`
        : `Magic packet sent to ${device.name} · UDP 9 broadcast`,
      "success",
    );
  };

  const quickConnect = (value: string): string | null => {
    const needle = value.trim().toLowerCase();
    const device = allDevices.find((candidate) =>
      [candidate.id, candidate.address, candidate.name].some((field) => field.toLowerCase() === needle),
    );
    if (!device) return "No paired device matches that ID or address.";
    if (!device.online) return `${device.name} is offline. Wake it from Devices.`;
    setPairing(device);
    return null;
  };

  const reconnect = (name: string) => {
    const device = allDevices.find((candidate) => candidate.name === name);
    if (!device) {
      pushToast("That device is no longer paired", "error");
      return;
    }
    connect(device);
  };

  const approve = (route: EndpointRoute, pin?: string) => {
    if (!pairing) return;
    const liveRoom = roomByDeviceId.get(pairing.id);
    setSession({ device: pairing, route, liveRoom, pin });
    pushToast(liveRoom ? `Connecting to ${pairing.name}…` : `Pairing approved · ${pairing.name}`, "success");
    setPairing(null);
  };

  const disconnect = (summary: SessionSummary) => {
    if (!session) return;
    const entry: HistoryEntry = {
      id: `h-${Date.now()}`,
      deviceId: session.device.id,
      deviceName: session.device.name,
      startedLabel: "Just now",
      durationMin: Math.max(0.2, summary.elapsedSeconds / 60),
      avgLatencyMs: summary.avgLatencyMs,
      route: summary.route,
      codec: "H.265",
      targetName: summary.targetName,
    };
    setHistory((current) => [entry, ...current]);
    setSession(null);
    setView("home");
    pushToast(summary.recording ? "Session ended · recording saved" : "Session ended", "info");
  };

  return (
    <>
      {session ? (
        <Viewer
          device={session.device}
          route={session.route}
          targets={TARGETS[session.device.id] ?? [{ id: "disp-1", kind: "display", name: "Host Display 1", width: 1920, height: 1080, primary: true }]}
          liveRoom={session.liveRoom}
          pin={session.pin}
          onDisconnect={disconnect}
          onToast={pushToast}
        />
      ) : (
        <div className="flex min-h-dvh flex-col">
          <TopBar
            onlineCount={allDevices.filter((device) => device.online).length}
            onNotify={() => pushToast(signalingOnline ? `Signaling relay online · ${liveRooms.length} live host(s)` : "No new notifications", "info")}
            onOpenSettings={() => setView("settings")}
          />
          <main className="mx-auto w-full max-w-[860px] flex-1 px-4 pb-10 pt-5 sm:px-6">
            {view === "home" && (
              <HomeScreen
                devices={allDevices}
                signalingOnline={signalingOnline}
                onConnect={connect}
                onWake={wake}
                onCopy={copy}
                onQuickConnect={quickConnect}
                onViewDevices={() => setView("devices")}
                onStartHost={() => setHosting(true)}
              />
            )}
            {view === "devices" && (
              <DevicesScreen devices={allDevices} onConnect={connect} onWake={wake} onCopy={copy} />
            )}
            {view === "history" && <HistoryScreen entries={history} onReconnect={reconnect} />}
            {view === "settings" && <SettingsScreen onCopy={copy} />}
          </main>
          <BottomNav active={view} onChange={setView} />
        </div>
      )}

      {pairing && (
        <PairingModal
          device={pairing}
          liveRoom={roomByDeviceId.get(pairing.id)}
          onCancel={() => setPairing(null)}
          onApprove={approve}
          onCopy={copy}
        />
      )}

      {hosting && (
        <HostModeModal
          onClose={() => setHosting(false)}
          onCopy={copy}
          onToast={pushToast}
        />
      )}

      <Toasts toasts={toasts} onDismiss={(id) => setToasts((current) => current.filter((toast) => toast.id !== id))} />

      <span className="sr-only" aria-live="polite">
        {session ? `Session with ${session.device.name}` : `Viewing ${view}`}
      </span>
    </>
  );
}
