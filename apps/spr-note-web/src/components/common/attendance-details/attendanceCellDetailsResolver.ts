import type { DayHeaderItem, AttendanceRowItem } from '../AttendanceTable';
import { calculateLateDelayMinutes } from '@/utils/attendanceTimingEngine';

export type CanonicalCellStatus =
  | 'PRESENT'
  | 'LATE'
  | 'ABSENT'
  | 'ON_LEAVE'
  | 'HOLIDAY'
  | 'NOT_APPLICABLE'
  | 'UNMARKED';

export interface AttendanceCellDetailsResult {
  dateStr: string;
  normalizedStatus: CanonicalCellStatus;
  inTime: string | null;
  outTime: string | null;
  scheduledStartTime: string;
  scheduledEndTime: string;
  lateMinutes: number;
  source: string | null;
  remarks: string;
  holidayTitle: string;
  isHolidayOrWeekend: boolean;
  consecutivePresentDays: number;
  previousPresentStreakDays: number;
  consecutiveLeaveDays: number;
  consecutiveAbsentDays: number;
  totalPresentDays: number;
  totalLateDays: number;
  totalAbsentDays: number;
  totalLeaveDays: number;
  attendanceRate: number;
}

export interface ResolveAttendanceCellDetailsParams {
  row: AttendanceRowItem;
  dateStr: string;
  daysHeader: DayHeaderItem[];
  dayHeader?: DayHeaderItem | null;
  scheduledStartTime?: string;
  scheduledEndTime?: string;
}

export function normalizeAttendanceStatusCode(
  rawStatus: unknown,
  isHolidayOrWeekend = false
): CanonicalCellStatus {
  if (isHolidayOrWeekend) return 'HOLIDAY';
  const code = String(rawStatus || '').trim().toUpperCase();
  if (code === 'PRESENT') return 'PRESENT';
  if (code === 'LATE') return 'LATE';
  if (code === 'ABSENT') return 'ABSENT';
  if (code === 'ON_LEAVE' || code === 'LEAVE') return 'ON_LEAVE';
  if (code === 'HOLIDAY' || code === 'WEEKEND') return 'HOLIDAY';
  if (code === 'NOT_APPLICABLE' || code === 'N/A') return 'NOT_APPLICABLE';
  return 'UNMARKED';
}

function readStatusEntry(row: AttendanceRowItem, dateStr: string, dayNum?: number | string): any {
  const daily = row.daily_statuses || row.records || {};
  if (daily[dateStr] !== undefined) return daily[dateStr];
  if (dayNum !== undefined && daily[dayNum] !== undefined) return daily[dayNum];
  return undefined;
}

/**
 * Single Source of Truth domain resolver for a clicked Attendance Matrix cell.
 * Deterministically computes timing delay, consecutive presence/leave/absent streaks,
 * and period roll-up metrics up to `dateStr`.
 */
export function resolveAttendanceCellDetails({
  row,
  dateStr,
  daysHeader,
  dayHeader,
  scheduledStartTime = '',
  scheduledEndTime = '',
}: ResolveAttendanceCellDetailsParams): AttendanceCellDetailsResult {
  const resolvedHeader =
    dayHeader || daysHeader.find((d) => d.date === dateStr) || null;
  const isHolidayOrWeekend = Boolean(
    resolvedHeader?.is_holiday || resolvedHeader?.is_weekend || resolvedHeader?.is_disabled
  );

  const rawEntry = readStatusEntry(row, dateStr, resolvedHeader?.day);
  const rawStatus = typeof rawEntry === 'object' ? rawEntry?.status : rawEntry;
  const cellMetaRec = row.cell_meta?.[dateStr]?.record;
  const cellTiming = row.cell_meta?.[dateStr]?.timingState;

  const normalizedStatus = normalizeAttendanceStatusCode(rawStatus, isHolidayOrWeekend);

  const inTime: string | null =
    (typeof rawEntry === 'object' ? rawEntry?.in_time : null) ||
    cellMetaRec?.in_time ||
    null;
  const outTime: string | null =
    (typeof rawEntry === 'object' ? rawEntry?.out_time : null) ||
    cellMetaRec?.out_time ||
    null;
  const effectiveStart =
    scheduledStartTime ||
    (row.start_time ? String(row.start_time) : '');
  const effectiveEnd =
    scheduledEndTime ||
    (row.end_time ? String(row.end_time) : '');

  const explicitLate =
    typeof rawEntry === 'object' && rawEntry?.late_minutes !== undefined
      ? Number(rawEntry.late_minutes) || 0
      : Number(cellTiming?.lateMinutes) || 0;
  const computedLate =
    normalizedStatus === 'LATE' && effectiveStart && inTime
      ? calculateLateDelayMinutes(effectiveStart, inTime)
      : 0;
  const lateMinutes = explicitLate > 0 ? explicitLate : computedLate;

  const source: string | null =
    (typeof rawEntry === 'object' && rawEntry?.source ? String(rawEntry.source) : null);
  const remarks: string =
    (typeof rawEntry === 'object' && rawEntry?.remarks ? String(rawEntry.remarks) : '') ||
    (cellMetaRec?.remarks ? String(cellMetaRec.remarks) : '');
  const holidayTitle: string =
    resolvedHeader?.holiday_title ||
    resolvedHeader?.event_title ||
    resolvedHeader?.calendar_event?.title ||
    '';

  // Chronological headers up to target date for deterministic continuity streaks
  const orderedUpToTarget = daysHeader
    .filter((d) => Boolean(d.date) && String(d.date) <= dateStr)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));

  const statusesUpToTarget = orderedUpToTarget.map((dh) => {
    const dKey = String(dh.date);
    const entry = readStatusEntry(row, dKey, dh.day);
    const raw = typeof entry === 'object' ? entry?.status : entry;
    const isOff = Boolean(dh.is_holiday || dh.is_weekend || dh.is_disabled);
    return normalizeAttendanceStatusCode(raw, isOff);
  });

  const countStreakBackward = (
    targetStatuses: CanonicalCellStatus[],
    startIdx: number
  ): number => {
    let count = 0;
    for (let i = startIdx; i >= 0; i -= 1) {
      const st = targetStatuses[i];
      const orig = statusesUpToTarget[i];
      if (orig === 'HOLIDAY' || orig === 'NOT_APPLICABLE') {
        // Scheduled non-working holidays/weekends bridge active streaks without breaking them
        continue;
      }
      if (targetStatuses.includes(orig)) {
        count += 1;
      } else {
        break;
      }
    }
    return count;
  };

  const lastIdx = statusesUpToTarget.length - 1;
  const presentSet: CanonicalCellStatus[] = ['PRESENT', 'LATE'];
  const leaveSet: CanonicalCellStatus[] = ['ON_LEAVE'];
  const absentSet: CanonicalCellStatus[] = ['ABSENT'];

  const consecutivePresentDays =
    lastIdx >= 0 && presentSet.includes(normalizedStatus)
      ? countStreakBackward(presentSet, lastIdx)
      : 0;

  let previousPresentStreakDays = 0;
  if (consecutivePresentDays === 0 && lastIdx > 0) {
    // Look at the working day immediately before this date
    for (let i = lastIdx - 1; i >= 0; i -= 1) {
      const st = statusesUpToTarget[i];
      if (st === 'HOLIDAY' || st === 'NOT_APPLICABLE') continue;
      if (presentSet.includes(st)) {
        previousPresentStreakDays = countStreakBackward(presentSet, i);
      }
      break;
    }
  }

  const consecutiveLeaveDays =
    lastIdx >= 0 && leaveSet.includes(normalizedStatus)
      ? countStreakBackward(leaveSet, lastIdx)
      : 0;

  const consecutiveAbsentDays =
    lastIdx >= 0 && absentSet.includes(normalizedStatus)
      ? countStreakBackward(absentSet, lastIdx)
      : 0;

  // Period Totals (Single Source of Truth from row.totals or direct scan)
  const totals = row.totals || {};
  let totalPresentDays = Number(totals.present ?? totals.present_count ?? 0);
  let totalLateDays = Number(totals.late ?? totals.late_count ?? 0);
  let totalAbsentDays = Number(totals.absent ?? totals.absent_count ?? 0);
  let totalLeaveDays = Number(totals.on_leave ?? totals.leave ?? totals.leave_count ?? 0);

  if (totals.present === undefined && totals.present_count === undefined) {
    totalPresentDays = 0;
    totalLateDays = 0;
    totalAbsentDays = 0;
    totalLeaveDays = 0;
    const dailyMap = row.daily_statuses || row.records || {};
    Object.values(dailyMap).forEach((val) => {
      const st = normalizeAttendanceStatusCode(typeof val === 'object' ? val?.status : val);
      if (st === 'PRESENT') totalPresentDays += 1;
      else if (st === 'LATE') totalLateDays += 1;
      else if (st === 'ABSENT') totalAbsentDays += 1;
      else if (st === 'ON_LEAVE') totalLeaveDays += 1;
    });
  }

  const totalMarked = totalPresentDays + totalLateDays + totalAbsentDays + totalLeaveDays;
  const attendanceRate =
    totals.attendance_rate !== undefined
      ? Number(totals.attendance_rate)
      : totalMarked > 0
      ? Math.round(((totalPresentDays + totalLateDays) / totalMarked) * 100)
      : 0;

  return {
    dateStr,
    normalizedStatus,
    inTime,
    outTime,
    scheduledStartTime: effectiveStart,
    scheduledEndTime: effectiveEnd,
    lateMinutes,
    source,
    remarks,
    holidayTitle,
    isHolidayOrWeekend,
    consecutivePresentDays,
    previousPresentStreakDays,
    consecutiveLeaveDays,
    consecutiveAbsentDays,
    totalPresentDays,
    totalLateDays,
    totalAbsentDays,
    totalLeaveDays,
    attendanceRate,
  };
}
