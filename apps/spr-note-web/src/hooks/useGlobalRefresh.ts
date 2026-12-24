import { useEffect } from 'react';

export const GLOBAL_REFRESH_EVENT = 'spr_global_refresh';

/**
 * Triggers a scoped, non-destructive refresh across whichever view/module
 * is currently mounted and listening — without calling window.location.reload().
 */
export function triggerGlobalRefresh(): boolean {
  if (typeof window === 'undefined') return false;
  const ev = new CustomEvent(GLOBAL_REFRESH_EVENT, {
    cancelable: true,
    detail: { timestamp: Date.now(), handled: false },
  });
  window.dispatchEvent(ev);
  window.dispatchEvent(new CustomEvent('spr_notification_refresh'));
  return true;
}

/**
 * Hook allowing any active module/page to subscribe its own data refetch
 * handler to the header's Global Refresh button.
 */
export function useGlobalRefreshListener(callback?: () => void) {
  useEffect(() => {
    if (!callback || typeof window === 'undefined') return;
    const handler = (ev: Event) => {
      const customEv = ev as CustomEvent<{ handled?: boolean }>;
      if (customEv.detail) {
        customEv.detail.handled = true;
      }
      callback();
    };
    window.addEventListener(GLOBAL_REFRESH_EVENT, handler);
    return () => window.removeEventListener(GLOBAL_REFRESH_EVENT, handler);
  }, [callback]);
}
