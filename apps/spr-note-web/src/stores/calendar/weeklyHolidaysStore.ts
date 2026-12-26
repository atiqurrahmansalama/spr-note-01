/**
 * SPR Note — Institutional Weekly Holidays & Weekend Configuration Store
 */

import { readJSON, writeJSON } from "../coreStore";
import { calendarEventKindsStore } from "./eventTaxonomiesStore";
import { masterCalendarStore } from "./masterCalendarStore";
import { calendarSettings } from "./settingsStore";
import type {
  CalendarEventRecord,
  WeekdayOption,
  WeekendPreset,
  WeeklyHolidaysConfig,
} from "./types";

export const WEEKDAY_OPTIONS: WeekdayOption[] = [
  { code: "SATURDAY", label: "Saturday", short: "Sat" },
  { code: "SUNDAY", label: "Sunday", short: "Sun" },
  { code: "MONDAY", label: "Monday", short: "Mon" },
  { code: "TUESDAY", label: "Tuesday", short: "Tue" },
  { code: "WEDNESDAY", label: "Wednesday", short: "Wed" },
  { code: "THURSDAY", label: "Thursday", short: "Thu" },
  { code: "FRIDAY", label: "Friday", short: "Fri" },
];

export const WEEKEND_PRESETS: WeekendPreset[] = [
  { id: "fri", label: "Friday Only", days: ["FRIDAY"] },
  { id: "thu_fri", label: "Thursday & Friday", days: ["THURSDAY", "FRIDAY"] },
  { id: "fri_sat", label: "Friday & Saturday", days: ["FRIDAY", "SATURDAY"] },
  { id: "sun", label: "Sunday Only", days: ["SUNDAY"] },
  { id: "sat_sun", label: "Saturday & Sunday", days: ["SATURDAY", "SUNDAY"] },
];

export const DEFAULT_WEEKLY_HOLIDAYS_CONFIG: WeeklyHolidaysConfig = {
  weekendDays: ["FRIDAY"],
  title: "Weekly Institutional Holiday",
  description: "Official weekly institutional recess and holiday",
  affectsTimetable: true,
  affectsAttendance: true,
};

export const weeklyHolidaysStore = {
  getHolidays: (tenantId?: string | null): WeeklyHolidaysConfig => {
    const key = `spr_weekly_holidays_${tenantId || "default"}`;
    const stored = readJSON<Partial<WeeklyHolidaysConfig> | null>(key, null);
    if (!stored || typeof stored !== "object") {
      return DEFAULT_WEEKLY_HOLIDAYS_CONFIG;
    }
    return {
      ...DEFAULT_WEEKLY_HOLIDAYS_CONFIG,
      ...stored,
      weekendDays:
        Array.isArray(stored.weekendDays) && stored.weekendDays.length > 0
          ? stored.weekendDays
          : DEFAULT_WEEKLY_HOLIDAYS_CONFIG.weekendDays,
    };
  },
  saveHolidays: (
    tenantId: string | null | undefined,
    config: Partial<WeeklyHolidaysConfig>
  ): WeeklyHolidaysConfig => {
    const key = `spr_weekly_holidays_${tenantId || "default"}`;
    const payload: WeeklyHolidaysConfig = {
      ...DEFAULT_WEEKLY_HOLIDAYS_CONFIG,
      ...config,
      updatedAt: new Date().toISOString(),
    };
    writeJSON(key, payload);

    syncWeeklyHolidayEvents(tenantId, payload);

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("spr_weekly_holidays_updated", { detail: payload }));
    }
    return payload;
  },
  isWeekendDay: (tenantId: string | null | undefined, dayCodeOrName?: string | null): boolean => {
    if (!dayCodeOrName) return false;
    const config = weeklyHolidaysStore.getHolidays(tenantId);
    const code = String(dayCodeOrName).toUpperCase().trim();
    return (config.weekendDays || []).some(
      (d) =>
        d.toUpperCase() === code ||
        code.startsWith(d.toUpperCase().slice(0, 3)) ||
        d.toUpperCase().startsWith(code.slice(0, 3))
    );
  },
  getWorkingDays: (tenantId?: string | null): WeekdayOption[] => {
    const config = weeklyHolidaysStore.getHolidays(tenantId);
    const weekendDays = (config.weekendDays || []).map((d) => String(d).toUpperCase().trim());
    return WEEKDAY_OPTIONS.filter((w) => {
      const fullCode = w.code.toUpperCase();
      const shortCode = w.short.toUpperCase();
      return !weekendDays.some(
        (wd) =>
          wd === fullCode || wd.startsWith(shortCode) || fullCode.startsWith(wd.slice(0, 3))
      );
    });
  },
  getWorkingDayCodes: (tenantId?: string | null, useShort = true): string[] => {
    const working = weeklyHolidaysStore.getWorkingDays(tenantId);
    return working.map((w) => (useShort ? w.short.toUpperCase() : w.code));
  },
  getOrderedWeekdays: (_tenantId?: string | null): WeekdayOption[] => {
    const firstDayStr = (calendarSettings.getFirstDay() || "Saturday").toUpperCase().trim();
    const startIndex = WEEKDAY_OPTIONS.findIndex(
      (w) =>
        w.label.toUpperCase() === firstDayStr ||
        w.code === firstDayStr ||
        w.short.toUpperCase() === firstDayStr.slice(0, 3)
    );
    if (startIndex <= 0) return [...WEEKDAY_OPTIONS];
    return [...WEEKDAY_OPTIONS.slice(startIndex), ...WEEKDAY_OPTIONS.slice(0, startIndex)];
  },
  normalizeDayCode: (dayCodeOrName?: string | null): string => {
    if (!dayCodeOrName) return "";
    const str = String(dayCodeOrName).toUpperCase().trim();
    const found = WEEKDAY_OPTIONS.find(
      (w) =>
        w.code === str ||
        w.short.toUpperCase() === str ||
        w.label.toUpperCase() === str ||
        str.startsWith(w.short.toUpperCase())
    );
    return found ? found.short.toUpperCase() : str.slice(0, 3);
  },
  formatScheduleDaysSummary: (
    scheduleDays: string[] = [],
    scheduleType = "FULL_WEEK",
    tenantId: string | null = null
  ): string => {
    if (scheduleType !== "SPLIT_DAYS") {
      const workingDays = weeklyHolidaysStore.getWorkingDays(tenantId);
      return `Full Week (${workingDays.length} Days)`;
    }
    if (!Array.isArray(scheduleDays) || scheduleDays.length === 0) {
      return "Split Days";
    }
    const shortNames = scheduleDays.map((d) => {
      const normalized = weeklyHolidaysStore.normalizeDayCode(d);
      const found = WEEKDAY_OPTIONS.find((w) => w.short.toUpperCase() === normalized);
      return found ? found.short : normalized;
    });
    return `Split: ${shortNames.join(", ")}`;
  },
};

/**
 * Returns true when a title/description still matches the system auto-generated weekly holiday text.
 */
export const isAutoWeeklyHolidayTitle = (title?: string | null): boolean => {
  const normalized = String(title || "").trim();
  return !normalized || /^Weekly Holiday\s*\(.*\)$/i.test(normalized);
};

export const isAutoWeeklyHolidayDescription = (description?: string | null): boolean => {
  const normalized = String(description || "").trim();
  return !normalized || /^Official recurring weekly holiday on .+ with automatic attendance excuse\.?$/i.test(normalized);
};

/**
 * Synchronizes weekly holiday recurring events directly into the Master Event Calendar
 * while preserving any user-customized fields (title, color, description, dates, priority, etc.).
 */
export const syncWeeklyHolidayEvents = (
  tenantId: string | null | undefined,
  holidayConfig: WeeklyHolidaysConfig | null | undefined
) => {
  const allEvents = masterCalendarStore.getEvents(tenantId);
  const targetTenant = tenantId || "default";
  const syncEventId = `weekly_holidays_sync_${targetTenant}`;

  const existingWeekly =
    allEvents.find((e) => e.clientUid === syncEventId || e.id === syncEventId) ||
    allEvents.find((e) => e.isWeeklyHolidayEvent) ||
    null;

  const remaining = allEvents.filter(
    (e) => !e.isWeeklyHolidayEvent && e.id !== syncEventId && e.clientUid !== syncEventId
  );

  if (
    holidayConfig &&
    holidayConfig.affectsAttendance &&
    Array.isArray(holidayConfig.weekendDays) &&
    holidayConfig.weekendDays.length > 0
  ) {
    const dayMap: Record<string, number> = {
      SUNDAY: 0,
      MONDAY: 1,
      TUESDAY: 2,
      WEDNESDAY: 3,
      THURSDAY: 4,
      FRIDAY: 5,
      SATURDAY: 6,
    };

    const dayNumbers = holidayConfig.weekendDays
      .map((code) => {
        const c = String(code).toUpperCase().trim();
        return dayMap[c] !== undefined ? dayMap[c] : null;
      })
      .filter((n): n is number => n !== null);

    const dayLabels = holidayConfig.weekendDays
      .map((code) => WEEKDAY_OPTIONS.find((w) => w.code === code)?.label || code)
      .join(", ");

    const holidayKind = calendarEventKindsStore
      .getKinds(tenantId)
      .find((k) => k.value === "HOLIDAY" || k.id === "HOLIDAY");
    const defaultHolidayColor = holidayKind?.color || "radicchio";

    const nextTitle =
      existingWeekly && !isAutoWeeklyHolidayTitle(existingWeekly.title)
        ? existingWeekly.title
        : `Weekly Holiday (${dayLabels})`;
    const nextDescription =
      existingWeekly && !isAutoWeeklyHolidayDescription(existingWeekly.description)
        ? existingWeekly.description
        : `Official recurring weekly holiday on ${dayLabels} with automatic attendance excuse.`;

    const syncedEvent: CalendarEventRecord = {
      ...(existingWeekly || {}),
      id: existingWeekly?.id || syncEventId,
      clientUid: existingWeekly?.clientUid || syncEventId,
      title: nextTitle,
      category: existingWeekly?.category || "HOLIDAY",
      color: existingWeekly?.color || defaultHolidayColor,
      audience: existingWeekly?.audience || "ALL",
      startDate: existingWeekly?.startDate || `${new Date().getFullYear()}-01-01`,
      isFullDay: existingWeekly?.isFullDay !== undefined ? existingWeekly.isFullDay : true,
      repeats: true,
      frequency: existingWeekly?.frequency || "WEEKLY",
      repeatDays: dayNumbers,
      until: existingWeekly?.until || "ONGOING",
      untilDate: existingWeekly?.untilDate,
      endDate: existingWeekly?.endDate,
      priorityRank: existingWeekly?.priorityRank ?? 2,
      impacts:
        Array.isArray(existingWeekly?.impacts) && existingWeekly.impacts.length > 0
          ? existingWeekly.impacts
          : ["ALL"],
      description: nextDescription,
      isWeeklyHolidayEvent: true,
      auto_excuse: true,
      pending_sync: existingWeekly?.server_synced ? false : true,
      server_synced: Boolean(existingWeekly?.server_synced),
      createdAt: existingWeekly?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const updated = [syncedEvent, ...remaining];
    masterCalendarStore.saveEvents(tenantId, updated);
    return syncedEvent;
  }

  masterCalendarStore.saveEvents(tenantId, remaining);
  return null;
};
