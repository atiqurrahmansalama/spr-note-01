import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useFullscreen } from '@/hooks/useFullscreen';
import {
  calendarSettings,
  masterCalendarStore,
  attendanceEventRestrictionsStore,
  academicYearsStore,
  attendanceTimingPolicyStore,
  isEventImpactedForModule,
} from '@/utils/localStore';
import { weeklyHolidaysStore, WEEKDAY_OPTIONS } from '@/stores/calendar';
import { syncCalendarEventsFromServer } from '@/utils/sync/calendarSync';
export { isEventImpactedForModule };
import { getHijriDateString } from '@/utils/hijriUtils';
import {
  resolveDateRangePreset,
  detectAttendancePeriodMetadata,
  computeJumpToCurrentPeriodRange,
} from '@/utils/attendanceDateRanges';
import { getEventColors } from '@/modules/academy/calendar-events';
import { useTranslation } from '@/i18n';
import type {
  UseAttendanceDateManagerParams,
  UseAttendanceDateManagerReturn,
  DayPeriodItem,
} from '../types';

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Parses YYYY-MM-DD at local noon (12:00:00) so arithmetic never shifts across UTC boundaries.
 */
function parseLocalDate(dateStr: string): Date | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
}

function formatLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Enterprise Reusable Attendance Date Manager Hook
 * Handles:
 * - Active Academic Year Date Guards (prevents navigation/selection before/after academic year)
 * - Selected year / month / date-range state
 * - Live Master Calendar event enrichment & holiday calculation scoped by moduleType
 * - Dynamic Gregorian & Hijri title formatting
 * - Hijri toggle listener
 * - Fullscreen mode & Escape key handling
 */
export function useAttendanceDateManager({
  activeTenantId = undefined,
  moduleType = 'ALL',
  isAdmin = false,
  academicYearId = undefined,
  enforceAcademicBounds = false,
  initialYear = undefined,
  initialMonth = undefined,
  initialStartDate = '',
  initialEndDate = '',
  hasCustomDateOverride = false,
}: UseAttendanceDateManagerParams = {}): UseAttendanceDateManagerReturn {
  const clampToBounds = !isAdmin || Boolean(enforceAcademicBounds);
  const { t: tCommon } = useTranslation('common');
  const todayObj = useMemo(() => new Date(), []);
  const todayStr = useMemo(
    () =>
      `${todayObj.getFullYear()}-${String(todayObj.getMonth() + 1).padStart(2, '0')}-${String(todayObj.getDate()).padStart(2, '0')}`,
    [todayObj]
  );

  const [academicYearsVersion, setAcademicYearsVersion] = useState(0);
  const [configuredDefaultView, setConfiguredDefaultView] = useState<string>(() =>
    attendanceTimingPolicyStore.getDefaultDateRangeView(activeTenantId)
  );
  const hasCustomOverrideRef = useRef<boolean>(Boolean(hasCustomDateOverride));
  useEffect(() => {
    hasCustomOverrideRef.current = Boolean(hasCustomDateOverride);
  }, [hasCustomDateOverride]);

  // Retrieve Academic Year bounds (scoped to explicitly selected academicYearId if provided)
  const academicBounds = useMemo(() => {
    return academicYearsStore.getDateBounds(activeTenantId, academicYearId);
  }, [activeTenantId, academicYearId, academicYearsVersion]);

  const minDate = academicBounds.minDate || '';
  const maxDate = academicBounds.maxDate || '';
  const activeAcademicYear = academicBounds.activeYear || null;

  const isDateInAcademicYear = useCallback(
    (dStr: string) => {
      if (!clampToBounds) return true;
      if (!dStr) return true;
      if (minDate && dStr < minDate) return false;
      if (maxDate && dStr > maxDate) return false;
      return true;
    },
    [clampToBounds, minDate, maxDate]
  );

  const initialPresetResolved = useMemo(() => {
    return resolveDateRangePreset(configuredDefaultView, {
      minDate,
      maxDate,
      isAdmin,
      enforceBounds: enforceAcademicBounds,
      todayObj,
    });
  }, [configuredDefaultView, minDate, maxDate, isAdmin, enforceAcademicBounds, todayObj]);

  // Initial clamped year & month within academic boundaries
  const resolvedInitialYear = useMemo(() => {
    if (initialYear) return initialYear;
    if (!hasCustomDateOverride && !initialStartDate && !initialEndDate) {
      return initialPresetResolved.year;
    }
    if (activeAcademicYear?.startDate) {
      const ayStartYear = parseInt(activeAcademicYear.startDate.split('-')[0], 10);
      const ayEndYear = parseInt((activeAcademicYear.endDate || activeAcademicYear.startDate).split('-')[0], 10);
      const curY = todayObj.getFullYear();
      if (curY < ayStartYear) return ayStartYear;
      if (curY > ayEndYear) return ayEndYear;
      return curY;
    }
    return todayObj.getFullYear();
  }, [initialYear, hasCustomDateOverride, initialStartDate, initialEndDate, initialPresetResolved.year, activeAcademicYear, todayObj]);

  const resolvedInitialMonth = useMemo(() => {
    if (initialMonth) return initialMonth;
    if (!hasCustomDateOverride && !initialStartDate && !initialEndDate) {
      return initialPresetResolved.month;
    }
    if (activeAcademicYear?.startDate) {
      const [ayStartY, ayStartM] = activeAcademicYear.startDate.split('-').map(Number);
      const [ayEndY, ayEndM] = (activeAcademicYear.endDate || activeAcademicYear.startDate).split('-').map(Number);
      const curY = todayObj.getFullYear();
      const curM = todayObj.getMonth() + 1;

      if (curY === ayStartY && curM < ayStartM) return ayStartM;
      if (curY === ayEndY && curM > ayEndM) return ayEndM;
      return curM;
    }
    return todayObj.getMonth() + 1;
  }, [initialMonth, hasCustomDateOverride, initialStartDate, initialEndDate, initialPresetResolved.month, activeAcademicYear, todayObj]);

  const [selectedYear, setSelectedYear] = useState<number>(resolvedInitialYear);
  const [selectedMonth, setSelectedMonth] = useState<number>(resolvedInitialMonth);
  const [startDate, setStartDate] = useState<string>(() =>
    hasCustomDateOverride || initialStartDate || initialEndDate
      ? initialStartDate
      : initialPresetResolved.startDate
  );
  const [endDate, setEndDate] = useState<string>(() =>
    hasCustomDateOverride || initialStartDate || initialEndDate
      ? initialEndDate
      : initialPresetResolved.endDate
  );

  // Sync with institution's configured Default Register View and selected Academic Year bounds
  useEffect(() => {
    const syncPolicyDefault = (nextPreset?: string) => {
      const targetPreset = nextPreset || attendanceTimingPolicyStore.getDefaultDateRangeView(activeTenantId);
      setConfiguredDefaultView(targetPreset);
      if (!hasCustomOverrideRef.current) {
        const resolved = resolveDateRangePreset(targetPreset, {
          minDate,
          maxDate,
          isAdmin,
          enforceBounds: enforceAcademicBounds,
          todayObj,
        });
        setStartDate(resolved.startDate);
        setEndDate(resolved.endDate);
        setSelectedYear(resolved.year);
        setSelectedMonth(resolved.month);
      }
    };

    syncPolicyDefault();

    let mounted = true;
    attendanceTimingPolicyStore.fetchRemotePolicy(activeTenantId).then((res) => {
      if (mounted && res?.default_date_range_view) {
        syncPolicyDefault(res.default_date_range_view);
      }
    });

    const handlePolicyUpdated = (e: any) => {
      const nextPreset =
        e?.detail?.default_date_range_view ||
        attendanceTimingPolicyStore.getDefaultDateRangeView(activeTenantId);
      syncPolicyDefault(nextPreset);
    };

    window.addEventListener('spr_attendance_timing_policy_updated', handlePolicyUpdated);
    return () => {
      mounted = false;
      window.removeEventListener('spr_attendance_timing_policy_updated', handlePolicyUpdated);
    };
  }, [activeTenantId, minDate, maxDate, isAdmin, enforceAcademicBounds, todayObj]);

  const { isFullscreen, setIsFullscreen } = useFullscreen();
  const [isHijriEnabled, setIsHijriEnabled] = useState<boolean>(() => calendarSettings.getHijriEnabled());
  const [calendarEventsVersion, setCalendarEventsVersion] = useState(0);

  // Sync with system-wide calendar settings & live events & academic years
  useEffect(() => {
    const handleSettingsUpdate = () => {
      setIsHijriEnabled(calendarSettings.getHijriEnabled());
    };
    const handleCalendarUpdate = () => {
      setCalendarEventsVersion((v) => v + 1);
    };
    const handleAcademicYearsUpdate = () => {
      setAcademicYearsVersion((v) => v + 1);
    };

    window.addEventListener('spr_calendar_settings_updated', handleSettingsUpdate);
    window.addEventListener('spr_calendar_events_updated', handleCalendarUpdate);
    window.addEventListener('spr_weekly_holidays_updated', handleCalendarUpdate);
    window.addEventListener('spr_attendance_event_restrictions_updated', handleCalendarUpdate);
    window.addEventListener('spr_academic_years_updated', handleAcademicYearsUpdate);
    window.addEventListener('spr_tenant_changed', handleAcademicYearsUpdate);

    return () => {
      window.removeEventListener('spr_calendar_settings_updated', handleSettingsUpdate);
      window.removeEventListener('spr_calendar_events_updated', handleCalendarUpdate);
      window.removeEventListener('spr_weekly_holidays_updated', handleCalendarUpdate);
      window.removeEventListener('spr_attendance_event_restrictions_updated', handleCalendarUpdate);
      window.removeEventListener('spr_academic_years_updated', handleAcademicYearsUpdate);
      window.removeEventListener('spr_tenant_changed', handleAcademicYearsUpdate);
    };
  }, []);

  // Ensure server-side calendar events (including Weekly Holidays) are hydrated when entering attendance registers
  useEffect(() => {
    if (activeTenantId && activeTenantId !== 'default') {
      void syncCalendarEventsFromServer(activeTenantId);
    }
  }, [activeTenantId]);

  // Generate date array for the selected period strictly guarded by academic year boundaries
  const daysInPeriod: DayPeriodItem[] = useMemo(() => {
    const days: DayPeriodItem[] = [];

    if (startDate && endDate) {
      const s = parseLocalDate(startDate);
      const e = parseLocalDate(endDate);
      if (s && e) {
        const cur = new Date(s.getTime());

        while (cur <= e) {
          const dStr = formatLocalDate(cur);
          const isBeforeAcademicYear = minDate && dStr < minDate;
          const isAfterAcademicYear = maxDate && dStr > maxDate;

          if (!isBeforeAcademicYear && !isAfterAcademicYear) {
            days.push({
              date: dStr,
              day: cur.getDate(),
              weekday: WEEKDAY_NAMES[cur.getDay()],
            });
          }
          cur.setDate(cur.getDate() + 1);
        }
      }
    } else {
      const totalDays = new Date(selectedYear, selectedMonth, 0).getDate();
      for (let d = 1; d <= totalDays; d++) {
        const dStr = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const dt = new Date(selectedYear, selectedMonth - 1, d);

        const isBeforeAcademicYear = minDate && dStr < minDate;
        const isAfterAcademicYear = maxDate && dStr > maxDate;

        if (!isBeforeAcademicYear && !isAfterAcademicYear) {
          days.push({
            date: dStr,
            day: d,
            weekday: WEEKDAY_NAMES[dt.getDay()],
          });
        }
      }
    }

    return days;
  }, [selectedYear, selectedMonth, startDate, endDate, minDate, maxDate]);

  // Enrich days with Master Calendar Events & Holidays scoped to moduleType
  const enrichedDaysHeader: DayPeriodItem[] = useMemo(() => {
    const calendarEvents = masterCalendarStore.getEvents(activeTenantId) || [];
    const weeklyCfg = weeklyHolidaysStore.getHolidays(activeTenantId);
    const hasExplicitWeeklyEvent = calendarEvents.some((e: any) => e.isWeeklyHolidayEvent);

    return daysInPeriod.map((d) => {
      const dateStr = d.date;
      const dObj = parseLocalDate(dateStr) || new Date(dateStr);
      const weekdayNum = isNaN(dObj.getDay()) ? 0 : dObj.getDay();

      const matchedEvents = calendarEvents.filter((evt: any) => {
        if (!isEventImpactedForModule(evt, moduleType)) return false;
        if (Array.isArray(evt.exceptions) && evt.exceptions.includes(dateStr)) return false;
        if (evt.startDate === dateStr && (!evt.endDate || evt.endDate === dateStr)) return true;
        if (evt.startDate && evt.endDate && dateStr >= evt.startDate && dateStr <= evt.endDate) return true;
        if (evt.repeats && Array.isArray(evt.repeatDays) && evt.repeatDays.includes(weekdayNum)) {
          if (!evt.startDate || dateStr >= evt.startDate) {
            if (evt.until === 'DATE' && evt.untilDate && dateStr > evt.untilDate) return false;
            return true;
          }
        }
        return false;
      });

      matchedEvents.sort((a: any, b: any) => {
        const rankA = a.priorityRank !== undefined && a.priorityRank !== null ? Number(a.priorityRank) : (a.rank !== undefined ? Number(a.rank) : 999);
        const rankB = b.priorityRank !== undefined && b.priorityRank !== null ? Number(b.priorityRank) : (b.rank !== undefined ? Number(b.rank) : 999);
        return rankA - rankB;
      });

      let matched: any = matchedEvents[0] || null;
      let isWeeklyFallback = false;

      if (
        !matched &&
        !hasExplicitWeeklyEvent &&
        moduleType !== 'RESIDENTIAL' &&
        weeklyCfg.affectsAttendance &&
        weeklyHolidaysStore.isWeekendDay(activeTenantId, WEEKDAY_NAMES[weekdayNum])
      ) {
        const dayLabels = (weeklyCfg.weekendDays || [])
          .map((code) => WEEKDAY_OPTIONS.find((w) => w.code === code)?.label || code)
          .join(', ');
        isWeeklyFallback = true;
        matched = {
          id: `weekly_holidays_sync_${activeTenantId || 'default'}`,
          title: `Weekly Holiday (${dayLabels})`,
          category: 'HOLIDAY',
          color: 'radicchio',
          repeats: true,
          frequency: 'WEEKLY',
          impacts: ['ALL'],
          isWeeklyHolidayEvent: true,
          auto_excuse: true,
          description: `Official recurring weekly holiday on ${dayLabels} with automatic attendance excuse.`,
        };
      }

      const isAttendanceDisabled = Boolean(
        isWeeklyFallback ||
          (matched && attendanceEventRestrictionsStore.isAttendanceDisabledForEvent(activeTenantId, matched))
      );
      const isCalHoliday = Boolean(
        isWeeklyFallback ||
          (matched && ((matched as any).category === 'HOLIDAY' || (matched as any).is_holiday || isAttendanceDisabled))
      );
      const eventColors = matched ? getEventColors(matched, activeTenantId) : null;

      return {
        ...d,
        is_holiday: isCalHoliday,
        is_weekend: isWeeklyFallback || Boolean(matched?.isWeeklyHolidayEvent),
        is_disabled: isAttendanceDisabled,
        holiday_title: matched?.title || (isCalHoliday ? 'Holiday' : ''),
        calendar_event: matched,
        event_title: matched?.title,
        event_color: (matched as any)?.color,
        event_colors: eventColors,
      };
    });
  }, [daysInPeriod, activeTenantId, calendarEventsVersion, moduleType]);

  // Gregorian & Hijri Header Strings + Detected Period Metadata
  const detectedPeriod = useMemo(
    () => detectAttendancePeriodMetadata(startDate, endDate, selectedYear, selectedMonth),
    [startDate, endDate, selectedYear, selectedMonth]
  );

  const getHeaderDateDetails = useCallback(() => {
    if (startDate && endDate) {
      const isSingleDay = startDate === endDate;
      const isFullHijri = detectedPeriod.isFullHijriMonth;

      if (detectedPeriod.periodMode === 'full_month') {
        const parsedStart = parseLocalDate(startDate);
        if (parsedStart) {
          const gregorianTitle = `${MONTH_NAMES[parsedStart.getMonth()]} ${parsedStart.getFullYear()}`;
          const hijriTitle = getHijriDateString(startDate);
          return { gregorianTitle, hijriTitle, isSingleDay: false, isFullHijriMonth: false };
        }
      }

      const gregorianTitle = isSingleDay ? startDate : `${startDate} to ${endDate}`;
      const hijriTitle = isSingleDay
        ? getHijriDateString(startDate)
        : `${getHijriDateString(startDate)} — ${getHijriDateString(endDate)}`;

      return { gregorianTitle, hijriTitle, isSingleDay, isFullHijriMonth: isFullHijri };
    }
    const gregorianTitle = `${MONTH_NAMES[selectedMonth - 1]} ${selectedYear}`;
    const firstDayStr = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-01`;
    const hijriTitle = getHijriDateString(firstDayStr);
    return { gregorianTitle, hijriTitle, isSingleDay: false, isFullHijriMonth: false };
  }, [startDate, endDate, selectedYear, selectedMonth, detectedPeriod.isFullHijriMonth, detectedPeriod.periodMode]);

  const { gregorianTitle, hijriTitle, isSingleDay, isFullHijriMonth } = getHeaderDateDetails();

  const handleResetDate = useCallback(() => {
    hasCustomOverrideRef.current = false;
    const resolved = resolveDateRangePreset(configuredDefaultView, {
      minDate,
      maxDate,
      isAdmin,
      enforceBounds: enforceAcademicBounds,
      todayObj,
    });
    setStartDate(resolved.startDate);
    setEndDate(resolved.endDate);
    setSelectedMonth(resolved.month);
    setSelectedYear(resolved.year);
  }, [configuredDefaultView, minDate, maxDate, isAdmin, enforceAcademicBounds, todayObj]);

  const handleGoToToday = useCallback(() => {
    const resolved = computeJumpToCurrentPeriodRange(startDate, endDate, {
      defaultPreset: configuredDefaultView,
      minDate,
      maxDate,
      isAdmin: !clampToBounds,
      todayObj,
    });
    setSelectedYear(resolved.year);
    setSelectedMonth(resolved.month);
    setStartDate(resolved.startDate);
    setEndDate(resolved.endDate);
  }, [startDate, endDate, configuredDefaultView, minDate, maxDate, clampToBounds, todayObj]);

  const isCurrentPeriodToday = useMemo(() => {
    if (startDate && endDate) {
      return todayStr >= startDate && todayStr <= endDate;
    }
    return selectedYear === todayObj.getFullYear() && selectedMonth === (todayObj.getMonth() + 1);
  }, [startDate, endDate, selectedYear, selectedMonth, todayStr, todayObj]);

  const stepLabels = useMemo(
    () => ({
      prev: tCommon(detectedPeriod.prevLabelKey, detectedPeriod.defaultPrevLabel),
      next: tCommon(detectedPeriod.nextLabelKey, detectedPeriod.defaultNextLabel),
    }),
    [tCommon, detectedPeriod]
  );

  const currentPeriodLabel = useMemo(
    () => tCommon(detectedPeriod.currentLabelKey, detectedPeriod.defaultCurrentLabel),
    [tCommon, detectedPeriod]
  );

  const currentPeriodTooltip = useMemo(
    () => tCommon(detectedPeriod.currentTooltipKey, detectedPeriod.defaultCurrentTooltip),
    [tCommon, detectedPeriod]
  );

  const isAtMinBound = useMemo(() => {
    if (!clampToBounds || !minDate) return false;
    if (startDate) {
      return startDate <= minDate;
    }
    const currentMonthStart = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-01`;
    const lastDayOfMonth = new Date(selectedYear, selectedMonth, 0).getDate();
    const currentMonthEnd = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(lastDayOfMonth).padStart(2, '0')}`;
    return currentMonthStart <= minDate || currentMonthEnd <= minDate;
  }, [clampToBounds, minDate, startDate, selectedYear, selectedMonth]);

  const isAtMaxBound = useMemo(() => {
    if (!clampToBounds || !maxDate) return false;
    if (endDate) {
      return endDate >= maxDate;
    }
    const currentMonthStart = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-01`;
    const maxMonthPrefix = maxDate.slice(0, 7);
    return currentMonthStart >= `${maxMonthPrefix}-01`;
  }, [clampToBounds, maxDate, endDate, selectedYear, selectedMonth]);

  const handleStepBackward = useCallback(() => {
    if (!startDate || !endDate) {
      let targetMonth = selectedMonth;
      let targetYear = selectedYear;
      if (selectedMonth === 1) {
        targetMonth = 12;
        targetYear = selectedYear - 1;
      } else {
        targetMonth = selectedMonth - 1;
      }

      if (clampToBounds && minDate) {
        const lastDayOfTargetMonth = new Date(targetYear, targetMonth, 0).getDate();
        const targetMonthEnd = `${targetYear}-${String(targetMonth).padStart(2, '0')}-${String(lastDayOfTargetMonth).padStart(2, '0')}`;
        if (targetMonthEnd < minDate) {
          return;
        }
      }

      setSelectedMonth(targetMonth);
      setSelectedYear(targetYear);
      return;
    }

    const s = parseLocalDate(startDate);
    const e = parseLocalDate(endDate);
    if (!s || !e) return;
    const dayCount = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    s.setDate(s.getDate() - dayCount);
    e.setDate(e.getDate() - dayCount);
    const newStart = formatLocalDate(s);
    const newEnd = formatLocalDate(e);

    if (clampToBounds && minDate && newEnd < minDate) {
      return;
    }

    setStartDate(newStart);
    setEndDate(newEnd);
  }, [startDate, endDate, selectedMonth, selectedYear, clampToBounds, minDate]);

  const handleStepForward = useCallback(() => {
    if (!startDate || !endDate) {
      let targetMonth = selectedMonth;
      let targetYear = selectedYear;
      if (selectedMonth === 12) {
        targetMonth = 1;
        targetYear = selectedYear + 1;
      } else {
        targetMonth = selectedMonth + 1;
      }

      if (clampToBounds && maxDate) {
        const targetMonthStart = `${targetYear}-${String(targetMonth).padStart(2, '0')}-01`;
        if (targetMonthStart > maxDate) {
          return;
        }
      }

      setSelectedMonth(targetMonth);
      setSelectedYear(targetYear);
      return;
    }

    const s = parseLocalDate(startDate);
    const e = parseLocalDate(endDate);
    if (!s || !e) return;
    const dayCount = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    s.setDate(s.getDate() + dayCount);
    e.setDate(e.getDate() + dayCount);
    const newStart = formatLocalDate(s);
    const newEnd = formatLocalDate(e);

    if (clampToBounds && maxDate && newStart > maxDate) {
      return;
    }

    setStartDate(newStart);
    setEndDate(newEnd);
  }, [startDate, endDate, selectedMonth, selectedYear, clampToBounds, maxDate]);

  return {
    todayStr,
    minDate,
    maxDate,
    activeAcademicYear,
    isDateInAcademicYear,
    selectedYear,
    setSelectedYear,
    selectedMonth,
    setSelectedMonth,
    startDate,
    setStartDate,
    endDate,
    setEndDate,
    handleResetDate,
    daysInPeriod,
    enrichedDaysHeader,
    gregorianTitle,
    hijriTitle,
    isSingleDay,
    isFullHijriMonth,
    isHijriEnabled,
    isFullscreen,
    setIsFullscreen,
    calendarEventsVersion,
    setCalendarEventsVersion,
    stepLabels,
    currentPeriodLabel,
    currentPeriodTooltip,
    configuredDefaultView,
    isAtMinBound,
    isAtMaxBound,
    handleStepBackward,
    handleStepForward,
    handleGoToToday,
    isCurrentPeriodToday,
  };
}

export default useAttendanceDateManager;
