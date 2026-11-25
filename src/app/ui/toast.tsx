import * as React from "react";
import { useSyncExternalStore } from "react";

/* One toast at a time, bottom of the screen above the nav. Announced
   politely to screen readers. An optional action (Undo, Reload). */

interface ToastState {
  id: number;
  message: string;
  action?: { label: string; run: () => void };
  duration: number;
}

let current: ToastState | null = null;
let seq = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function toast(message: string, opts: { action?: ToastState["action"]; duration?: number } = {}) {
  clearTimeout(timer);
  current = { id: ++seq, message, action: opts.action, duration: opts.duration ?? (opts.action ? 6000 : 3000) };
  emit();
  if (current.duration !== Infinity) timer = setTimeout(dismiss, current.duration);
}

export function dismiss() {
  clearTimeout(timer);
  current = null;
  emit();
}

export function Toaster() {
  const t = useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => current,
  );
  return (
    <div className="toaster" role="status" aria-live="polite">
      {t && (
        <div className="toast" key={t.id}>
          <span>{t.message}</span>
          {t.action && (
            <button
              type="button"
              className="toast-action"
              onClick={() => {
                t.action!.run();
                dismiss();
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export const useToast = () => React.useMemo(() => ({ toast, dismiss }), []);
