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
  info: 'border-stone-700 bg-stone-900 text-stone-50',
  success: 'border-emerald-700 bg-emerald-900 text-emerald-50',
  warning: 'border-amber-700 bg-amber-900 text-amber-50',
  danger: 'border-red-700 bg-red-900 text-red-50',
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
      className="pointer-events-none fixed bottom-12 left-1/2 z-50 flex -translate-x-1/2 justify-center px-4"
      aria-live="polite"
      aria-atomic="true"
    >
      {toast ? (
        <div
          className={[
            'pointer-events-auto flex max-w-md items-center gap-3 rounded-lg border px-3.5 py-2 text-xs font-medium shadow-lg',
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
              size={15}
            />
            <span>{toast.message}</span>
          </div>
          <div className="flex items-center gap-1.5 pl-1">
            {toast.onUndo ? (
              <button
                type="button"
                className="rounded-md bg-white/15 px-2 py-1 text-xs font-semibold text-white transition hover:bg-white/25"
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
              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-white/75 transition hover:bg-white/15 hover:text-white"
              onClick={onDismiss}
              aria-label="Dismiss notification"
            >
              Ã—
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
