import React, { createContext, useContext, useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { CheckIcon, CloseIcon, InfoIcon, AlertCircleIcon } from '../components/ui/Icons';
import IconButton from '../components/ui/IconButton';

export type ToastType = 'info' | 'success' | 'warning' | 'error' | string;

export interface ToastItem {
  id: number;
  message: string;
  type: ToastType;
}

export interface ToastContextValue {
  showToast: (message: any, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

// Helper to format nested error objects into clean strings
const formatErrorMessage = (err: any): string => {
  if (!err) return 'Action completed successfully';
  if (typeof err === 'string') return err.trim() || 'An issue occurred';
  if (Array.isArray(err)) {
    const list = err.map(formatErrorMessage).filter(Boolean);
    return list.join(', ') || 'An issue occurred';
  }
  if (typeof err === 'object') {
    if (err.detail) return formatErrorMessage(err.detail);
    if (err.message) return formatErrorMessage(err.message);
    const formatted = Object.entries(err)
      .map(([key, val]) => {
        const valStr = formatErrorMessage(val);
        return valStr ? `${key}: ${valStr}` : '';
      })
      .filter(Boolean)
      .join(' | ');
    return formatted || 'An unexpected error occurred';
  }
  return String(err) || 'An issue occurred';
};

export interface ToastProviderProps {
  children: React.ReactNode;
}

export function ToastProvider({ children }: ToastProviderProps): React.JSX.Element {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [mounted, setMounted] = useState<boolean>(false);
  const [pinnedIds, setPinnedIds] = useState<number[]>([]);
  const containerRef = useRef<HTMLElement>(null);
  const timersRef = useRef<Map<number, number>>(new Map());
  const lastToastRef = useRef<{ message: string; type: ToastType; timestamp: number }>({
    message: '',
    type: '',
    timestamp: 0,
  });

  useEffect(() => {
    setMounted(true);
    return () => {
      timersRef.current.forEach((timerId) => window.clearTimeout(timerId));
      timersRef.current.clear();
    };
  }, []);

  const clearTimer = useCallback((id: number) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
  }, []);

  const removeToast = useCallback(
    (id: number) => {
      clearTimer(id);
      setPinnedIds((prev) => prev.filter((pid) => pid !== id));
      setToasts((prev) => prev.filter((toast) => toast.id !== id));
    },
    [clearTimer]
  );

  // Pin toast persistently once hovered so it never auto-dismisses until closed or clicked outside
  const pinToastOnHover = useCallback(
    (id: number) => {
      clearTimer(id);
      setPinnedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    },
    [clearTimer]
  );

  // Clicking anywhere outside the toast stack dismisses pinned (hovered) toasts
  useEffect(() => {
    if (pinnedIds.length === 0) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        const idsToDismiss = [...pinnedIds];
        idsToDismiss.forEach((id) => clearTimer(id));
        setPinnedIds([]);
        setToasts((prev) => prev.filter((t) => !idsToDismiss.includes(t.id)));
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [pinnedIds, clearTimer]);

  const showToast = useCallback(
    (message: any, type: ToastType = 'info') => {
      const formattedMsg = formatErrorMessage(message);
      const now = Date.now();

      // Prevent identical toasts firing in rapid succession (< 400ms)
      if (
        lastToastRef.current.message === formattedMsg &&
        lastToastRef.current.type === type &&
        now - lastToastRef.current.timestamp < 400
      ) {
        return;
      }
      lastToastRef.current = { message: formattedMsg, type, timestamp: now };

      const id = now + Math.random();
      setToasts((prev) => {
        const next = [...prev, { id, message: formattedMsg, type }];
        return next.slice(-4); // Keep recent toasts
      });

      const timer = window.setTimeout(() => {
        timersRef.current.delete(id);
        setToasts((prev) => prev.filter((toast) => toast.id !== id));
      }, 3800);
      timersRef.current.set(id, timer);
    },
    []
  );

  const [srAnnouncement, setSrAnnouncement] = useState<string>('');

  const handleCopyToast = useCallback(async (e: React.MouseEvent<HTMLDivElement>, toast: ToastItem) => {
    if ((e.target as HTMLElement)?.closest?.('[data-toast-close="true"]')) {
      return;
    }

    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(toast.message);
      } else {
        const textArea = document.createElement('textarea');
        textArea.value = toast.message;
        textArea.style.position = 'fixed';
        textArea.style.opacity = '0';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
      }
      // Immediately dismiss toast upon successful copy
      removeToast(toast.id);
      setSrAnnouncement('Copied to clipboard');
      window.setTimeout(() => setSrAnnouncement(''), 1000);
    } catch (err) {
      console.warn('[Toast] Failed to copy toast message to clipboard:', err);
    }
  }, [removeToast]);

  useEffect(() => {
    const handleGlobalToast = (e: Event) => {
      const customEvent = e as CustomEvent<{ message?: any; type?: ToastType }>;
      if (customEvent?.detail?.message) {
        showToast(customEvent.detail.message, customEvent.detail.type || 'info');
      }
    };
    window.addEventListener('spr_toast', handleGlobalToast);
    return () => window.removeEventListener('spr_toast', handleGlobalToast);
  }, [showToast]);

  // Toast Container element always rendered on top via Portal
  const toastContainer = (
    <aside
      ref={containerRef}
      aria-live="polite"
      aria-label="Notifications"
      className="fixed bottom-6 left-1/2 -translate-x-1/2 sm:left-auto sm:right-6 sm:translate-x-0 z-[99999999] flex flex-col items-center sm:items-end gap-2.5 max-w-sm sm:max-w-md w-[calc(100%-2rem)] sm:w-full pointer-events-none select-none"
    >
      <span className="sr-only" role="status" aria-live="polite">
        {srAnnouncement}
      </span>
      {toasts.map((toast) => {
        return (
          <div
            key={toast.id}
            role="alert"
            onMouseEnter={() => pinToastOnHover(toast.id)}
            onClick={(e) => handleCopyToast(e, toast)}
            title="Click to copy & dismiss"
            className="pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-2xl theme-bg-surface border-0 ring-0 theme-text-primary shadow-2xl relative overflow-hidden backdrop-blur-xl transition-all duration-200 w-full sm:w-auto animate-fade-in cursor-pointer select-none active:scale-[0.98]"
          >
            {/* Left Status Bar / Accent */}
            <div
              className={`absolute left-0 top-0 bottom-0 w-1 sm:w-1.5 ${
                toast.type === 'success'
                  ? 'bg-emerald-500'
                  : toast.type === 'error'
                  ? 'bg-rose-500'
                  : toast.type === 'warning'
                  ? 'bg-amber-500'
                  : 'bg-[var(--accent-main)]'
              }`}
            />

            {/* Icon & Message Body */}
            <div className="flex items-center gap-2.5 pl-1.5 min-w-0">
              <span className="shrink-0 flex items-center justify-center">
                {toast.type === 'success' ? (
                  <CheckIcon className="w-4 h-4 text-emerald-500" />
                ) : toast.type === 'error' ? (
                  <AlertCircleIcon className="w-4 h-4 text-rose-500" />
                ) : toast.type === 'warning' ? (
                  <AlertCircleIcon className="w-4 h-4 text-amber-500" />
                ) : (
                  <InfoIcon className="w-4 h-4 text-[var(--accent-main)]" />
                )}
              </span>

              <p className="text-xs font-semibold theme-text-primary leading-relaxed truncate-2-lines break-words">
                {toast.message}
              </p>
            </div>

            {/* Close Button */}
            <IconButton
              icon={CloseIcon}
              size="xs"
              variant="ghost"
              data-toast-close="true"
              onClick={(e: React.MouseEvent) => {
                e.stopPropagation();
                removeToast(toast.id);
              }}
              className="ml-1 shrink-0"
              title="Dismiss notification"
              ariaLabel="Dismiss notification"
            />
          </div>
        );
      })}
    </aside>
  );

  const value = useMemo<ToastContextValue>(() => ({ showToast }), [showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {mounted && typeof document !== 'undefined' && createPortal(toastContainer, document.body)}
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = (): ToastContextValue => {
  const context = useContext(ToastContext);
  if (!context) {
    return {
      showToast: (message: any, type: ToastType = 'info') => {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('spr_toast', {
              detail: { message: formatErrorMessage(message), type },
            })
          );
        }
      },
    };
  }
  return context;
};
