import { useEffect } from 'react';

export const GLOBAL_REFRESH_EVENT = 'spr_global_refresh';

const DOMAIN_REFRESH_EVENTS = [
  'spr_notification_refresh',
  'spr_section_config_updated',
  'spr_dashboard_layout_updated',
  'spr_reports_updated',
  'spr_exam_subjects_updated',
  'spr_exams_updated',
  'spr_curriculum_updated',
  'spr_lessons_updated',
  'spr_students_updated',
  'spr_staff_updated',
  'spr_attendance_updated',
  'spr_finance_updated',
];

/**
 * Triggers a scoped, non-destructive refresh across whichever view/module
 * is currently mounted and listening — without calling window.location.reload().
 * Also broadcasts domain sync events so modules using event-driven stores
 * immediately re-read/refetch fresh data.
 */
export function triggerGlobalRefresh(): boolean {
  if (typeof window === 'undefined') return false;
  const ev = new CustomEvent(GLOBAL_REFRESH_EVENT, {
    cancelable: true,
    detail: { timestamp: Date.now(), handled: false },
  });
  window.dispatchEvent(ev);
  DOMAIN_REFRESH_EVENTS.forEach((eventName) => {
    window.dispatchEvent(new CustomEvent(eventName, { detail: { source: 'global_refresh', timestamp: Date.now() } }));
  });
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
