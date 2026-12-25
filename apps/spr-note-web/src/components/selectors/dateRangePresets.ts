import { getCurrentHijriMonthRange } from '../../utils/hijriUtils';
import { getTodayInTimezone, getSystemTimezone } from '@/constants/calendarConstants';
import { calendarSettings } from '../../utils/localStore';

export type DateRangePresetKey =
  | 'today'
  | 'yesterday'
  | 'past_week'
  | 'past_2weeks'
  | 'this_month'
  | 'full_hijri_month'
  | 'past_month'
  | 'past_3months'
  | 'all_time';

export interface DateRangePresetMeta {
  key: DateRangePresetKey;
  i18nKey: string;
  fallbackLabel: string;
  days?: number;
}

/**
 * Canonical preset catalog shared by DateRangePicker and TrendChart Default Range menus.
 */
export function getDateRangePresetCatalog(includeHijri = false, includeAllTime = false): DateRangePresetMeta[] {
  const list: DateRangePresetMeta[] = [
    { key: 'today', i18nKey: 'dateRange.today', fallbackLabel: 'Today', days: 1 },
    { key: 'yesterday', i18nKey: 'dateRange.yesterday', fallbackLabel: 'Yesterday', days: 1 },
    { key: 'past_week', i18nKey: 'dateRange.last7Days', fallbackLabel: 'Last 7 Days', days: 7 },
    { key: 'past_2weeks', i18nKey: 'dateRange.last14Days', fallbackLabel: 'Last 14 Days', days: 14 },
    { key: 'this_month', i18nKey: 'dateRange.thisMonth', fallbackLabel: 'This Month', days: 30 },
  ];
  if (includeHijri) {
    list.push({
      key: 'full_hijri_month',
      i18nKey: 'dateRange.fullHijriMonth',
      fallbackLabel: 'Full Hijri Month',
      days: 30,
    });
  }
  list.push(
    { key: 'past_month', i18nKey: 'dateRange.last1Month', fallbackLabel: 'Last 1 Month', days: 30 },
    { key: 'past_3months', i18nKey: 'dateRange.last3Months', fallbackLabel: 'Last 3 Months', days: 90 }
  );
  if (includeAllTime) {
    list.push({ key: 'all_time', i18nKey: 'dateRange.allTime', fallbackLabel: 'All Time' });
  }
  return list;
}

function formatLocalDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function resolveDateRangePresetDates(
  presetKey: DateRangePresetKey,
  options?: { timeZone?: string; minDate?: string; maxDate?: string }
): { start: string; end: string } {
  const tz = options?.timeZone || (calendarSettings?.getTimezone?.() ?? getSystemTimezone());
  const todayStr = getTodayInTimezone(tz);
  const [yStr, mStr, dStr] = todayStr.split('-');
  const baseYear = parseInt(yStr, 10);
  const baseMonth = parseInt(mStr, 10) - 1;
  const baseDay = parseInt(dStr, 10);
  const todayDate = new Date(baseYear, baseMonth, baseDay, 12, 0, 0);

  let start = '';
  let end = '';

  if (presetKey === 'today') {
    start = todayStr;
    end = todayStr;
  } else if (presetKey === 'yesterday') {
    const yest = new Date(todayDate);
    yest.setDate(yest.getDate() - 1);
    start = formatLocalDate(yest);
    end = start;
  } else if (presetKey === 'past_week') {
    const ago = new Date(todayDate);
    ago.setDate(ago.getDate() - 6);
    start = formatLocalDate(ago);
    end = todayStr;
  } else if (presetKey === 'past_2weeks') {
    const ago = new Date(todayDate);
    ago.setDate(ago.getDate() - 13);
    start = formatLocalDate(ago);
    end = todayStr;
  } else if (presetKey === 'this_month') {
    start = formatLocalDate(new Date(baseYear, baseMonth, 1, 12, 0, 0));
    end = formatLocalDate(new Date(baseYear, baseMonth + 1, 0, 12, 0, 0));
  } else if (presetKey === 'full_hijri_month') {
    const hijriRange = getCurrentHijriMonthRange(todayDate);
    start = hijriRange.start;
    end = hijriRange.end;
  } else if (presetKey === 'past_month') {
    const ago = new Date(todayDate);
    ago.setDate(ago.getDate() - 29);
    start = formatLocalDate(ago);
    end = todayStr;
  } else if (presetKey === 'past_3months') {
    const ago = new Date(todayDate);
    ago.setDate(ago.getDate() - 89);
    start = formatLocalDate(ago);
    end = todayStr;
  } else if (presetKey === 'all_time') {
    return { start: options?.minDate || '', end: options?.maxDate || '' };
  }

  const minDate = options?.minDate || '';
  const maxDate = options?.maxDate || '';
  if (start && minDate && start < minDate) start = minDate;
  if (end && maxDate && end > maxDate) end = maxDate;
  if (start && maxDate && start > maxDate) start = maxDate;
  if (end && minDate && end < minDate) end = minDate;

  return { start, end };
}
