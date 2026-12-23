import { useState, useEffect, useRef, useCallback } from 'react';
import { getUnreadNotificationSummary } from '../services/notificationApi';
import { triggerNotificationAlert } from '../services/notificationSoundService';

/**
 * Shared reactive hook for header badge unread summary, sound chime triggers,
 * visibility-aware polling (60s), and cross-drawer `spr_notification_refresh` sync.
 *
 * Ensures audio/alert fires ONLY when unread count genuinely increases and the
 * notification ID has not been seen before — preventing spurious sound playback
 * when marking a notification as read causes an older unread item to become `latest_id`.
 */
export function useUnreadNotifications() {
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const prevUnreadCountRef = useRef<number>(0);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const isInitialLoadRef = useRef<boolean>(true);

  const checkUnreadNotifications = useCallback(async (triggerAlerts: boolean = true) => {
    if (typeof document !== 'undefined' && document.hidden) {
      return;
    }

    try {
      const summary = await getUnreadNotificationSummary();
      const nextCount = Number(summary.unread_count || 0);
      const latestIdKey = summary.latest_id != null ? String(summary.latest_id) : null;

      setUnreadCount(nextCount);

      const isNewUnreadArrival =
        !isInitialLoadRef.current &&
        triggerAlerts &&
        latestIdKey !== null &&
        nextCount > prevUnreadCountRef.current &&
        !seenIdsRef.current.has(latestIdKey);

      if (isNewUnreadArrival) {
        seenIdsRef.current.add(latestIdKey);
        triggerNotificationAlert(
          summary.latest_title || 'New Notification',
          summary.latest_message || '',
          summary.latest_action_url || '',
          latestIdKey
        );
      } else if (latestIdKey) {
        seenIdsRef.current.add(latestIdKey);
      }

      prevUnreadCountRef.current = nextCount;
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
