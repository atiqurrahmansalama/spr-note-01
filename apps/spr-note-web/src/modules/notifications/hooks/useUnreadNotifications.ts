import { useState, useEffect, useRef, useCallback } from 'react';
import { getUnreadNotificationSummary } from '../services/notificationApi';
import { triggerNotificationAlert } from '../services/notificationSoundService';

/**
 * Shared reactive hook for header badge unread summary, sound chime triggers,
 * visibility-aware polling (60s), and cross-drawer `spr_notification_refresh` sync.
 */
export function useUnreadNotifications() {
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const lastAlertedIdRef = useRef<string | number | null>(null);
  const isInitialLoadRef = useRef<boolean>(true);

  const checkUnreadNotifications = useCallback(async (triggerAlerts: boolean = true) => {
    if (typeof document !== 'undefined' && document.hidden) {
      return;
    }

    try {
      const summary = await getUnreadNotificationSummary();
      setUnreadCount(summary.unread_count);

      if (!isInitialLoadRef.current && triggerAlerts && summary.latest_id) {
        if (lastAlertedIdRef.current !== summary.latest_id) {
          lastAlertedIdRef.current = summary.latest_id;
          triggerNotificationAlert(
            summary.latest_title || 'New Notification',
            summary.latest_message || '',
            summary.latest_action_url || '',
            String(summary.latest_id)
          );
        }
      } else if (summary.latest_id) {
        lastAlertedIdRef.current = summary.latest_id;
      }

      isInitialLoadRef.current = false;
    } catch (err) {
      console.warn('[useUnreadNotifications] Summary check error:', err);
    }
  }, []);

  useEffect(() => {
    checkUnreadNotifications(false);

    const interval = setInterval(() => checkUnreadNotifications(true), 60000);
    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        checkUnreadNotifications(true);
      }
    };
    const handleCustomRefresh = () => checkUnreadNotifications(true);

    window.addEventListener('spr_notification_refresh', handleCustomRefresh);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearInterval(interval);
      window.removeEventListener('spr_notification_refresh', handleCustomRefresh);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [checkUnreadNotifications]);

  return { unreadCount, refreshUnreadSummary: checkUnreadNotifications };
}
