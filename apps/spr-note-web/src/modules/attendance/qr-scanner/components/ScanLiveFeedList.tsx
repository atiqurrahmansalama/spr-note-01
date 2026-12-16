import React from 'react';
import EmptyState from '@/components/ui/EmptyState';
import CustomButton from '@/components/ui/CustomButton';
import {
  QrCodeIcon,
  CheckCircleIcon,
  ClockIcon,
  CloudIcon,
  AlertTriangleIcon,
  TrashIcon,
} from '@/components/ui/Icons';
import { useTranslation } from '@/i18n';
import type { QrFeedEntry } from '../types';

export interface ScanLiveFeedListProps {
  entries: QrFeedEntry[];
  onClear?: () => void;
  t: (key: string, fallback: string, params?: Record<string, any>) => string;
  compact?: boolean;
  markedCount?: number | null;
  totalCount?: number | null;
}

export const ScanLiveFeedList: React.FC<ScanLiveFeedListProps> = ({
  entries,
  onClear,
  t,
  compact = false,
  markedCount = null,
  totalCount = null,
}) => {
  const { language, formatDate, formatNumber } = useTranslation('qrAttendance');

  const resolveDisplayName = (entry: QrFeedEntry) => {
    const i18n = entry.person?.name_i18n;
    if (i18n && typeof i18n === 'object') {
      const candidate = i18n[language] || i18n.en;
      if (candidate && String(candidate).trim()) return String(candidate).trim();
    }
    return entry.person?.name || entry.raw_preview || entry.client_scan_id.slice(0, 8);
  };

  const getStatusPresentation = (entry: QrFeedEntry) => {
    if (entry.status === 'OFFLINE_QUEUED') {
      return {
        label: t('statusOffline', 'Queued Offline'),
        toneClass: 'theme-bg-warning-soft theme-warning',
        Icon: CloudIcon,
      };
    }
    if (entry.status === 'COOLDOWN_SKIPPED') {
      return {
        label: t('statusCooldown', 'Cooldown'),
        toneClass: 'theme-bg-accent-soft theme-accent',
        Icon: ClockIcon,
      };
    }
    if (!entry.success) {
      return {
        label: t('statusError', 'Rejected'),
        toneClass: 'theme-bg-danger-soft theme-danger',
        Icon: AlertTriangleIcon,
      };
    }
    return {
      label: entry.attendance_status || entry.direction || t('statusMarked', 'Marked'),
      toneClass: 'theme-bg-success-soft theme-success',
      Icon: CheckCircleIcon,
    };
  };

  return (
    <div className="@container rounded-3xl theme-bg-surface border-0 shadow-xs p-4 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <h3 className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
            {t('liveFeedTitle', 'Recent Scans & Verifications')}
          </h3>
          {totalCount != null && totalCount > 0 ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--accent-main)]/12 theme-accent border-0 tabular-nums">
              {t('attendanceRatioBadge', '{{marked}} / {{total}} Attended', {
                marked: formatNumber(Math.max(0, Math.min(markedCount ?? 0, totalCount))),
                total: formatNumber(totalCount),
              })}
            </span>
          ) : markedCount != null && markedCount > 0 ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold theme-bg-success-soft theme-success border-0 tabular-nums">
              {t('attendanceMarkedOnlyBadge', '{{marked}} Attended', {
                marked: formatNumber(markedCount),
              })}
            </span>
          ) : null}
        </div>
        {entries.length > 0 && onClear && (
          <CustomButton
            variant="ghost"
            size="xs"
            icon={TrashIcon}
            onClick={onClear}
          >
            {t('clearFeed', 'Clear Feed')}
          </CustomButton>
        )}
      </div>

      {entries.length === 0 ? (
        <EmptyState
          variant="minimal"
          size="sm"
          icon={QrCodeIcon}
          iconVariant="accent"
          title={t('emptyFeedTitle', 'Ready for First Scan')}
          description={t(
            'emptyFeedDesc',
            'Point a camera or scan an ID card with your USB/Bluetooth QR reader to record attendance immediately.'
          )}
        />
      ) : (
        <div className={`space-y-2 ${compact ? 'max-h-72' : 'max-h-[460px]'} overflow-y-auto scrollbar-none`}>
          {entries.map((entry) => {
            const { label, toneClass, Icon } = getStatusPresentation(entry);
            const displayName = resolveDisplayName(entry);
            const initial = displayName.charAt(0).toUpperCase() || '#';
            const timeFormatted = (() => {
              try {
                return formatDate(entry.punch_time, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
              } catch {
                return '';
              }
            })();

            return (
              <div
                key={entry.local_key}
                className="flex items-center justify-between gap-3 p-3 rounded-2xl theme-bg-app border-0 transition-all duration-150"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {entry.person?.photo_url ? (
                    <img
                      src={entry.person.photo_url}
                      alt={displayName}
                      className="w-9 h-9 rounded-xl object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-xl theme-bg-accent-soft theme-accent flex items-center justify-center text-xs font-bold shrink-0">
                      {initial}
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-semibold theme-text-primary truncate">
                      {displayName}
                    </div>
                    <div className="text-[11px] theme-text-secondary truncate flex flex-wrap items-center gap-1.5">
                      {entry.person?.identifier && (
                        <span className="font-mono">{entry.person.identifier}</span>
                      )}
                      {entry.person?.subtitle && <span>• {entry.person.subtitle}</span>}
                      <span>• {entry.message}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1 shrink-0">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${toneClass}`}
                  >
                    <Icon className="w-3 h-3" />
                    <span>{label}</span>
                  </span>
                  {timeFormatted && (
                    <span className="text-[10px] font-mono theme-text-muted">
                      {timeFormatted}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
