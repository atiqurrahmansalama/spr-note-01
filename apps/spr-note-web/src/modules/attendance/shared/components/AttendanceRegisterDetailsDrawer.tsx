import React, { useMemo } from 'react';
import { DrawerContainer, formatDisplayTime } from '@repo/ui';
import CustomButton from '@/components/ui/CustomButton';
import { FilterScopeChips } from '@/components/ui/FilterBox';
import {
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  CloudCheckIcon,
  InfoIcon,
  ShieldCheckIcon,
  UsersIcon,
} from '@/components/ui/Icons';
import { ATTENDANCE_STATUSES } from '@/constants/attendanceConstants';
import { weeklyHolidaysStore, WEEKDAY_OPTIONS } from '@/stores/calendar';
import type { AttendanceRowItem, DayHeaderItem } from './AttendanceTable';
import { useAttendanceRegisterDetailsTranslation } from './register-details/locales';

export type AttendanceRegisterModuleKind =
  | 'CLASS'
  | 'RESIDENTIAL'
  | 'STAFF'
  | 'TEACHER_CLASS';

export interface RegisterScopeBadgeItem {
  label: string;
  value: string;
}

export interface AttendanceRegisterDetailsDrawerProps {
  moduleKind: AttendanceRegisterModuleKind;
  activeTenantId?: string | null;
  activeAcademicYear?: { name?: string; startDate?: string; endDate?: string } | null;
  minDate?: string;
  maxDate?: string;
  gregorianTitle?: string;
  hijriTitle?: string;
  isHijriEnabled?: boolean;
  daysHeader: DayHeaderItem[];
  rows: AttendanceRowItem[];
  totalCount?: number;
  slotsCount?: number | null;
  scopeItems?: RegisterScopeBadgeItem[];
  timingPolicy?: Record<string, any> | null;
  pendingSyncCount?: number;
  onClose?: () => void;
}

export default function AttendanceRegisterDetailsDrawer({
  moduleKind,
  activeTenantId,
  activeAcademicYear,
  minDate = '',
  maxDate = '',
  gregorianTitle = '',
  hijriTitle = '',
  isHijriEnabled = false,
  daysHeader,
  rows,
  totalCount,
  slotsCount = null,
  scopeItems = [],
  timingPolicy = null,
  pendingSyncCount = 0,
  onClose,
}: AttendanceRegisterDetailsDrawerProps): React.JSX.Element {
  const { t, formatNumber } = useAttendanceRegisterDetailsTranslation();

  const moduleTitleMap: Record<AttendanceRegisterModuleKind, string> = {
    CLASS: t('typeClass', 'Student Class Attendance (Period-Based)'),
    RESIDENTIAL: t('typeResidential', 'Residential & Prayer Attendance'),
    STAFF: t('typeStaffDaily', 'Staff Daily Attendance'),
    TEACHER_CLASS: t('typeTeacherConduction', 'Teacher Class Conduction Monitor'),
  };

  const calculatedFromDate =
    activeAcademicYear?.startDate ||
    minDate ||
    t('sessionStartFallback', 'Session Start');
  const sessionEndDate = activeAcademicYear?.endDate || maxDate || '';
  const academicYearName =
    activeAcademicYear?.name || t('activeSessionFallback', 'Active Academic Year');

  const dayStats = useMemo(() => {
    let workingDays = 0;
    let holidayDays = 0;
    for (const d of daysHeader || []) {
      if (d?.is_holiday || d?.is_weekend || d?.is_disabled) {
        holidayDays += 1;
      } else {
        workingDays += 1;
      }
    }
    return { workingDays, holidayDays };
  }, [daysHeader]);

  const metrics = useMemo(() => {
    let present = 0;
    let late = 0;
    let absent = 0;
    let leave = 0;

    for (const r of rows || []) {
      if (r.totals && r.totals.present !== undefined) {
        present += Number(r.totals.present || 0);
        late += Number(r.totals.late || 0);
        absent += Number(r.totals.absent || 0);
        leave += Number(r.totals.leave ?? r.totals.on_leave ?? 0);
      } else {
        const daily = r.daily_statuses || r.records || {};
        Object.values(daily).forEach((val) => {
          const st = String(typeof val === 'object' ? val?.status || '' : val || '').toUpperCase();
          if (st === 'PRESENT') present += 1;
          else if (st === 'LATE') late += 1;
          else if (st === 'ABSENT') absent += 1;
          else if (st === 'ON_LEAVE' || st === 'LEAVE') leave += 1;
        });
      }
    }

    const total = present + late + absent + leave;
    const rate = total > 0 ? Math.round(((present + late) / total) * 100) : 100;
    return { present, late, absent, leave, rate };
  }, [rows]);

  const weekendSummary = useMemo(() => {
    const cfg = weeklyHolidaysStore.getHolidays(activeTenantId);
    const days = (cfg?.weekendDays || []).map(
      (c) => WEEKDAY_OPTIONS.find((w) => w.code === c)?.label || c
    );
    return {
      labels: days.join(', ') || '—',
      autoExcuse: cfg?.affectsAttendance !== false,
    };
  }, [activeTenantId]);

  const autoAbsentEnabled = useMemo(() => {
    if (!timingPolicy) return false;
    if (moduleKind === 'RESIDENTIAL') return Boolean(timingPolicy.residential_auto_absent_on_expiry);
    if (moduleKind === 'STAFF') return Boolean(timingPolicy.staff_auto_absent_on_expiry);
    return Boolean(timingPolicy.class_auto_absent_on_expiry);
  }, [timingPolicy, moduleKind]);

  const adminWindowDays = Number(timingPolicy?.admin_edit_window_days ?? 30);
  const staffShiftDisplay = useMemo(() => {
    if (moduleKind !== 'STAFF' || !timingPolicy?.staff_duty_start_time) return '';
    try {
      const s = formatDisplayTime(timingPolicy.staff_duty_start_time) || timingPolicy.staff_duty_start_time;
      const e = timingPolicy.staff_duty_end_time
        ? formatDisplayTime(timingPolicy.staff_duty_end_time) || timingPolicy.staff_duty_end_time
        : '';
      return e ? `${s} - ${e}` : s;
    } catch {
      return timingPolicy.staff_duty_start_time;
    }
  }, [moduleKind, timingPolicy]);

  const resolvedTotalRows = totalCount !== undefined ? totalCount : rows.length;

  return (
    <DrawerContainer padding="none" spacing="normal">
      <div className="@container space-y-4 text-start">
        {/* 1. Register Identity & Academic Year Card */}
        <div className="p-4 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider theme-text-secondary flex items-center gap-1.5">
            <InfoIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
            <span>{t('registerInfoSection', 'Register & Academic Year')}</span>
          </div>

          <div className="p-3.5 rounded-2xl theme-bg-app border-0 space-y-1">
            <div className="text-[10px] font-semibold theme-text-secondary">
              {t('attendanceTypeLabel', 'Attendance Type')}
            </div>
            <div className="text-sm font-bold theme-text-primary break-words">
              {moduleTitleMap[moduleKind]}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-2xl theme-bg-app border-0 space-y-0.5 min-w-0">
              <div className="text-[10px] font-semibold theme-text-secondary">
                {t('academicYearLabel', 'Academic Year')}
              </div>
              <div className="text-xs font-bold theme-accent break-words">
                {academicYearName}
              </div>
            </div>

            <div className="p-3 rounded-2xl theme-bg-app border-0 space-y-0.5 min-w-0">
              <div className="text-[10px] font-semibold theme-text-secondary">
                {t('calculatedFromLabel', 'Calculated From')}
              </div>
              <div className="text-xs font-bold font-mono theme-text-primary break-words">
                {calculatedFromDate}
              </div>
            </div>

            {sessionEndDate && (
              <div className="p-3 rounded-2xl theme-bg-app border-0 space-y-0.5 min-w-0">
                <div className="text-[10px] font-semibold theme-text-secondary">
                  {t('academicYearRangeLabel', 'Academic Session Span')}
                </div>
                <div className="text-xs font-semibold font-mono theme-text-primary break-words">
                  {calculatedFromDate} — {sessionEndDate}
                </div>
              </div>
            )}

            {gregorianTitle && (
              <div className="p-3 rounded-2xl theme-bg-app border-0 space-y-0.5 min-w-0">
                <div className="text-[10px] font-semibold theme-text-secondary flex items-center gap-1">
                  <CalendarIcon className="w-3 h-3 theme-accent shrink-0" />
                  <span>{t('viewingPeriodLabel', 'Current Viewing Period')}</span>
                </div>
                <div className="text-xs font-semibold theme-text-primary break-words">
                  {gregorianTitle}
                </div>
                {isHijriEnabled && hijriTitle && (
                  <div className="text-[10px] theme-accent font-medium break-words">
                    {hijriTitle}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 2. Active Scope & Roster Counts */}
        <div className="p-4 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider theme-text-secondary flex items-center gap-1.5">
            <UsersIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
            <span>{t('scopeStatsSection', 'Scope & Active Roster')}</span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-2xl theme-bg-app border-0 space-y-0.5">
              <div className="text-[10px] font-semibold theme-text-secondary">
                {t('totalEntitiesLabel', 'Total Records')}
              </div>
              <div className="text-sm font-bold font-mono theme-text-primary">
                {formatNumber(resolvedTotalRows)}
              </div>
            </div>

            {slotsCount !== null && (
              <div className="p-3 rounded-2xl theme-bg-app border-0 space-y-0.5">
                <div className="text-[10px] font-semibold theme-text-secondary">
                  {t('activeSlotsLabel', 'Configured Slots')}
                </div>
                <div className="text-sm font-bold font-mono theme-text-primary">
                  {formatNumber(slotsCount)}
                </div>
              </div>
            )}

            <div className="p-3 rounded-2xl theme-bg-app border-0 space-y-0.5">
              <div className="text-[10px] font-semibold theme-text-secondary">
                {t('workingDaysLabel', 'Working Days (Range)')}
              </div>
              <div className="text-sm font-bold font-mono theme-text-primary">
                {t('daysCount', '{{count}} days', { count: formatNumber(dayStats.workingDays) })}
              </div>
            </div>

            <div className="p-3 rounded-2xl theme-bg-app border-0 space-y-0.5">
              <div className="text-[10px] font-semibold theme-text-secondary">
                {t('holidaysCountLabel', 'Holidays / Weekends')}
              </div>
              <div className="text-sm font-bold font-mono theme-text-primary">
                {t('daysCount', '{{count}} days', { count: formatNumber(dayStats.holidayDays) })}
              </div>
            </div>
          </div>

          <div className="p-3 rounded-2xl theme-bg-app border-0 space-y-1.5">
            <div className="text-[10px] font-semibold theme-text-secondary">
              {t('activeFiltersLabel', 'Applied Filters')}
            </div>
            <FilterScopeChips
              items={scopeItems}
              chipClassName="theme-bg-surface shadow-xs"
              emptyFallback={
                <div className="text-xs font-medium theme-text-primary">
                  {t('allRecordsScope', 'Institution-wide (All records in scope)')}
                </div>
              }
            />
          </div>
        </div>

        {/* 3. Policy & Schedule Rules */}
        <div className="p-4 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider theme-text-secondary flex items-center gap-1.5">
            <ShieldCheckIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
            <span>{t('policyRulesSection', 'Policy & Schedule Rules')}</span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-2xl theme-bg-app border-0 space-y-0.5 min-w-0">
              <div className="text-[10px] font-semibold theme-text-secondary">
                {t('weeklyHolidaysLabel', 'Weekly Holidays')}
              </div>
              <div className="text-xs font-bold theme-text-primary break-words">
                {weekendSummary.labels}
              </div>
            </div>

            <div className="p-3 rounded-2xl theme-bg-app border-0 space-y-0.5 min-w-0">
              <div className="text-[10px] font-semibold theme-text-secondary">
                {t('autoExcuseLabel', 'Holiday Auto-Excuse')}
              </div>
              <div className="text-xs font-bold theme-accent">
                {weekendSummary.autoExcuse
                  ? t('enabledBadge', 'Enabled')
                  : t('disabledBadge', 'Disabled')}
              </div>
            </div>

            <div className="p-3 rounded-2xl theme-bg-app border-0 space-y-0.5 min-w-0">
              <div className="text-[10px] font-semibold theme-text-secondary">
                {t('autoAbsentLabel', 'Expiry Auto-Absent')}
              </div>
              <div className="text-xs font-bold theme-text-primary">
                {autoAbsentEnabled
                  ? t('enabledBadge', 'Enabled')
                  : t('disabledBadge', 'Disabled')}
              </div>
            </div>

            <div className="p-3 rounded-2xl theme-bg-app border-0 space-y-0.5 min-w-0">
              <div className="text-[10px] font-semibold theme-text-secondary">
                {t('adminWindowLabel', 'Admin Edit Window')}
              </div>
              <div className="text-xs font-bold font-mono theme-text-primary">
                {t('daysCount', '{{count}} days', { count: formatNumber(adminWindowDays) })}
              </div>
            </div>

            {staffShiftDisplay && (
              <div className="col-span-2 p-3 rounded-2xl theme-bg-app border-0 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold theme-text-secondary flex items-center gap-1.5">
                  <ClockIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
                  <span>{t('dutyWindowLabel', 'Scheduled Shift Hours')}</span>
                </span>
                <span className="text-xs font-bold font-mono theme-text-primary">
                  {staffShiftDisplay}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* 4. Period Overview & Sync Health */}
        <div className="p-4 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider theme-text-secondary flex items-center gap-1.5">
              <CheckIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
              <span>{t('periodSummarySection', 'Period Overview & Sync')}</span>
            </span>
            <span className="text-xs font-bold theme-accent font-mono">
              {t('overallRateLabel', 'Attendance Rate')}: {formatNumber(metrics.rate)}%
            </span>
          </div>

          <div className="grid grid-cols-4 gap-2">
            <div className="p-2.5 rounded-2xl theme-bg-app text-center border-0">
              <div className="text-[10px] theme-text-secondary">{t('presentLabel', 'Present')}</div>
              <div className={`text-xs font-bold font-mono ${ATTENDANCE_STATUSES.PRESENT.textClass}`}>
                {formatNumber(metrics.present)}
              </div>
            </div>
            <div className="p-2.5 rounded-2xl theme-bg-app text-center border-0">
              <div className="text-[10px] theme-text-secondary">{t('lateLabel', 'Late')}</div>
              <div className={`text-xs font-bold font-mono ${ATTENDANCE_STATUSES.LATE.textClass}`}>
                {formatNumber(metrics.late)}
              </div>
            </div>
            <div className="p-2.5 rounded-2xl theme-bg-app text-center border-0">
              <div className="text-[10px] theme-text-secondary">{t('absentLabel', 'Absent')}</div>
              <div className={`text-xs font-bold font-mono ${ATTENDANCE_STATUSES.ABSENT.textClass}`}>
                {formatNumber(metrics.absent)}
              </div>
            </div>
            <div className="p-2.5 rounded-2xl theme-bg-app text-center border-0">
              <div className="text-[10px] theme-text-secondary">{t('leaveLabel', 'Leave')}</div>
              <div className={`text-xs font-bold font-mono ${ATTENDANCE_STATUSES.ON_LEAVE.textClass}`}>
                {formatNumber(metrics.leave)}
              </div>
            </div>
          </div>

          <div className="p-3 rounded-2xl theme-bg-app border-0 flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold theme-text-secondary flex items-center gap-1.5">
              <CloudCheckIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
              <span>{t('syncStatusLabel', 'Offline Sync Status')}</span>
            </span>
            <span className={`font-bold ${pendingSyncCount > 0 ? ATTENDANCE_STATUSES.LATE.textClass : ATTENDANCE_STATUSES.PRESENT.textClass}`}>
              {pendingSyncCount > 0
                ? t('pendingSyncLabel', '{{count}} pending offline update(s)', {
                    count: formatNumber(pendingSyncCount),
                  })
                : t('allSyncedLabel', 'All Records Synced')}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-end pt-1">
          <CustomButton type="button" variant="sub" size="sm" onClick={onClose}>
            {t('closeBtn', 'Close')}
          </CustomButton>
        </div>
      </div>
    </DrawerContainer>
  );
}
