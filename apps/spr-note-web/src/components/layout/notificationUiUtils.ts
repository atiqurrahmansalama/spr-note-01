import {
  CheckCircle2Icon,
  AlertCircleIcon,
  AlertTriangleIcon,
  InfoIcon,
} from '@/components/ui/Icons';
import type { NotificationType } from '@/types/notifications';

export interface NotificationBadgeMeta {
  label: string;
  icon: typeof InfoIcon;
  className: string;
}

export function formatRelativeNotificationTime(
  isoString: string | undefined,
  t: (key: string, defaultText?: string, params?: any) => string,
  formatNumber: (n: number) => string,
  formatDate: (d: string | Date, opts?: Intl.DateTimeFormatOptions) => string
): string {
  if (!isoString) return '';
  const now = new Date();
  const date = new Date(isoString);
  const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (diffSec < 60) return t('justNow', 'Just now');
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return t('minutesAgo', `${diffMin}m ago`, { count: formatNumber(diffMin) });
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return t('hoursAgo', `${diffHour}h ago`, { count: formatNumber(diffHour) });
  const diffDays = Math.floor(diffHour / 24);
  if (diffDays === 1) return t('yesterday', 'Yesterday');
  if (diffDays < 7) return t('daysAgo', `${diffDays}d ago`, { count: formatNumber(diffDays) });
  return formatDate(date, { dateStyle: 'medium' });
}

export function getNotificationBadgeMeta(
  type: NotificationType | undefined,
  t: (key: string, defaultText?: string) => string
): NotificationBadgeMeta {
  switch (type) {
    case 'SUCCESS':
      return {
        label: t('success', 'Success'),
        icon: CheckCircle2Icon,
        className: 'bg-[var(--accent-main)]/15 theme-accent border-0',
      };
    case 'ALERT':
      return {
        label: t('alert', 'Urgent Alert'),
        icon: AlertCircleIcon,
        className: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-0',
      };
    case 'WARNING':
      return {
        label: t('warning', 'Warning'),
        icon: AlertTriangleIcon,
        className: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-0',
      };
    case 'INFO':
    default:
      return {
        label: t('info', 'Information'),
        icon: InfoIcon,
        className: 'theme-bg-surface theme-text-secondary border-0',
      };
  }
}

export function resolveNotificationCacheKey(): string {
  try {
    const rawUser = localStorage.getItem('user');
    const tenantId = localStorage.getItem('spr_active_tenant_id') || 'default';
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      const uid = parsed?.id || parsed?.username || 'current';
      return `spr_notifications_cache_${tenantId}_${uid}`;
    }
    return `spr_notifications_cache_${tenantId}`;
  } catch {
    return 'spr_notifications_cache_default';
  }
}
