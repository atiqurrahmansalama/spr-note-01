import { getCurrentHijriMonthRange } from './hijriUtils';
import { getTodayInTimezone, getSystemTimezone } from '@/constants/calendarConstants';

export type AttendanceDateRangeViewKey =
  | 'full_month'
  | 'this_month'
  | 'past_week'
  | 'past_2weeks'
  | 'today'
  | 'full_hijri_month'
  | 'past_month'
  | 'past_3months';

export interface AttendanceDateRangePresetOption {
  key: AttendanceDateRangeViewKey;
  labelKey: string;
  defaultLabel: string;
  descKey: string;
  defaultDesc: string;
  stepperLabelKey: string;
  defaultStepperLabel: string;
}

export const ATTENDANCE_DATE_RANGE_PRESETS: AttendanceDateRangePresetOption[] = [
  {
    key: 'full_month',
    labelKey: 'dateRangePresetFullMonth',
    defaultLabel: 'Full Month',
    descKey: 'dateRangePresetFullMonthDesc',
    defaultDesc: 'Displays every day of the active Gregorian calendar month.',
    stepperLabelKey: 'periodThisMonth',
    defaultStepperLabel: 'This Month',
  },
  {
    key: 'this_month',
    labelKey: 'dateRangePresetThisMonth',
    defaultLabel: 'Month to Date',
    descKey: 'dateRangePresetThisMonthDesc',
    defaultDesc: 'Shows from the 1st of the active month up to today.',
    stepperLabelKey: 'periodThisMonth',
    defaultStepperLabel: 'This Month',
  },
  {
    key: 'past_week',
    labelKey: 'dateRangePresetLast7Days',
    defaultLabel: 'Last 7 Days (Weekly)',
    descKey: 'dateRangePresetLast7DaysDesc',
    defaultDesc: 'Focused 7-day rolling weekly register ending today.',
    stepperLabelKey: 'periodThisWeek',
    defaultStepperLabel: 'This Week',
  },
  {
    key: 'past_2weeks',
    labelKey: 'dateRangePresetLast14Days',
    defaultLabel: 'Last 14 Days (Bi-Weekly)',
    descKey: 'dateRangePresetLast14DaysDesc',
    defaultDesc: 'Rolling two-week attendance window ending today.',
    stepperLabelKey: 'periodTwoWeeks',
    defaultStepperLabel: '2 Weeks',
  },
  {
    key: 'today',
    labelKey: 'dateRangePresetToday',
    defaultLabel: 'Today Only (Daily)',
    descKey: 'dateRangePresetTodayDesc',
    defaultDesc: 'Single-day daily roll-call sheet focused on today.',
    stepperLabelKey: 'periodToday',
    defaultStepperLabel: 'Today',
  },
  {
    key: 'full_hijri_month',
    labelKey: 'dateRangePresetHijriMonth',
    defaultLabel: 'Full Hijri Month',
    descKey: 'dateRangePresetHijriMonthDesc',
    defaultDesc: 'Spans the complete active Islamic Hijri lunar month.',
    stepperLabelKey: 'periodHijriMonth',
    defaultStepperLabel: 'Hijri Month',
  },
  {
    key: 'past_month',
    labelKey: 'dateRangePresetLast30Days',
    defaultLabel: 'Last 30 Days',
    descKey: 'dateRangePresetLast30DaysDesc',
    defaultDesc: 'Rolling 30-day window ending on today.',
    stepperLabelKey: 'periodThirtyDays',
    defaultStepperLabel: '30 Days',
  },
];

export function parseAttendanceLocalDate(dateStr?: string | null): Date | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
}

export function formatAttendanceLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getDaySpanInclusive(startDate: string, endDate: string): number {
  const s = parseAttendanceLocalDate(startDate);
  const e = parseAttendanceLocalDate(endDate);
  if (!s || !e) return 0;
  return Math.max(1, Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1);
}

export function isFullGregorianCalendarMonth(startDate: string, endDate: string): boolean {
  const s = parseAttendanceLocalDate(startDate);
  const e = parseAttendanceLocalDate(endDate);
  if (!s || !e) return false;
  if (s.getFullYear() !== e.getFullYear() || s.getMonth() !== e.getMonth()) return false;
  const lastDay = new Date(s.getFullYear(), s.getMonth() + 1, 0).getDate();
  return s.getDate() === 1 && e.getDate() === lastDay;
}

export interface ResolvedDateRangeResult {
  startDate: string;
  endDate: string;
  year: number;
  month: number;
}

/**
 * Resolves a named preset ('full_month', 'past_week', 'today', etc.) into concrete
 * YYYY-MM-DD bounds clamped to active academic year limits when non-admin.
 */
export function resolveDateRangePreset(
  presetKey: string | undefined | null,
  options: {
    timeZone?: string;
    minDate?: string;
    maxDate?: string;
    isAdmin?: boolean;
    enforceBounds?: boolean;
    todayObj?: Date;
  } = {}
): ResolvedDateRangeResult {
  const {
    timeZone = getSystemTimezone(),
    minDate = '',
    maxDate = '',
    isAdmin = false,
    enforceBounds = false,
    todayObj = new Date(),
  } = options;

  const clampToBounds = !isAdmin || Boolean(enforceBounds);
  const rawTodayStr = getTodayInTimezone(timeZone) || formatAttendanceLocalDate(todayObj);
  let anchorStr = rawTodayStr;
  if (clampToBounds && minDate && anchorStr < minDate) anchorStr = minDate;
  if (clampToBounds && maxDate && anchorStr > maxDate) anchorStr = maxDate;

  const baseDate = parseAttendanceLocalDate(anchorStr) || new Date(todayObj);
  const baseYear = baseDate.getFullYear();
  const baseMonth = baseDate.getMonth() + 1;

  const key = (presetKey || 'full_month').toLowerCase();

  let clampedYear = baseYear;
  let clampedMonth = baseMonth;
  if (clampToBounds && minDate) {
    const [minY, minM] = minDate.split('-').map(Number);
    if (clampedYear < minY || (clampedYear === minY && clampedMonth < minM)) {
      clampedYear = minY;
      clampedMonth = minM;
    }
  }
  if (clampToBounds && maxDate) {
    const [maxY, maxM] = maxDate.split('-').map(Number);
    if (clampedYear > maxY || (clampedYear === maxY && clampedMonth > maxM)) {
      clampedYear = maxY;
      clampedMonth = maxM;
    }
  }

  if (!key || key === 'full_month' || key === 'all_time') {
    return { startDate: '', endDate: '', year: clampedYear, month: clampedMonth };
  }

  let start = '';
  let end = '';

  if (key === 'today') {
    start = anchorStr;
    end = anchorStr;
  } else if (key === 'yesterday') {
    const yest = new Date(baseDate);
    yest.setDate(yest.getDate() - 1);
    const yestStr = formatAttendanceLocalDate(yest);
    start = yestStr;
    end = yestStr;
  } else if (key === 'past_week') {
    const d = new Date(baseDate);
    d.setDate(d.getDate() - 6);
    start = formatAttendanceLocalDate(d);
    end = anchorStr;
  } else if (key === 'past_2weeks') {
    const d = new Date(baseDate);
    d.setDate(d.getDate() - 13);
    start = formatAttendanceLocalDate(d);
    end = anchorStr;
  } else if (key === 'this_month') {
    const lastDay = new Date(baseYear, baseMonth, 0).getDate();
    start = `${baseYear}-${String(baseMonth).padStart(2, '0')}-01`;
    end = `${baseYear}-${String(baseMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  } else if (key === 'full_hijri_month') {
    const hijriRange = getCurrentHijriMonthRange(baseDate);
    start = hijriRange.start;
    end = hijriRange.end;
  } else if (key === 'past_month') {
    const d = new Date(baseDate);
    d.setDate(d.getDate() - 29);
    start = formatAttendanceLocalDate(d);
    end = anchorStr;
  } else if (key === 'past_3months') {
    const d = new Date(baseDate);
    d.setDate(d.getDate() - 89);
    start = formatAttendanceLocalDate(d);
    end = anchorStr;
  }

  if (clampToBounds) {
    if (start && minDate && start < minDate) start = minDate;
    if (end && maxDate && end > maxDate) end = maxDate;
    if (start && maxDate && start > maxDate) start = maxDate;
    if (end && minDate && end < minDate) end = minDate;
  }

  const startParsed = parseAttendanceLocalDate(start);
  return {
    startDate: start,
    endDate: end,
    year: startParsed ? startParsed.getFullYear() : clampedYear,
    month: startParsed ? startParsed.getMonth() + 1 : clampedMonth,
  };
}

export interface DetectedPeriodMetadata {
  periodMode:
    | 'full_month'
    | 'this_month'
    | 'today'
    | 'past_week'
    | 'past_2weeks'
    | 'full_hijri_month'
    | 'past_month'
    | 'past_3months'
    | 'custom';
  isFullHijriMonth: boolean;
  dayCount: number;
  currentLabelKey: string;
  defaultCurrentLabel: string;
  currentTooltipKey: string;
  defaultCurrentTooltip: string;
  prevLabelKey: string;
  defaultPrevLabel: string;
  nextLabelKey: string;
  defaultNextLabel: string;
}

/**
 * Inspects the active start/end dates and determines the semantic period mode,
 * adaptive stepper prev/next labels, and dynamic button label (Today / This Week / This Month / etc.).
 */
export function detectAttendancePeriodMetadata(
  startDate: string,
  endDate: string,
  selectedYear?: number,
  selectedMonth?: number
): DetectedPeriodMetadata {
  if (!startDate || !endDate) {
    return {
      periodMode: 'full_month',
      isFullHijriMonth: false,
      dayCount: 0,
      currentLabelKey: 'periodThisMonth',
      defaultCurrentLabel: 'This Month',
      currentTooltipKey: 'jumpToThisMonth',
      defaultCurrentTooltip: 'Jump to current month',
      prevLabelKey: 'prevMonth',
      defaultPrevLabel: 'Prev Month',
      nextLabelKey: 'nextMonth',
      defaultNextLabel: 'Next Month',
    };
  }

  const s = parseAttendanceLocalDate(startDate);
  const e = parseAttendanceLocalDate(endDate);
  if (!s || !e) {
    return {
      periodMode: 'custom',
      isFullHijriMonth: false,
      dayCount: 0,
      currentLabelKey: 'periodCurrent',
      defaultCurrentLabel: 'Current',
      currentTooltipKey: 'jumpToCurrentPeriod',
      defaultCurrentTooltip: 'Jump to current period',
      prevLabelKey: 'prevPeriod',
      defaultPrevLabel: 'Prev Period',
      nextLabelKey: 'nextPeriod',
      defaultNextLabel: 'Next Period',
    };
  }

  const dayCount = getDaySpanInclusive(startDate, endDate);

  // Check Full Hijri Month (matching either start or midpoint Hijri lunar span)
  const midTime = new Date(s.getTime() + (e.getTime() - s.getTime()) / 2);
  const hijriStart = getCurrentHijriMonthRange(s);
  const hijriMid = getCurrentHijriMonthRange(midTime);
  const isFullHijri = Boolean(
    (hijriStart && startDate === hijriStart.start && endDate === hijriStart.end) ||
      (hijriMid && startDate === hijriMid.start && endDate === hijriMid.end)
  );

  if (isFullHijri) {
    return {
      periodMode: 'full_hijri_month',
      isFullHijriMonth: true,
      dayCount,
      currentLabelKey: 'periodHijriMonth',
      defaultCurrentLabel: 'Hijri Month',
      currentTooltipKey: 'jumpToHijriMonth',
      defaultCurrentTooltip: 'Jump to current Hijri month',
      prevLabelKey: 'prevHijriMonth',
      defaultPrevLabel: 'Prev Hijri Month',
      nextLabelKey: 'nextHijriMonth',
      defaultNextLabel: 'Next Hijri Month',
    };
  }

  if (dayCount === 1) {
    return {
      periodMode: 'today',
      isFullHijriMonth: false,
      dayCount: 1,
      currentLabelKey: 'periodToday',
      defaultCurrentLabel: 'Today',
      currentTooltipKey: 'jumpToToday',
      defaultCurrentTooltip: "Jump to Today's date",
      prevLabelKey: 'prevDay',
      defaultPrevLabel: 'Prev Day',
      nextLabelKey: 'nextDay',
      defaultNextLabel: 'Next Day',
    };
  }

  if (dayCount === 7) {
    return {
      periodMode: 'past_week',
      isFullHijriMonth: false,
      dayCount: 7,
      currentLabelKey: 'periodThisWeek',
      defaultCurrentLabel: 'This Week',
      currentTooltipKey: 'jumpToThisWeek',
      defaultCurrentTooltip: 'Jump to current 7 days',
      prevLabelKey: 'prevWeek',
      defaultPrevLabel: 'Prev Week',
      nextLabelKey: 'nextWeek',
      defaultNextLabel: 'Next Week',
    };
  }

  if (dayCount === 14) {
    return {
      periodMode: 'past_2weeks',
      isFullHijriMonth: false,
      dayCount: 14,
      currentLabelKey: 'periodTwoWeeks',
      defaultCurrentLabel: '2 Weeks',
      currentTooltipKey: 'jumpToTwoWeeks',
      defaultCurrentTooltip: 'Jump to last 14 days',
      prevLabelKey: 'prevTwoWeeks',
      defaultPrevLabel: 'Prev 2 Weeks',
      nextLabelKey: 'nextTwoWeeks',
      defaultNextLabel: 'Next 2 Weeks',
    };
  }

  if (isFullGregorianCalendarMonth(startDate, endDate)) {
    return {
      periodMode: 'full_month',
      isFullHijriMonth: false,
      dayCount,
      currentLabelKey: 'periodThisMonth',
      defaultCurrentLabel: 'This Month',
      currentTooltipKey: 'jumpToThisMonth',
      defaultCurrentTooltip: 'Jump to current month',
      prevLabelKey: 'prevMonth',
      defaultPrevLabel: 'Prev Month',
      nextLabelKey: 'nextMonth',
      defaultNextLabel: 'Next Month',
    };
  }

  if (dayCount === 30) {
    return {
      periodMode: 'past_month',
      isFullHijriMonth: false,
      dayCount: 30,
      currentLabelKey: 'periodThirtyDays',
      defaultCurrentLabel: '30 Days',
      currentTooltipKey: 'jumpToThirtyDays',
      defaultCurrentTooltip: 'Jump to last 30 days',
      prevLabelKey: 'prevThirtyDays',
      defaultPrevLabel: 'Prev 30 Days',
      nextLabelKey: 'nextThirtyDays',
      defaultNextLabel: 'Next 30 Days',
    };
  }

  if (dayCount === 90) {
    return {
      periodMode: 'past_3months',
      isFullHijriMonth: false,
      dayCount: 90,
      currentLabelKey: 'periodNinetyDays',
      defaultCurrentLabel: '90 Days',
      currentTooltipKey: 'jumpToNinetyDays',
      defaultCurrentTooltip: 'Jump to last 90 days',
      prevLabelKey: 'prevNinetyDays',
      defaultPrevLabel: 'Prev 90 Days',
      nextLabelKey: 'nextNinetyDays',
      defaultNextLabel: 'Next 90 Days',
    };
  }

  // Month-to-date pattern (starts on the 1st of a month)
  const isMonthToDate = s.getDate() === 1 && s.getFullYear() === e.getFullYear() && s.getMonth() === e.getMonth();
  if (isMonthToDate) {
    return {
      periodMode: 'this_month',
      isFullHijriMonth: false,
      dayCount,
      currentLabelKey: 'periodThisMonth',
      defaultCurrentLabel: 'This Month',
      currentTooltipKey: 'jumpToThisMonth',
      defaultCurrentTooltip: 'Jump to current month',
      prevLabelKey: 'prevMonth',
      defaultPrevLabel: 'Prev Month',
      nextLabelKey: 'nextMonth',
      defaultNextLabel: 'Next Month',
    };
  }

  // Fallback for multi-day custom ranges
  void selectedYear;
  void selectedMonth;
  return {
    periodMode: 'custom',
    isFullHijriMonth: false,
    dayCount,
    currentLabelKey: 'periodCurrent',
    defaultCurrentLabel: 'Current',
    currentTooltipKey: 'jumpToCurrentPeriod',
    defaultCurrentTooltip: 'Jump to current period',
    prevLabelKey: 'prevPeriod',
    defaultPrevLabel: 'Prev Period',
    nextLabelKey: 'nextPeriod',
    defaultNextLabel: 'Next Period',
  };
}

/**
 * Computes the target date bounds when clicking the dynamic current-period button
 * so stepping back in Weekly / Daily / Hijri / Monthly view jumps back into the
 * current equivalent window without unexpectedly changing range granularity.
 */
export function computeJumpToCurrentPeriodRange(
  startDate: string,
  endDate: string,
  options: {
    defaultPreset?: string;
    timeZone?: string;
    minDate?: string;
    maxDate?: string;
    isAdmin?: boolean;
    todayObj?: Date;
  } = {}
): ResolvedDateRangeResult {
  const { defaultPreset = 'full_month', timeZone, minDate, maxDate, isAdmin, todayObj = new Date() } = options;
  const meta = detectAttendancePeriodMetadata(startDate, endDate);

  if (meta.periodMode !== 'custom') {
    return resolveDateRangePreset(meta.periodMode, {
      timeZone,
      minDate,
      maxDate,
      isAdmin,
      todayObj,
    });
  }

  // For custom N-day range, jump to ending today preserving exact day span
  if (meta.dayCount > 0) {
    const todayStr = getTodayInTimezone(timeZone || getSystemTimezone()) || formatAttendanceLocalDate(todayObj);
    const todayDate = parseAttendanceLocalDate(todayStr) || new Date(todayObj);
    const sDate = new Date(todayDate);
    sDate.setDate(sDate.getDate() - (meta.dayCount - 1));
    let start = formatAttendanceLocalDate(sDate);
    let end = todayStr;
    if (!isAdmin) {
      if (start && minDate && start < minDate) start = minDate;
      if (end && maxDate && end > maxDate) end = maxDate;
    }
    return {
      startDate: start,
      endDate: end,
      year: todayDate.getFullYear(),
      month: todayDate.getMonth() + 1,
    };
  }

  return resolveDateRangePreset(defaultPreset, { timeZone, minDate, maxDate, isAdmin, todayObj });
}
