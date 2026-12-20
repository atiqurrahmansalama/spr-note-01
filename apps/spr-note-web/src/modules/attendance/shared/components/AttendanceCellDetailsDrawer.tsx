import React, { useMemo } from 'react';
import { DrawerContainer, formatDisplayTime } from '@repo/ui';
import CustomButton from '@/components/ui/CustomButton';
import {
  AlertTriangleIcon,
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  EditIcon,
  InfoIcon,
  UsersIcon,
} from '@/components/ui/Icons';
import { ATTENDANCE_STATUSES } from '@/constants/attendanceConstants';
import { getHijriDateString } from '@/utils/hijriUtils';
import type { AttendanceRowItem, DayHeaderItem } from './AttendanceTable';
import {
  resolveAttendanceCellDetails,
  type CanonicalCellStatus,
} from './attendance-details/attendanceCellDetailsResolver';
import { useAttendanceCellDetailsTranslation } from './attendance-details/locales';

export interface AttendanceCellDetailsDrawerProps {
  row: AttendanceRowItem;
  dateStr: string;
  daysHeader: DayHeaderItem[];
  dayHeader?: DayHeaderItem | null;
  personName?: string;
  personId?: string | number;
  personSubtitle?: string;
  scheduledStartTime?: string;
  scheduledEndTime?: string;
  isHijriEnabled?: boolean;
  onOpenOverride?: () => void;
  onClose?: () => void;
}

function formatReadableTime(rawTime: string | null | undefined): string {
  if (!rawTime) return '—';
  try {
    return formatDisplayTime(rawTime) || rawTime;
  } catch {
    return rawTime;
  }
}

export default function AttendanceCellDetailsDrawer({
  row,
  dateStr,
  daysHeader,
  dayHeader,
  personName,
  personId,
  personSubtitle,
  scheduledStartTime = '',
  scheduledEndTime = '',
  isHijriEnabled = false,
  onOpenOverride,
  onClose,
}: AttendanceCellDetailsDrawerProps): React.JSX.Element {
  const { t, formatNumber } = useAttendanceCellDetailsTranslation();

  const details = useMemo(
    () =>
      resolveAttendanceCellDetails({
        row,
        dateStr,
        daysHeader,
        dayHeader,
        scheduledStartTime,
        scheduledEndTime,
      }),
    [row, dateStr, daysHeader, dayHeader, scheduledStartTime, scheduledEndTime]
  );

  const displayName = personName || row.name || row.student_name || row.user_name || '—';
  const displayId = personId ?? row.sub_title ?? row.employee_id ?? row.roll_number ?? '';
  const hijriDate = useMemo(
    () => (isHijriEnabled && dateStr ? getHijriDateString(dateStr) : ''),
    [isHijriEnabled, dateStr]
  );

  const formatDaysLabel = (count: number): string =>
    count === 1
      ? t('daySingular', '1 day')
      : t('daysCount', '{{count}} days', { count: formatNumber(count) });

  const formatDelayLabel = (mins: number): string => {
    if (mins < 60) {
      return t('delayMinutes', '{{mins}} min', { mins: formatNumber(mins) });
    }
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return t('delayHoursMinutes', '{{hrs}} hr {{mins}} min', {
      hrs: formatNumber(hrs),
      mins: formatNumber(rem),
    });
  };

  const statusBadgeMap: Record<CanonicalCellStatus, { label: string; badgeClass: string }> = {
    PRESENT: {
      label: t('statusPresent', 'Present'),
      badgeClass: `${ATTENDANCE_STATUSES.PRESENT.bgSoftClass} ${ATTENDANCE_STATUSES.PRESENT.textClass}`,
    },
    LATE: {
      label: t('statusLate', 'Late Arrival'),
      badgeClass: `${ATTENDANCE_STATUSES.LATE.bgSoftClass} ${ATTENDANCE_STATUSES.LATE.textClass}`,
    },
    ABSENT: {
      label: t('statusAbsent', 'Absent'),
      badgeClass: `${ATTENDANCE_STATUSES.ABSENT.bgSoftClass} ${ATTENDANCE_STATUSES.ABSENT.textClass}`,
    },
    ON_LEAVE: {
      label: t('statusLeave', 'On Leave'),
      badgeClass: `${ATTENDANCE_STATUSES.ON_LEAVE.bgSoftClass} ${ATTENDANCE_STATUSES.ON_LEAVE.textClass}`,
    },
    HOLIDAY: {
      label: t('statusHoliday', 'Holiday / Weekend'),
      badgeClass: 'theme-bg-accent-soft theme-accent',
    },
    NOT_APPLICABLE: {
      label: t('statusNotApplicable', 'Not Applicable'),
      badgeClass: 'theme-bg-app theme-text-secondary',
    },
    UNMARKED: {
      label: t('statusUnmarked', 'Not Recorded'),
      badgeClass: 'theme-bg-app theme-text-secondary',
    },
  };

  const badge = statusBadgeMap[details.normalizedStatus];
  const hasTimingInfo = Boolean(
    details.scheduledStartTime ||
      details.inTime ||
      details.outTime ||
      details.lateMinutes > 0 ||
      details.normalizedStatus === 'PRESENT' ||
      details.normalizedStatus === 'LATE'
  );

  return (
    <DrawerContainer padding="none" spacing="normal">
      <div className="@container space-y-4 text-start">
        {/* Identity, Target Date & Status Card */}
        <div className="p-4 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 space-y-0.5">
              <h4 className="text-sm font-bold theme-text-primary break-words flex items-center gap-2">
                <UsersIcon className="w-4 h-4 theme-accent shrink-0" />
                <span>{displayName}</span>
              </h4>
              {(displayId || personSubtitle) && (
                <p className="text-xs theme-text-secondary ps-6 break-words">
                  {[displayId ? `#${displayId}` : '', personSubtitle].filter(Boolean).join(' • ')}
                </p>
              )}
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 border-0 ${badge.badgeClass}`}
            >
              {badge.label}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap pt-1 text-xs theme-text-secondary">
            <span className="inline-flex items-center gap-1.5 font-mono font-semibold theme-text-primary">
              <CalendarIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
              <span>{dateStr}</span>
            </span>
            {hijriDate && <span className="text-[11px] theme-accent font-medium">{hijriDate}</span>}
          </div>
        </div>

        {/* Timing & Late Delay Breakdown */}
        {hasTimingInfo && (
          <div className="p-4 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider theme-text-secondary flex items-center gap-1.5">
                <ClockIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
                <span>{t('timingSection', 'Timing & Punctuality')}</span>
              </span>
              {details.lateMinutes > 0 ? (
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border-0 ${ATTENDANCE_STATUSES.LATE.bgSoftClass} ${ATTENDANCE_STATUSES.LATE.textClass}`}
                >
                  {t('lateBy', 'Late Delay')}: {formatDelayLabel(details.lateMinutes)}
                </span>
              ) : details.normalizedStatus === 'PRESENT' ? (
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border-0 ${ATTENDANCE_STATUSES.PRESENT.bgSoftClass} ${ATTENDANCE_STATUSES.PRESENT.textClass}`}
                >
                  {t('onTimeBadge', 'On Time')}
                </span>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {details.scheduledStartTime && (
                <div className="p-3 rounded-2xl theme-bg-app border-0 space-y-0.5 min-w-0">
                  <div className="text-[10px] font-semibold theme-text-secondary">
                    {t('scheduledWindow', 'Scheduled Time')}
                  </div>
                  <div className="text-xs font-bold font-mono theme-text-primary break-words">
                    {details.scheduledEndTime
                      ? `${formatReadableTime(details.scheduledStartTime)} - ${formatReadableTime(details.scheduledEndTime)}`
                      : formatReadableTime(details.scheduledStartTime)}
                  </div>
                </div>
              )}

              <div className="p-3 rounded-2xl theme-bg-app border-0 space-y-0.5 min-w-0">
                <div className="text-[10px] font-semibold theme-text-secondary">
                  {t('checkInTime', 'Check-In Time')}
                </div>
                <div className="text-xs font-bold font-mono theme-text-primary break-words">
                  {formatReadableTime(details.inTime)}
                </div>
              </div>

              {details.outTime && (
                <div className="p-3 rounded-2xl theme-bg-app border-0 space-y-0.5 min-w-0">
                  <div className="text-[10px] font-semibold theme-text-secondary">
                    {t('checkOutTime', 'Check-Out Time')}
                  </div>
                  <div className="text-xs font-bold font-mono theme-text-primary break-words">
                    {formatReadableTime(details.outTime)}
                  </div>
                </div>
              )}

              {details.source && (
                <div className="p-3 rounded-2xl theme-bg-app border-0 space-y-0.5 min-w-0">
                  <div className="text-[10px] font-semibold theme-text-secondary">
                    {t('sourceLabel', 'Recorded Via')}
                  </div>
                  <div className="text-xs font-bold theme-text-primary break-words">
                    {details.source}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Continuity Streaks & Leave Duration */}
        <div className="p-4 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider theme-text-secondary flex items-center gap-1.5">
              <CheckIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
              <span>{t('continuitySection', 'Continuity & Streaks')}</span>
            </span>
            <span className="text-xs font-bold theme-accent font-mono">
              {t('attendanceRate', 'Attendance Rate')}: {formatNumber(details.attendanceRate)}%
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-2xl theme-bg-app border-0 space-y-0.5 min-w-0">
              <div className="text-[10px] font-semibold theme-text-secondary leading-snug break-words">
                {t('consecutivePresent', 'Consecutive Present')}
              </div>
              <div className={`text-sm font-bold font-mono ${ATTENDANCE_STATUSES.PRESENT.textClass}`}>
                {formatDaysLabel(details.consecutivePresentDays)}
              </div>
              {details.consecutivePresentDays === 0 && details.previousPresentStreakDays > 0 && (
                <div className="text-[10px] theme-text-secondary leading-snug break-words">
                  {t('previousStreak', 'Prior streak: {{count}}d', {
                    count: formatNumber(details.previousPresentStreakDays),
                  })}
                </div>
              )}
            </div>

            <div className="p-3 rounded-2xl theme-bg-app border-0 space-y-0.5 min-w-0">
              <div className="text-[10px] font-semibold theme-text-secondary leading-snug break-words">
                {details.consecutiveLeaveDays > 0
                  ? t('consecutiveLeave', 'Consecutive Leave')
                  : t('totalLeavePeriod', 'Leave in Period')}
              </div>
              <div className={`text-sm font-bold font-mono ${ATTENDANCE_STATUSES.ON_LEAVE.textClass}`}>
                {formatDaysLabel(
                  details.consecutiveLeaveDays > 0
                    ? details.consecutiveLeaveDays
                    : details.totalLeaveDays
                )}
              </div>
              {details.consecutiveLeaveDays > 0 && details.totalLeaveDays > details.consecutiveLeaveDays && (
                <div className="text-[10px] theme-text-secondary leading-snug break-words">
                  {t('totalLeavePeriod', 'Leave in Period')}: {formatDaysLabel(details.totalLeaveDays)}
                </div>
              )}
            </div>

            {details.consecutiveAbsentDays > 0 && (
              <div className="col-span-2 p-3 rounded-2xl theme-bg-app border-0 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold theme-text-secondary flex items-center gap-1.5">
                  <AlertTriangleIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('consecutiveAbsent', 'Consecutive Absent')}</span>
                </span>
                <span className={`text-xs font-bold font-mono ${ATTENDANCE_STATUSES.ABSENT.textClass}`}>
                  {formatDaysLabel(details.consecutiveAbsentDays)}
                </span>
              </div>
            )}
          </div>

          {/* Compact Period Breakdown Pills */}
          <div className="grid grid-cols-4 gap-2 pt-0.5">
            <div className="p-2 rounded-2xl theme-bg-app text-center border-0">
              <div className="text-[10px] theme-text-secondary">{t('presentShort', 'Present')}</div>
              <div className={`text-xs font-bold font-mono ${ATTENDANCE_STATUSES.PRESENT.textClass}`}>
                {formatNumber(details.totalPresentDays)}
              </div>
            </div>
            <div className="p-2 rounded-2xl theme-bg-app text-center border-0">
              <div className="text-[10px] theme-text-secondary">{t('lateShort', 'Late')}</div>
              <div className={`text-xs font-bold font-mono ${ATTENDANCE_STATUSES.LATE.textClass}`}>
                {formatNumber(details.totalLateDays)}
              </div>
            </div>
            <div className="p-2 rounded-2xl theme-bg-app text-center border-0">
              <div className="text-[10px] theme-text-secondary">{t('absentShort', 'Absent')}</div>
              <div className={`text-xs font-bold font-mono ${ATTENDANCE_STATUSES.ABSENT.textClass}`}>
                {formatNumber(details.totalAbsentDays)}
              </div>
            </div>
            <div className="p-2 rounded-2xl theme-bg-app text-center border-0">
              <div className="text-[10px] theme-text-secondary">{t('leaveShort', 'Leave')}</div>
              <div className={`text-xs font-bold font-mono ${ATTENDANCE_STATUSES.ON_LEAVE.textClass}`}>
                {formatNumber(details.totalLeaveDays)}
              </div>
            </div>
          </div>
        </div>

        {/* Remarks / Holiday Event Info (rendered only when present) */}
        {(details.remarks || details.holidayTitle) && (
          <div className="p-4 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-1.5">
            <div className="text-xs font-bold uppercase tracking-wider theme-text-secondary flex items-center gap-1.5">
              <InfoIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
              <span>{t('notesSection', 'Notes & Schedule Event')}</span>
            </div>
            {details.holidayTitle && (
              <p className="text-xs font-semibold theme-accent break-words">
                {details.holidayTitle}
              </p>
            )}
            {details.remarks && (
              <p className="text-xs theme-text-primary leading-relaxed break-words">
                {details.remarks}
              </p>
            )}
          </div>
        )}

        {/* Drawer Actions */}
        <div className="flex items-center justify-end gap-2.5 pt-1">
          <CustomButton type="button" variant="sub" size="sm" onClick={onClose}>
            {t('closeBtn', 'Close')}
          </CustomButton>
          {onOpenOverride && !details.isHolidayOrWeekend && (
            <CustomButton
              type="button"
              variant="primary"
              size="sm"
              icon={EditIcon}
              onClick={onOpenOverride}
            >
              {t('overrideBtn', 'Admin Override')}
            </CustomButton>
          )}
        </div>
      </div>
    </DrawerContainer>
  );
}
