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
    <div className="ui-toast-region" aria-live="polite" aria-atomic="true">
      {toast ? (
        <div
          className={`ui-toast ui-toast--${toast.tone ?? 'info'}`}
          role="status"
        >
          <div className="ui-toast__body">
            <Icon
              name={
                toast.tone === 'success'
                  ? 'check'
                  : toast.tone === 'danger' || toast.tone === 'warning'
                    ? 'alert'
                    : 'info'
              }
              size={18}
            />
            <span>{toast.message}</span>
          </div>
          <div className="ui-toast__actions">
            {toast.onUndo ? (
              <button
                type="button"
                className="ui-toast__undo"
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
              className="ui-toast__dismiss"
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
