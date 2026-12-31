import { useEffect } from 'react';
import { Icon } from './Icon';

export type ToastTone = 'info' | 'success' | 'warning' | 'danger';

export interface ToastMessage {
  id: string;
  message: string;
  tone?: ToastTone;
  undoLabel?: string;
  onUndo?: () => void;
  durationMs?: number;
}

export interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

const TONE_CLASSES: Record<ToastTone, string> = {
  info: 'border-[#454D60] bg-[#2B303D] text-slate-100',
  success: 'border-emerald-500/40 bg-[#1B2E28] text-emerald-100',
  warning: 'border-amber-500/40 bg-[#32291C] text-amber-100',
  danger: 'border-red-500/40 bg-[#331E22] text-red-100',
};

export function Toast({ toast, onDismiss }: ToastProps) {
  useEffect(() => {
    if (!toast) return;
    const duration = toast.durationMs ?? 6500;
    const timer = setTimeout(() => {
      onDismiss();
    }, duration);
    return () => clearTimeout(timer);
  }, [toast, onDismiss]);

  return (
    <div
      className="pointer-events-none fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 justify-center px-4"
      aria-live="polite"
      aria-atomic="true"
    >
      {toast ? (
        <div
          className={[
            'pointer-events-auto flex max-w-md items-center gap-3 rounded-xl border px-4 py-2.5 text-sm font-medium shadow-2xl',
            TONE_CLASSES[toast.tone ?? 'info'],
          ].join(' ')}
          role="status"
        >
          <div className="flex items-center gap-2">
            <Icon
              name={
                toast.tone === 'success'
                  ? 'check'
                  : toast.tone === 'danger' || toast.tone === 'warning'
                    ? 'alert'
                    : 'info'
              }
              size={16}
            />
            <span>{toast.message}</span>
          </div>
          <div className="flex items-center gap-1.5 pl-1">
            {toast.onUndo ? (
              <button
                type="button"
                className="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-white/25"
                onClick={() => {
                  toast.onUndo?.();
                  onDismiss();
                }}
              >
                {toast.undoLabel ?? 'Undo'}
              </button>
            ) : null}
            <button
              type="button"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-white/75 transition hover:bg-white/15 hover:text-white"
              onClick={onDismiss}
              aria-label="Dismiss notification"
            >
              ×
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
