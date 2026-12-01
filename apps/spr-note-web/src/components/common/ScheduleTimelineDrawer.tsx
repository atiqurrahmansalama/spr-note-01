import React, { useMemo } from 'react';
import { formatDisplayTime } from '@repo/ui';
import {
  ClockIcon,
  TimelineIcon,
  TeacherIcon,
  CalendarIcon,
  InfoIcon,
} from '@/components/ui/Icons';
import { DrawerContainer, DrawerSection } from '@/components/layout/DrawerContainer';
import { useTranslation } from '@/i18n';
import './locales';

export interface ScheduleHistoryLogItem {
  timestamp?: string;
  action?: string;
  effective_date?: string;
  details?: string;
  diffs?: string[];
  changed_by?: string;
}

export interface ScheduleTimelineItem {
  id?: string | number;
  name?: string;
  period_name?: string;
  checkpoint_name?: string;
  sub_title?: string;
  descriptorLabel?: string;
  start_time?: string;
  end_time?: string;
  time?: string;
  schedule_time?: string;
  checkpoint_time?: string;
  teacher_name?: string;
  warden_name?: string;
  effective_from?: string | null;
  effective_to?: string | null;
  createdAt?: string;
  deleted_at?: string | null;
  is_deleted?: boolean;
  history_log?: ScheduleHistoryLogItem[];
}

export interface ScheduleTimelineDrawerProps {
  item: ScheduleTimelineItem | null | undefined;
  onClose?: () => void;
}

interface ActionVisualStyle {
  labelKey: string;
  fallbackLabel: string;
  badgeClass: string;
  dotClass: string;
  haloClass: string;
}

const ACTION_STYLE_MAP: Record<string, ActionVisualStyle> = {
  CREATED: {
    labelKey: 'actionCreated',
    fallbackLabel: 'Created',
    badgeClass: 'theme-bg-accent-soft theme-accent',
    dotClass: 'theme-bg-accent',
    haloClass: 'theme-bg-accent-soft',
  },
  UPDATED: {
    labelKey: 'actionUpdated',
    fallbackLabel: 'Updated',
    badgeClass: 'theme-bg-elevated theme-text-primary',
    dotClass: 'theme-bg-accent',
    haloClass: 'theme-bg-accent-soft',
  },
  MODIFIED: {
    labelKey: 'actionModified',
    fallbackLabel: 'Modified',
    badgeClass: 'theme-bg-elevated theme-text-primary',
    dotClass: 'theme-bg-accent',
    haloClass: 'theme-bg-accent-soft',
  },
  DELETED: {
    labelKey: 'actionDeleted',
    fallbackLabel: 'Deleted',
    badgeClass: 'bg-rose-500/12 text-rose-600 dark:text-rose-400',
    dotClass: 'bg-rose-500',
    haloClass: 'bg-rose-500/12',
  },
  ARCHIVED: {
    labelKey: 'actionArchived',
    fallbackLabel: 'Archived',
    badgeClass: 'theme-bg-elevated theme-text-secondary',
    dotClass: 'bg-zinc-400',
    haloClass: 'theme-bg-elevated',
  },
};

function formatScheduleWindow(item: ScheduleTimelineItem, fallbackText: string): string {
  const formatSingle = (raw?: string): string => {
    if (!raw) return '';
    const trimmed = String(raw).slice(0, 5);
    return /^\d{1,2}:\d{2}$/.test(trimmed) ? formatDisplayTime(trimmed) : raw;
  };

  if (item.start_time && item.end_time) {
    return `${formatSingle(item.start_time)} – ${formatSingle(item.end_time)}`;
  }

  const singleTime = item.checkpoint_time || item.time || item.schedule_time || item.start_time;
  if (singleTime) {
    return formatSingle(singleTime);
  }

  return fallbackText;
}

/**
 * Refined Schedule Timeline & Change History Drawer
 * Minimalist cardless header with structured schedule pills, soft-halo chronological timeline,
 * zero nested heavy background cards, and complete 4-language RTL localization.
 */
export default function ScheduleTimelineDrawer({
  item,
}: ScheduleTimelineDrawerProps): React.JSX.Element | null {
  const { t, formatDate, formatNumber } = useTranslation('scheduleTimeline');

  const history = useMemo(() => {
    if (!item || !Array.isArray(item.history_log) || item.history_log.length === 0) {
      return [];
    }
    return [...item.history_log].sort(
      (a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime()
    );
  }, [item]);

  if (!item) return null;

  const slotTitle =
    item.checkpoint_name || item.period_name || item.name || item.sub_title || t('unnamedSlot', 'Unnamed Slot');

  const createdEntry = [...history]
    .reverse()
    .find((entry) => String(entry.action || '').toUpperCase() === 'CREATED');

  const rawEffectiveFrom =
    item.effective_from ||
    createdEntry?.effective_date ||
    (createdEntry?.timestamp ? createdEntry.timestamp.slice(0, 10) : '') ||
    (item.createdAt ? item.createdAt.slice(0, 10) : '');

  const formattedEffectiveFrom = rawEffectiveFrom
    ? formatDate(rawEffectiveFrom, { year: 'numeric', month: 'short', day: 'numeric' })
    : '';

  const rawEffectiveTo =
    item.effective_to || (item.is_deleted && item.deleted_at ? item.deleted_at.slice(0, 10) : '');
  const formattedEffectiveTo = rawEffectiveTo
    ? formatDate(rawEffectiveTo, { year: 'numeric', month: 'short', day: 'numeric' })
    : '';

  const isArchived = Boolean(
    item.is_deleted || (item.effective_to && new Date(item.effective_to).getTime() <= Date.now())
  );

  const assigneeName = item.teacher_name || item.warden_name || '';
  const timeDisplay = formatScheduleWindow(item, t('dailySchedule', 'Daily Routine'));

  const eventWord =
    history.length === 1 ? t('eventSingular', 'event') : t('eventPlural', 'events');
  const eventCountBadge = `${formatNumber(history.length)} ${eventWord}`;

  return (
    <DrawerContainer padding="none" spacing="normal">
      <div className="@container w-full space-y-6 pt-1 pb-6">
        {/* Clean Header Row + Sleek Schedule Pill Strip */}
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-10 h-10 rounded-2xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0">
                <TimelineIcon className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider theme-accent truncate">
                  {item.descriptorLabel || t('scheduleConfiguration', 'Schedule Slot')}
                </p>
                <h3 className="text-base font-bold theme-text-primary leading-snug mt-0.5 break-words">
                  {slotTitle}
                </h3>
              </div>
            </div>

            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 border-0 ${
                isArchived
                  ? 'theme-bg-elevated text-zinc-500 dark:text-zinc-400'
                  : 'theme-bg-accent-soft theme-accent'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  isArchived ? 'bg-zinc-400' : 'theme-bg-accent'
                }`}
              />
              <span>{isArchived ? t('archivedInactive', 'Archived') : t('activeRoutine', 'Active')}</span>
            </span>
          </div>

          {/* Container-Responsive Compact Stat Pills */}
          <div className="grid grid-cols-1 @[380px]:grid-cols-2 gap-2.5">
            <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl theme-bg-surface border-0 shadow-2xs min-w-0">
              <ClockIcon className="w-4 h-4 theme-accent shrink-0" />
              <div className="min-w-0">
                <div className="text-[10px] font-medium theme-text-secondary">
                  {t('scheduledTime', 'Time')}
                </div>
                <div className="text-xs font-bold font-mono theme-text-primary truncate">
                  {timeDisplay}
                </div>
              </div>
            </div>

            {formattedEffectiveFrom && (
              <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl theme-bg-surface border-0 shadow-2xs min-w-0">
                <CalendarIcon className="w-4 h-4 theme-accent shrink-0" />
                <div className="min-w-0">
                  <div className="text-[10px] font-medium theme-text-secondary">
                    {t('effectiveFrom', 'Effective from')}
                  </div>
                  <div className="text-xs font-semibold theme-text-primary truncate">
                    {formattedEffectiveFrom}
                  </div>
                </div>
              </div>
            )}

            {formattedEffectiveTo && (
              <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl theme-bg-surface border-0 shadow-2xs min-w-0">
                <CalendarIcon className="w-4 h-4 theme-text-secondary shrink-0" />
                <div className="min-w-0">
                  <div className="text-[10px] font-medium theme-text-secondary">
                    {t('validUntil', 'Valid until')}
                  </div>
                  <div className="text-xs font-semibold theme-text-primary truncate">
                    {formattedEffectiveTo}
                  </div>
                </div>
              </div>
            )}

            {assigneeName && (
              <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl theme-bg-surface border-0 shadow-2xs min-w-0">
                <TeacherIcon className="w-4 h-4 theme-accent shrink-0" />
                <div className="min-w-0">
                  <div className="text-[10px] font-medium theme-text-secondary">
                    {t('assignee', 'Assigned')}
                  </div>
                  <div className="text-xs font-semibold theme-text-primary truncate" title={assigneeName}>
                    {assigneeName}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Streamlined Chronological Audit Log */}
        <DrawerSection
          title={t('auditHistoryTitle', 'Change History')}
          icon={ClockIcon}
          badge={eventCountBadge}
          variant="streamlined"
        >
          {history.length === 0 ? (
            <div className="py-8 px-5 rounded-2xl theme-bg-surface border-0 shadow-2xs text-center space-y-2">
              <div className="w-9 h-9 rounded-xl theme-bg-accent-soft theme-accent flex items-center justify-center mx-auto">
                <InfoIcon className="w-4.5 h-4.5" />
              </div>
              <div className="text-xs font-bold theme-text-primary">
                {t('initialConfigTitle', 'No Changes Recorded')}
              </div>
              <p className="text-[11px] theme-text-secondary max-w-xs mx-auto leading-relaxed">
                {formattedEffectiveFrom
                  ? t(
                      'initialConfigDesc',
                      'Active since {{date}} with no subsequent schedule changes.',
                      { date: formattedEffectiveFrom }
                    )
                  : t(
                      'initialConfigDescNoDate',
                      'No schedule changes or modifications have been recorded yet.'
                    )}
              </p>
            </div>
          ) : (
            <div className="space-y-3 pt-1">
              {history.map((log, idx) => {
                const actionKey = String(log.action || 'MODIFIED').toUpperCase();
                const style = ACTION_STYLE_MAP[actionKey] || ACTION_STYLE_MAP.MODIFIED;
                const isLast = idx === history.length - 1;

                const timestampText = log.timestamp
                  ? formatDate(log.timestamp, {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : log.effective_date
                  ? formatDate(log.effective_date, { year: 'numeric', month: 'short', day: 'numeric' })
                  : formattedEffectiveFrom;

                const logEffectiveDate = log.effective_date
                  ? formatDate(log.effective_date, { year: 'numeric', month: 'short', day: 'numeric' })
                  : formattedEffectiveFrom;

                return (
                  <div key={`${log.timestamp || idx}-${actionKey}`} className="flex items-stretch gap-3">
                    {/* Vertical Halo Timeline Spine */}
                    <div className="flex flex-col items-center shrink-0 pt-2">
                      <div className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${style.haloClass}`}>
                        <div className={`w-2 h-2 rounded-full ${style.dotClass}`} />
                      </div>
                      {!isLast && <div className="w-px flex-1 theme-bg-elevated mt-1.5" />}
                    </div>

                    {/* Timeline Event Card */}
                    <div className="flex-1 min-w-0 p-3.5 rounded-2xl theme-bg-surface border-0 shadow-2xs space-y-2 mb-0.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider border-0 ${style.badgeClass}`}
                        >
                          {t(style.labelKey, style.fallbackLabel)}
                        </span>
                        {timestampText && (
                          <span className="text-[11px] font-mono theme-text-secondary">
                            {timestampText}
                          </span>
                        )}
                      </div>

                      <p className="text-xs font-medium theme-text-primary leading-relaxed break-words">
                        {log.details || t('defaultLogDetail', 'Schedule details updated.')}
                      </p>

                      {Array.isArray(log.diffs) && log.diffs.length > 0 && (
                        <ul className="space-y-1 pt-1">
                          {log.diffs.map((diff, dIdx) => (
                            <li
                              key={dIdx}
                              className="flex items-start gap-2 text-[11px] theme-text-secondary px-2.5 py-1.5 rounded-xl theme-bg-app/75 border-0"
                            >
                              <span className="w-1.5 h-1.5 rounded-full theme-bg-accent shrink-0 mt-1.5" />
                              <span className="break-words">{diff}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {(logEffectiveDate || log.changed_by) && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] theme-text-secondary">
                          {logEffectiveDate && (
                            <span>
                              {t('effectiveDateLabel', 'Effective Date')}:{' '}
                              <strong className="theme-text-primary font-semibold">{logEffectiveDate}</strong>
                            </span>
                          )}
                          {log.changed_by && (
                            <span>
                              {t('changedByLabel', 'By')}:{' '}
                              <strong className="theme-text-primary font-semibold">{log.changed_by}</strong>
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </DrawerSection>
      </div>
    </DrawerContainer>
  );
}
