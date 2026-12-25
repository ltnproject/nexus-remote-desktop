/**
 * Capability-checked bridge to the Tauri 2 Rust backend (`src-tauri/src/commands.rs`).
 * Falls back cleanly to null/false when running in a standard web browser.
 */

import type { Device, DisplayTarget, InputEvent } from "@nexus/protocol";

interface TauriInternals {
  invoke: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
}

declare global {
  interface Window {
    __TAURI_INTERNALS__?: TauriInternals;
  }
}

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && typeof window.__TAURI_INTERNALS__?.invoke === "function";
}

export async function tauriInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T | null> {
  if (!isTauriRuntime()) return null;
  return window.__TAURI_INTERNALS__!.invoke<T>(cmd, args);
}

export async function tauriListDevices(): Promise<Device[] | null> {
  return tauriInvoke<Device[]>("list_devices");
}

export async function tauriListTargets(): Promise<DisplayTarget[] | null> {
  return tauriInvoke<DisplayTarget[]>("list_targets");
}

export async function tauriStartSession(deviceId: string, targetId?: string): Promise<unknown> {
  return tauriInvoke("start_session", { deviceId, targetId: targetId ?? null });
}

export async function tauriStopSession(): Promise<void> {
  await tauriInvoke("stop_session");
}

export async function tauriSendInput(event: InputEvent): Promise<void> {
  await tauriInvoke("send_input", { event });
}

export async function tauriWakeOnLan(mac: string, broadcast?: string): Promise<number | null> {
  return tauriInvoke<number>("wake_on_lan", { mac, broadcast: broadcast ?? null });
}

export async function tauriPairingCode(secretHex: string, counter: number): Promise<string | null> {
  return tauriInvoke<string>("pairing_code", { secretHex, counter });
}
