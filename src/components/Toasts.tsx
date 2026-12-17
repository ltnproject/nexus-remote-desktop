import { AlertCircle, CheckCircle2, Info } from "lucide-react";

export type ToastTone = "info" | "success" | "error";
export interface ToastItem {
  id: string;
  message: string;
  tone: ToastTone;
}

const ICONS = { info: Info, success: CheckCircle2, error: AlertCircle };
const COLORS = {
  info: "text-accent-soft",
  success: "text-ok",
  error: "text-danger",
};

export function Toasts({ toasts, onDismiss }: { toasts: ToastItem[]; onDismiss: (id: string) => void }) {
  return (
    <div className="pointer-events-none fixed inset-x-4 top-[84px] z-[60] flex flex-col items-end gap-2 sm:inset-x-auto sm:right-6 sm:w-[22rem]">
      {toasts.map((toast) => {
        const Icon = ICONS[toast.tone];
        return (
          <div
            key={toast.id}
            role="status"
            className="pointer-events-auto flex w-full max-w-sm animate-rise items-start gap-2.5 rounded-xl border border-line bg-[#141C2E]/95 px-3.5 py-3 shadow-2xl backdrop-blur"
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${COLORS[toast.tone]}`} strokeWidth={1.9} aria-hidden />
            <p className="flex-1 text-[12.5px] leading-5 text-ink/90">{toast.message}</p>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="text-[11px] text-muted transition hover:text-ink"
              aria-label="Dismiss notification"
            >
              Dismiss
            </button>
          </div>
        );
      })}
    </div>
  );
}
