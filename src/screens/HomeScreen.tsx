import type { Device } from "@nexus/protocol";
import { DeviceCard } from "../components/DeviceCard";
import { QuickConnect } from "../components/QuickConnect";
import { greetingFor } from "../lib/telemetry";

export function HomeScreen({
  devices,
  onConnect,
  onWake,
  onCopy,
  onQuickConnect,
  onViewDevices,
}: {
  devices: Device[];
  onConnect: (device: Device) => void;
  onWake: (device: Device) => void;
  onCopy: (value: string, label: string) => void;
  onQuickConnect: (value: string) => string | null;
  onViewDevices: () => void;
}) {
  const online = devices.filter((device) => device.online).length;
  const featured = devices.slice(0, 3);

  return (
    <div className="space-y-6">
      <section>
        <h1 className="text-[27px] font-semibold leading-tight tracking-[-0.01em] text-ink sm:text-[30px]">
          {greetingFor(new Date().getHours())}
        </h1>
        <p className="mt-1.5 text-[13px] text-muted">Your devices are ready when you are.</p>
      </section>

      <QuickConnect onSubmit={onQuickConnect} />

      <section aria-labelledby="my-devices">
        <div className="mb-2.5 flex items-baseline justify-between gap-3 px-0.5">
          <h2 id="my-devices" className="text-[14.5px] font-semibold text-ink">
            My Devices
          </h2>
          <div className="flex items-center gap-3">
            <span className="text-[11.5px] text-muted">{online} online</span>
            <button type="button" onClick={onViewDevices} className="text-[11.5px] font-medium text-accent-soft hover:text-ink">
              View all
            </button>
          </div>
        </div>
        <div className="space-y-2.5">
          {featured.map((device, index) => (
            <DeviceCard
              key={device.id}
              device={device}
              primary={index === 0 && device.online}
              onConnect={onConnect}
              onWake={onWake}
              onCopy={onCopy}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
