/**
 * Exam Schedules & Routine Matrix Shared Utilities
 * Timezone-safe date parsing/formatting, shift duration calculators, and presets.
 */

export const DAY_NAMES: readonly string[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const MONTH_NAMES: readonly string[] = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const WEEKDAY_CODE_TO_INDEX: Record<string, number> = {
  SUNDAY: 0,
  MONDAY: 1,
  TUESDAY: 2,
  WEDNESDAY: 3,
  THURSDAY: 4,
  FRIDAY: 5,
  SATURDAY: 6,
};

export interface ShiftPreset {
  name: string;
  startTime: string;
  endTime: string;
}

/**
 * Parses a YYYY-MM-DD string strictly in local calendar time (avoids UTC off-by-one shifts).
 */
export const parseLocalDate = (dateStr?: string | null): Date | null => {
  if (!dateStr) return null;
  const match = String(dateStr).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    const d = new Date(year, month, day);
    return isNaN(d.getTime()) ? null : d;
  }
  const fallback = new Date(String(dateStr));
  return isNaN(fallback.getTime()) ? null : fallback;
};

/**
 * Formats a local Date instance back into YYYY-MM-DD without UTC conversion drift.
 */
export const formatLocalIsoDate = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

/**
 * Generates an array of YYYY-MM-DD strings between two dates (inclusive, timezone-safe).
 */
export const generateDateRange = (startDateStr?: string | null, endDateStr?: string | null): string[] => {
  const start = parseLocalDate(startDateStr);
  const end = parseLocalDate(endDateStr);
  if (!start || !end || start > end) return [];

  const dates: string[] = [];
  const current = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const hardLimit = 180; // Defensive cap against accidental multi-year spans
  while (current <= end && dates.length < hardLimit) {
    dates.push(formatLocalIsoDate(current));
    current.setDate(current.getDate() + 1);
  }
  return dates;
};

/**
 * Counts inclusive days between two YYYY-MM-DD strings (0 if invalid or reversed).
 */
export const countDateSpanDays = (startDateStr?: string | null, endDateStr?: string | null): number => {
  const start = parseLocalDate(startDateStr);
  const end = parseLocalDate(endDateStr);
  if (!start || !end || start > end) return 0;
  const msPerDay = 86_400_000;
  return Math.round((end.getTime() - start.getTime()) / msPerDay) + 1;
};

/**
 * Converts weekday code array (e.g. ["FRIDAY", "SATURDAY"]) to JS getDay() indexes (0-6).
 */
export const resolveWeekendDayIndexes = (weekendCodes?: string[] | null): number[] => {
  if (!Array.isArray(weekendCodes)) return [];
  return Array.from(
    new Set(
      weekendCodes
        .map((c) => WEEKDAY_CODE_TO_INDEX[String(c || '').trim().toUpperCase()])
        .filter((idx) => typeof idx === 'number')
    )
  );
};

/**
 * Format date string (YYYY-MM-DD) into readable day & date label (e.g. "Mon, 12 Oct 2026")
 */
export const formatDateLabel = (dateStr?: string | null): string => {
  if (!dateStr) return 'TBD';
  const d = parseLocalDate(dateStr);
  if (!d) return String(dateStr);
  const dayName = DAY_NAMES[d.getDay()];
  const monthName = MONTH_NAMES[d.getMonth()];
  return `${dayName}, ${d.getDate()} ${monthName} ${d.getFullYear()}`;
};

/**
 * Format date string into short day & date label (e.g. "Mon, 12 Oct")
 */
export const formatShortDateLabel = (dateStr?: string | null): string => {
  if (!dateStr) return 'TBD';
  const d = parseLocalDate(dateStr);
  if (!d) return String(dateStr);
  return `${DAY_NAMES[d.getDay()]}, ${d.getDate()} ${MONTH_NAMES[d.getMonth()]}`;
};

/**
 * Clean leading zeros from time strings (e.g. "09:00 AM" -> "9:00 AM")
 */
export const formatCleanTime = (t?: string | null): string => {
  if (!t) return '';
  return t.replace(/^0(\d:)/, '$1');
};

/**
 * Format a time range cleanly (e.g. "9:00 AM – 11:00 AM")
 */
export const formatCleanRange = (start?: string | null, end?: string | null): string => {
  if (!start || !end) return '';
  return `${formatCleanTime(start)} - ${formatCleanTime(end)}`;
};

/**
 * Parses 12h ("09:30 AM") or 24h ("14:30") time strings into minutes since midnight.
 */
export const parseTimeToMinutes = (timeStr?: string | null): number | null => {
  if (!timeStr) return null;
  const cleaned = String(timeStr).trim().toUpperCase();
  const match12 = cleaned.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if (match12) {
    let h = Number(match12[1]);
    const m = Number(match12[2]);
    if (h === 12) h = 0;
    if (match12[3] === 'PM') h += 12;
    return h * 60 + m;
  }
  const match24 = cleaned.match(/^(\d{1,2}):(\d{2})/);
  if (match24) {
    return Number(match24[1]) * 60 + Number(match24[2]);
  }
  return null;
};

/**
 * Returns shift duration in minutes (negative/zero indicates invalid end <= start).
 */
export const getShiftDurationMinutes = (
  start?: string | null,
  end?: string | null
): number | null => {
  const s = parseTimeToMinutes(start);
  const e = parseTimeToMinutes(end);
  if (s === null || e === null) return null;
  return e - s;
};

/**
 * Prunes stale schedule day entries outside [startDate, endDate] and clamps
 * shift counts so removed shifts or shortened date spans never leave orphan metadata.
 */
export const pruneScheduleDays = <
  T extends { date: string; type: string; shiftCount?: number }
>(
  days: T[] | undefined | null,
  startDate?: string | null,
  endDate?: string | null,
  maxShiftCount: number = 1
): T[] => {
  if (!Array.isArray(days) || days.length === 0) return [];
  const validRange =
    startDate && endDate ? new Set(generateDateRange(startDate, endDate)) : null;
  const maxShifts = Math.max(1, maxShiftCount);

  return days
    .filter((d) => {
      if (!d || !d.date) return false;
      if (validRange && validRange.size > 0 && !validRange.has(d.date)) return false;
      return true;
    })
    .map((d) => {
      const isGap = d.type === 'PREPARATION_GAP' || d.type === 'EXAM_BREAK';
      if (isGap) {
        return { ...d, shiftCount: 0 };
      }
      const nextCount =
        typeof d.shiftCount === 'number'
          ? Math.max(1, Math.min(d.shiftCount, maxShifts))
          : 1;
      return { ...d, shiftCount: nextCount };
    });
};

/**
 * Standard shift presets for default creation and fallback
 */
export const DEFAULT_SHIFT_PRESETS: ShiftPreset[] = [
  { name: 'Shift 1', startTime: '09:00 AM', endTime: '11:00 AM' },
  { name: 'Shift 2', startTime: '11:30 AM', endTime: '01:30 PM' },
  { name: 'Shift 3', startTime: '02:00 PM', endTime: '04:00 PM' },
  { name: 'Shift 4', startTime: '04:30 PM', endTime: '06:30 PM' },
  { name: 'Shift 5', startTime: '07:00 PM', endTime: '09:00 PM' },
  { name: 'Shift 6', startTime: '09:30 PM', endTime: '11:30 PM' },
];
