import { useEffect, useState } from "react";
import { Check, Copy, KeyRound, Lock, ShieldCheck, X } from "lucide-react";
import type { Device, EndpointRoute } from "@nexus/protocol";
import { isPrivateLanIp, isTailscaleIp } from "@nexus/protocol";
import { fetchLocalHostDevPin, type DiscoveredRoom } from "../lib/liveSession";
import { DeviceGlyph } from "./DeviceGlyph";

const ROUTE_LABEL: Record<EndpointRoute, string> = {
  lan: "LAN",
  tailscale: "Tailscale",
  manual: "Manual IP",
  relay: "Relay",
};

function routesFor(device: Device): EndpointRoute[] {
  const routes: EndpointRoute[] = [];
  if (isPrivateLanIp(device.address)) routes.push("lan");
  if (isTailscaleIp(device.address)) routes.push("tailscale");
  routes.push("relay");
  return routes;
}

const DEMO_PIN = "482913";

export function PairingModal({
  device,
  liveRoom,
  onCancel,
  onApprove,
  onCopy,
}: {
  device: Device;
  liveRoom?: DiscoveredRoom;
  onCancel: () => void;
  onApprove: (route: EndpointRoute, pin?: string) => void;
  onCopy: (value: string, label: string) => void;
}) {
  const routes = routesFor(device);
  const [route, setRoute] = useState<EndpointRoute>(routes[0] ?? "lan");
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  const handleAutofillLocalPin = async () => {
    const pin = await fetchLocalHostDevPin();
    if (pin) {
      setPinInput(pin);
      setPinError(null);
    } else {
      setPinError("Local host status endpoint unreachable.");
    }
  };

  const submit = () => {
    if (liveRoom) {
      const clean = pinInput.replace(/\D/g, "");
      if (clean.length !== 6) {
        setPinError("Enter the 6-digit pairing PIN shown on the host.");
        return;
      }
      onApprove(route, clean);
      return;
    }
    onApprove(route);
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/65 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pairing-title"
        className="w-full max-w-md animate-rise rounded-2xl border border-line bg-panel p-5 shadow-2xl"
      >
        <div className="flex items-start gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl border border-accent/25 bg-accent/10 text-accent-soft">
            <DeviceGlyph device={device} />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="pairing-title" className="text-[15px] font-semibold text-ink">
              Pair with {device.name}
            </h2>
            <p className="mt-0.5 text-[12px] text-muted">
              {liveRoom ? "Enter the 6-digit PIN displayed by the live host." : "Approve the request on the host to continue."}
            </p>
          </div>
          <button type="button" className="icon-btn h-8 w-8" onClick={onCancel} aria-label="Cancel pairing">
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>

        {liveRoom ? (
          <div className="mt-4 rounded-xl border border-line bg-base/50 p-3.5">
            <div className="flex items-center justify-between">
              <label htmlFor="live-pin-input" className="text-[10.5px] font-medium uppercase tracking-[0.14em] text-muted">
                Host Pairing PIN
              </label>
              {liveRoom.hostEndpoint && (
                <button
                  type="button"
                  onClick={() => void handleAutofillLocalPin()}
                  className="inline-flex items-center gap-1 text-[10.5px] text-accent-soft hover:text-ink"
                >
                  <KeyRound className="h-3 w-3" />
                  Fill local host PIN
                </button>
              )}
            </div>
            <input
              id="live-pin-input"
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={pinInput}
              onChange={(event) => {
                setPinInput(event.target.value.replace(/\D/g, "").slice(0, 6));
                setPinError(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") submit();
              }}
              placeholder="000000"
              autoFocus
              className="mt-2 h-12 w-full rounded-lg border border-line bg-[#0D1526] text-center font-mono text-[22px] font-semibold tracking-[0.45em] text-ink placeholder:text-muted/30 focus:border-accent/60 focus:outline-none"
            />
            {pinError && <p className="mt-2 text-[11px] text-danger">{pinError}</p>}
            <p className="mt-2 text-[10.5px] leading-4 text-muted/80">
              Verified via HMAC-SHA256 pairing policy (5 attempts max before 30s lockout).
            </p>
          </div>
        ) : (
          <div className="mt-4 rounded-xl border border-line bg-base/50 p-3.5">
            <p className="text-[10.5px] font-medium uppercase tracking-[0.14em] text-muted">Pairing code</p>
            <div className="mt-2 flex gap-1.5" aria-label={`Pairing code ${DEMO_PIN}`}>
              {DEMO_PIN.split("").map((digit, index) => (
                <span
                  key={`${digit}-${index}`}
                  className="grid h-11 flex-1 place-items-center rounded-lg border border-line bg-[#0D1526] font-mono text-[19px] font-semibold text-ink"
                >
                  {digit}
                </span>
              ))}
            </div>
            <p className="mt-2 text-[10.5px] leading-4 text-muted/80">
              Preview code. The host displays the live PIN derived from the pairing secret.
            </p>
          </div>
        )}

        <div className="mt-4">
          <p className="text-[10.5px] font-medium uppercase tracking-[0.14em] text-muted">Transport route</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {routes.map((candidate) => (
              <button
                key={candidate}
                type="button"
                aria-pressed={route === candidate}
                onClick={() => setRoute(candidate)}
                className={`rounded-lg border px-2.5 py-1.5 text-[11.5px] transition ${
                  route === candidate
                    ? "border-accent/50 bg-accent/15 text-ink"
                    : "border-line bg-white/[0.02] text-muted hover:text-ink"
                }`}
              >
                {ROUTE_LABEL[candidate]}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onCopy(device.fingerprint, "Fingerprint copied")}
          className="mt-4 flex w-full items-center gap-2 rounded-xl border border-line bg-white/[0.02] px-3 py-2.5 text-left transition hover:bg-white/[0.05]"
        >
          <ShieldCheck className="h-4 w-4 shrink-0 text-ok" strokeWidth={1.8} aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-[10px] uppercase tracking-[0.12em] text-muted">Certificate pin</span>
            <span className="block truncate font-mono text-[10.5px] text-ink/80">{device.fingerprint}</span>
          </span>
          <Copy className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden />
        </button>

        <div className="mt-3 flex items-start gap-2 text-[11px] leading-4 text-muted">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ok" aria-hidden />
          TLS 1.3 signaling · DTLS-SRTP media · peer certificate pinned after first approval.
        </div>

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="h-10 flex-1 rounded-xl border border-line bg-white/[0.02] text-[12.5px] font-medium text-muted transition hover:text-ink"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={submit}
            className="flex h-10 flex-[1.6] items-center justify-center gap-2 rounded-xl bg-accent text-[12.5px] font-semibold text-white transition hover:bg-accent-soft"
          >
            <Check className="h-4 w-4" strokeWidth={2.4} aria-hidden />
            {liveRoom ? "Verify & connect" : "Approve & connect"}
          </button>
        </div>
      </div>
    </div>
  );
}
