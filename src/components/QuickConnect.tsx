import { useState } from "react";
import { ArrowRight, Zap } from "lucide-react";

export function QuickConnect({ onSubmit }: { onSubmit: (value: string) => string | null }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  return (
    <section className="card p-4 sm:p-[18px]" aria-labelledby="quick-connect-title">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="quick-connect-title" className="text-[14px] font-semibold text-ink">
            Quick Connect
          </h2>
          <p className="mt-0.5 text-[12px] text-muted">Enter a device ID, LAN IP or Tailscale IP.</p>
        </div>
        <Zap className="mt-0.5 h-4 w-4 text-muted/70" strokeWidth={1.8} aria-hidden />
      </div>

      <form
        className="mt-3 flex items-stretch gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const trimmed = value.trim();
          if (!trimmed) {
            setError("Enter a device ID or IP address.");
            return;
          }
          const message = onSubmit(trimmed);
          setError(message);
          if (!message) setValue("");
        }}
      >
        <label htmlFor="quick-connect" className="sr-only">
          Device ID or IP address
        </label>
        <input
          id="quick-connect"
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            if (error) setError(null);
          }}
          placeholder="nxs-7F3A-21C9 or 192.168.1.42"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "quick-connect-error" : undefined}
          className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-base/60 px-3.5 text-[13px] text-ink placeholder:text-muted/60 focus:border-accent/60 focus:outline-none focus:ring-2 focus:ring-accent/20"
        />
        <button
          type="submit"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent text-white transition hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
          aria-label="Connect to device"
        >
          <ArrowRight className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden />
        </button>
      </form>

      {error ? (
        <p id="quick-connect-error" role="alert" className="mt-2 text-[11.5px] text-danger">
          {error}
        </p>
      ) : (
        <p className="mt-2 text-[11px] text-muted/70">Try the Gaming PC ID or its LAN address.</p>
      )}
    </section>
  );
}
