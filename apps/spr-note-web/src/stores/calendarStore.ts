/**
 * SPR Note — Calendar & Attendance Store (TypeScript)
 * ====================================================
 * Master calendar events, recurring overrides, working schedules,
 * event types, impact scopes, weekly holidays, and attendance policies.
 */

import { KEYS, readJSON, writeJSON, readString, writeString } from "./coreStore";
import { getSystemTimezone } from "../constants/calendarConstants";

// ─── Explicit TypeScript Interfaces ─────────────────────────────────────────

export interface PriorityRankOption {
  value: number;
  label: string;
  badge: string;
  description: string;
}

export interface CalendarEventRecord {
  id: string;
  title: string;
  category: string;
  type?: string;
  rawType?: string;
  code?: string;
  workingScheduleId?: string;
  workingScheduleType?: string;
  eventTypeId?: string;
  startDate: string;
  endDate?: string;
  untilDate?: string;
  until?: string;
  startTime?: string;
  endTime?: string;
  isFullDay?: boolean;
  repeats?: boolean;
  frequency?: string;
  repeatDays?: number[];
  exceptions?: string[];
  parentEventId?: string;
  previousEventId?: string;
  isOverride?: boolean;
  priorityRank: number;
  rank?: number;
  color?: string;
  audience?: string;
  impacts?: string[];
  description?: string;
  timezone?: string;
  institution_id?: string;
  tenant_id?: string;
  clientUid?: string;
  server_synced?: boolean;
  pending_sync?: boolean;
  isWeeklyHolidayEvent?: boolean;
  auto_excuse?: boolean;
  createdAt?: string;
  updatedAt?: string;
  [key: string]: any;
}

export interface WorkingScheduleRecord {
  id: string;
  code: string;
  name: string;
  type?: string;
  color?: string;
  description?: string;
  order: number;
  is_active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CalendarTaxonomyKind {
  id: string;
  value: string;
  label: string;
  color: string;
}

export interface CalendarEventTypeRecord {
  id: string;
  code?: string;
  name: string;
  type?: string;
  color?: string;
  description?: string;
  order: number;
  is_active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface SystemImpactScopeRecord {
  id: string;
  name: string;
  code: string;
  badge: string;
  description: string;
  is_active: boolean;
  order: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface AttendanceRestrictionEntry {
  disabled: boolean;
  auto_excuse?: boolean;
  code?: string;
  eventName?: string;
  eventType?: string;
  isTypeRule?: boolean;
  [key: string]: any;
}

export type AttendanceRestrictionsMap = Record<string, AttendanceRestrictionEntry>;

export interface AttendanceTimingPolicy {
  default_mode: string;
  default_date_range_view: string;
  auto_excuse_holidays: boolean;
  auto_notify_absent: boolean;
  class_late_start_minutes: number;
  class_late_end_minutes: number;
  class_end_buffer_minutes: number;
  class_teacher_edit_window_hours: number;
  class_auto_absent_on_expiry: boolean;
  residential_late_start_minutes: number;
  residential_late_end_minutes: number;
  residential_end_buffer_minutes: number;
  residential_teacher_edit_window_hours: number;
  residential_auto_absent_on_expiry: boolean;
  staff_start_time: string;
  staff_late_start_time: string;
  staff_late_end_time: string;
  staff_end_time: string;
  staff_teacher_edit_window_hours: number;
  staff_auto_absent_on_expiry: boolean;
  admin_edit_window_days: number;
  effective_from: string;
  history_log: Array<{
    id: string;
    effective_from: string;
    effective_to: string;
    created_at: string;
    policy: Record<string, any>;
  }>;
  [key: string]: any;
}

export interface WeekdayOption {
  code: string;
  label: string;
  short: string;
}

export interface WeekendPreset {
  id: string;
  label: string;
  days: string[];
}

export interface WeeklyHolidaysConfig {
  weekendDays: string[];
  holidays?: number[];
  title: string;
  description: string;
  affectsTimetable: boolean;
  affectsAttendance: boolean;
  updatedAt?: string;
  [key: string]: any;
}

// ─── Calendar / Date-Time Settings ──────────────────────────────────────────

export const calendarSettings = {
  getTimezone: (): string => readString(KEYS.TIMEZONE, getSystemTimezone()),
  saveTimezone: (v: string): void => writeString(KEYS.TIMEZONE, v),

  getDateFormat: (): string => readString(KEYS.DATE_FORMAT, "DD/MM/YYYY"),
  saveDateFormat: (v: string): void => writeString(KEYS.DATE_FORMAT, v),

  getFirstDay: (): string => readString(KEYS.FIRST_DAY, "Saturday"),
  saveFirstDay: (v: string): void => writeString(KEYS.FIRST_DAY, v),

  getHijriEnabled: (): boolean => {
    try {
      const val = typeof window !== "undefined" ? localStorage.getItem(KEYS.ENABLE_HIJRI) : null;
      return val === "true" || val === "1" || val === "enabled";
    } catch {
      return false;
    }
  },
  saveHijriEnabled: (v: boolean): void => {
    try {
      const isTrue = Boolean(v);
      writeString(KEYS.ENABLE_HIJRI, isTrue ? "true" : "false");
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("spr_calendar_settings_updated", {
            detail: { enableHijri: isTrue },
          })
        );
      }
    } catch (err) {
      console.warn("[calendarStore] Failed to save Hijri preference:", err);
    }
  },
};

export const dateTimeSettings = calendarSettings;

// ─── Attendance Module Filters Persistence ──────────────────────────────────

export const attendanceFilters = {
  getMonthlyFilters: (tenantId?: string | null) =>
    readJSON(`spr_att_monthly_filters_${tenantId || "default"}`, null),
  saveMonthlyFilters: (tenantId: string | null | undefined, filters: any) =>
    writeJSON(`spr_att_monthly_filters_${tenantId || "default"}`, filters),

  getResidentialFilters: (tenantId?: string | null) =>
    readJSON(`spr_att_residential_filters_${tenantId || "default"}`, null),
  saveResidentialFilters: (tenantId: string | null | undefined, filters: any) =>
    writeJSON(`spr_att_residential_filters_${tenantId || "default"}`, filters),

  getTeacherMatrixFilters: (tenantId?: string | null) =>
    readJSON(`spr_att_teacher_filters_${tenantId || "default"}`, null),
  saveTeacherMatrixFilters: (tenantId: string | null | undefined, filters: any) =>
    writeJSON(`spr_att_teacher_filters_${tenantId || "default"}`, filters),

  getStaffFilters: (tenantId?: string | null) =>
    readJSON(`spr_att_staff_filters_${tenantId || "default"}`, null),
  saveStaffFilters: (tenantId: string | null | undefined, filters: any) =>
    writeJSON(`spr_att_staff_filters_${tenantId || "default"}`, filters),

  getGateLogFilters: (tenantId?: string | null) =>
    readJSON(`spr_att_gatelog_filters_${tenantId || "default"}`, null),
  saveGateLogFilters: (tenantId: string | null | undefined, filters: any) =>
    writeJSON(`spr_att_gatelog_filters_${tenantId || "default"}`, filters),

  getSettingsTab: (tenantId?: string | null) =>
    readString(`spr_att_settings_tab_${tenantId || "default"}`, "policy"),
  saveSettingsTab: (tenantId: string | null | undefined, tab: string) =>
    writeString(`spr_att_settings_tab_${tenantId || "default"}`, tab),
};

// ─── Master Institution Time & Calendar Store ────────────────────────────────

export const DEFAULT_CALENDAR_EVENTS: CalendarEventRecord[] = [];

/**
 * Dynamically generates priority rank options based on the total number of events
 * without hardcoding fixed limits.
 */
export const getDynamicPriorityRankOptions = (
  events: CalendarEventRecord[] = [],
  currentEventId: string | null = null,
  currentRank: number | string | null = null
): PriorityRankOption[] => {
  const list = Array.isArray(events) ? events : [];
  const totalRanks = Math.max(
    list.length + (currentEventId ? 0 : 1),
    currentRank ? Number(currentRank) : 1,
    1
  );

  const options: PriorityRankOption[] = [];
  for (let i = 1; i <= totalRanks; i++) {
    const existingAtRank = list.find(
      (e) => Number(e.priorityRank || e.rank) === i && String(e.id) !== String(currentEventId)
    );
    const isTop = i === 1;
    const isBottom = i === totalRanks && totalRanks > 1;

    let label = `Rank ${i}`;
    if (isTop) label += " (Highest Priority)";
    else if (isBottom) label += " (Lowest Priority)";

    const description = existingAtRank
      ? `Currently assigned to: ${existingAtRank.title}`
      : isTop
      ? "Highest precedence — overrides all coinciding events on the same day"
      : `Priority Level ${i}`;

    options.push({
      value: i,
      label,
      badge: `Rank ${i}`,
      description,
    });
  }
  return options;
};

const LEGACY_DEMO_EVENT_TITLES = new Set([
  "eid-ul-adha vacation",
  "mid-term evaluation exam",
  "annual sports & cultural day",
  "annual sports & prize ceremony",
  "winter vacation & assembly",
  "demo academic event",
]);

const isLegacyDemoEvent = (evt: any): boolean => {
  if (!evt || typeof evt !== "object") return false;
  if (evt.server_synced) return false;
  if (evt.isDemo === true || String(evt.id || "").startsWith("evt_demo_")) return true;
  const normalizedTitle = String(evt.title || "").trim().toLowerCase();
  return !evt.pending_sync && LEGACY_DEMO_EVENT_TITLES.has(normalizedTitle);
};

export const masterCalendarStore = {
  getEvents: (tenantId?: string | null): CalendarEventRecord[] => {
    const targetTenant = tenantId || "default";
    const key = `spr_master_calendar_${targetTenant}`;
    const data = readJSON<CalendarEventRecord[]>(key, DEFAULT_CALENDAR_EVENTS);
    if (!Array.isArray(data)) return [];

    // One-time hygiene cleanup: purge un-synced legacy demo leftovers cached in localStorage
    const purgeFlagKey = `spr_calendar_legacy_purged_v1_${targetTenant}`;
    let workingData = data;
    if (typeof window !== "undefined" && !localStorage.getItem(purgeFlagKey)) {
      const cleaned = data.filter((evt) => !isLegacyDemoEvent(evt));
      if (cleaned.length !== data.length) {
        writeJSON(key, cleaned);
      }
      try {
        localStorage.setItem(purgeFlagKey, "true");
      } catch {}
      workingData = cleaned;
    }

    return workingData.map((evt, idx) => ({
      ...evt,
      priorityRank:
        evt.priorityRank !== undefined && evt.priorityRank !== null
          ? Number(evt.priorityRank)
          : evt.rank !== undefined
          ? Number(evt.rank)
          : idx + 1,
    }));
  },
  saveEvents: (tenantId: string | null | undefined, events: CalendarEventRecord[]) => {
    const key = `spr_master_calendar_${tenantId || "default"}`;
    writeJSON(key, events);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("spr_calendar_events_updated", { detail: events }));
    }
    return events;
  },
  saveEvent: (tenantId: string | null | undefined, eventData: Partial<CalendarEventRecord>) => {
    if (!eventData) return null;
    if (eventData.id) {
      return masterCalendarStore.updateEvent(tenantId, eventData.id, eventData);
    }
    return masterCalendarStore.addEvent(tenantId, eventData);
  },
  addEvent: (tenantId: string | null | undefined, eventData: Partial<CalendarEventRecord>) => {
    const list = masterCalendarStore.getEvents(tenantId);
    const rankVal =
      eventData.priorityRank !== undefined && eventData.priorityRank !== null
        ? Number(eventData.priorityRank)
        : list.length + 1;

    const newEvent: CalendarEventRecord = {
      ...(eventData as CalendarEventRecord),
      institution_id: tenantId || "default",
      tenant_id: tenantId || "default",
      priorityRank: rankVal,
      id: eventData.id || `evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      clientUid: eventData.clientUid || eventData.id || `evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      pending_sync: eventData.server_synced ? false : true,
      createdAt: new Date().toISOString(),
    };
    const updated = [...list, newEvent];
    masterCalendarStore.saveEvents(tenantId, updated);
    return newEvent;
  },
  updateEvent: (
    tenantId: string | null | undefined,
    eventId: string,
    updatedData: Partial<CalendarEventRecord> & { editScope?: string; targetDate?: string }
  ) => {
    const list = masterCalendarStore.getEvents(tenantId);
    const editScope = updatedData.editScope || "ALL_EVENTS";
    const targetDate =
      updatedData.targetDate || updatedData.startDate || new Date().toISOString().split("T")[0];
    const cleanImpacts = Array.isArray(updatedData.impacts)
      ? updatedData.impacts
      : updatedData.impacts
      ? [updatedData.impacts]
      : ["ALL"];

    const cleanPriorityRank =
      updatedData.priorityRank !== undefined && updatedData.priorityRank !== null
        ? Number(updatedData.priorityRank)
        : undefined;

    if (editScope === "THIS_EVENT" && eventId) {
      const existing = list.find((e) => e.id === eventId);
      if (existing) {
        if (existing.isOverride) {
          const updated = list.map((e) =>
            e.id === eventId
              ? {
                  ...e,
                  ...updatedData,
                  priorityRank:
                    cleanPriorityRank !== undefined ? cleanPriorityRank : e.priorityRank || 1,
                  impacts: cleanImpacts,
                  updatedAt: new Date().toISOString(),
                }
              : e
          );
          masterCalendarStore.saveEvents(tenantId, updated);
          return updated.find((e) => e.id === eventId) || null;
        }

        const exceptions = Array.isArray(existing.exceptions) ? [...existing.exceptions] : [];
        if (!exceptions.includes(targetDate)) {
          exceptions.push(targetDate);
        }

        const singleOverride: CalendarEventRecord = {
          ...existing,
          ...updatedData,
          priorityRank:
            cleanPriorityRank !== undefined ? cleanPriorityRank : existing.priorityRank || 1,
          impacts: cleanImpacts,
          id: `evt_ovr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          startDate: targetDate,
          endDate: targetDate,
          repeats: false,
          repeatDays: [],
          until: "DATE",
          untilDate: targetDate,
          parentEventId: eventId,
          isOverride: true,
          createdAt: new Date().toISOString(),
        };

        const updated = list.map((e) => (e.id === eventId ? { ...e, exceptions } : e));
        updated.push(singleOverride);
        masterCalendarStore.saveEvents(tenantId, updated);
        return singleOverride;
      }
    }

    if (editScope === "THIS_AND_FOLLOWING" && eventId) {
      const existing = list.find((e) => e.id === eventId);
      if (existing) {
        const targetD = new Date(targetDate);
        const prevD = new Date(targetD);
        prevD.setDate(prevD.getDate() - 1);
        const prevDateStr = prevD.toISOString().split("T")[0];

        const cappedOld: CalendarEventRecord = {
          ...existing,
          until: "DATE",
          untilDate: prevDateStr,
          updatedAt: new Date().toISOString(),
        };

        const newFutureSeries: CalendarEventRecord = {
          ...existing,
          ...updatedData,
          impacts: cleanImpacts,
          id: `evt_fut_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          startDate: targetDate,
          previousEventId: eventId,
          createdAt: new Date().toISOString(),
        };

        const updated = list.map((e) => (e.id === eventId ? cappedOld : e));
        updated.push(newFutureSeries);
        masterCalendarStore.saveEvents(tenantId, updated);
        return newFutureSeries;
      }
    }

    const updated = list.map((e) =>
      e.id === eventId ? { ...e, ...updatedData, updatedAt: new Date().toISOString() } : e
    );
    masterCalendarStore.saveEvents(tenantId, updated);
    return updated;
  },
  deleteEvent: (
    tenantId: string | null | undefined,
    eventId: string,
    options: string | { deleteScope?: string; scope?: string; targetDate?: string } = {}
  ) => {
    const list = masterCalendarStore.getEvents(tenantId);
    const deleteScope =
      typeof options === "string"
        ? options
        : options.deleteScope || options.scope || "ALL_EVENTS";
    const targetDate =
      typeof options === "object" && options.targetDate
        ? options.targetDate
        : new Date().toISOString().split("T")[0];

    const existing = list.find((e) => e.id === eventId);
    if (!existing) {
      const updated = list.filter((e) => e.id !== eventId);
      masterCalendarStore.saveEvents(tenantId, updated);
      return updated;
    }

    if (deleteScope === "THIS_EVENT") {
      if (existing.isOverride || !existing.repeats) {
        const updated = list.filter((e) => e.id !== eventId);
        masterCalendarStore.saveEvents(tenantId, updated);
        return updated;
      }
      const exceptions = Array.isArray(existing.exceptions) ? [...existing.exceptions] : [];
      if (!exceptions.includes(targetDate)) {
        exceptions.push(targetDate);
      }
      const updated = list.map((e) =>
        e.id === eventId ? { ...e, exceptions, updatedAt: new Date().toISOString() } : e
      );
      masterCalendarStore.saveEvents(tenantId, updated);
      return updated;
    }

    if (deleteScope === "THIS_AND_FOLLOWING") {
      const targetD = new Date(targetDate);
      const prevD = new Date(targetD);
      prevD.setDate(prevD.getDate() - 1);
      const prevDateStr = prevD.toISOString().split("T")[0];

      if (existing.startDate && targetDate <= existing.startDate) {
        const updated = list.filter((e) => e.id !== eventId);
        masterCalendarStore.saveEvents(tenantId, updated);
        return updated;
      }

      const cappedOld: CalendarEventRecord = {
        ...existing,
        until: "DATE",
        untilDate: prevDateStr,
        updatedAt: new Date().toISOString(),
      };
      const updated = list.map((e) => (e.id === eventId ? cappedOld : e));
      masterCalendarStore.saveEvents(tenantId, updated);
      return updated;
    }

    const updated = list.filter((e) => e.id !== eventId && e.parentEventId !== eventId);
    masterCalendarStore.saveEvents(tenantId, updated);
    return updated;
  },
  migrateEventCategory: (
    tenantId: string | null | undefined,
    fromCategory: string,
    toCategory: string
  ) => {
    const list = masterCalendarStore.getEvents(tenantId);
    const updated = list.map((e) =>
      e.category === fromCategory ? { ...e, category: toCategory } : e
    );
    masterCalendarStore.saveEvents(tenantId, updated);
    return updated;
  },
  getHolidays: (tenantId?: string | null) => {
    const list = masterCalendarStore.getEvents(tenantId);
    return list.filter((e) => e.category === "HOLIDAY");
  },
  getWorkingHours: (tenantId?: string | null) => {
    const list = masterCalendarStore.getEvents(tenantId);
    return list.filter((e) => e.category === "WORKING_HOURS");
  },
};

// ─── Working Schedules & Working Types Store (Zero Hardcoded Seeds) ─────────

export const DEFAULT_WORKING_SCHEDULES: WorkingScheduleRecord[] = [];
export const DEFAULT_WORKING_SCHEDULE_KINDS: CalendarTaxonomyKind[] = [];

export const calendarWorkingScheduleKindsStore = {
  getKinds: (tenantId?: string | null): CalendarTaxonomyKind[] => {
    const key = `spr_calendar_working_schedule_kinds_${tenantId || "default"}`;
    const data = readJSON<CalendarTaxonomyKind[]>(key, DEFAULT_WORKING_SCHEDULE_KINDS);
    return Array.isArray(data) ? data : [];
  },
  saveKinds: (tenantId: string | null | undefined, kinds: CalendarTaxonomyKind[]) => {
    const key = `spr_calendar_working_schedule_kinds_${tenantId || "default"}`;
    writeJSON(key, kinds);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("spr_calendar_working_schedule_kinds_updated", { detail: kinds })
      );
    }
    return kinds;
  },
  addKind: (
    tenantId: string | null | undefined,
    kindData: Partial<CalendarTaxonomyKind>
  ): CalendarTaxonomyKind => {
    const list = calendarWorkingScheduleKindsStore.getKinds(tenantId);
    const code = (kindData.value || kindData.label || "")
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "_")
      .slice(0, 30);
    const newKind: CalendarTaxonomyKind = {
      id: code || `ws_kind_${Date.now()}`,
      value: code || `WS_KIND_${Date.now()}`,
      label: kindData.label || code,
      color: kindData.color || "blueberry",
    };
    const updated = [...list, newKind];
    calendarWorkingScheduleKindsStore.saveKinds(tenantId, updated);
    return newKind;
  },
  updateKind: (
    tenantId: string | null | undefined,
    oldVal: string,
    updatedData: Partial<CalendarTaxonomyKind>
  ) => {
    const list = calendarWorkingScheduleKindsStore.getKinds(tenantId);
    const newVal = updatedData.value
      ? updatedData.value.toUpperCase().replace(/[^A-Z0-9]/g, "_")
      : oldVal;
    const updated = list.map((k) =>
      k.value === oldVal ? { ...k, ...updatedData, value: newVal } : k
    );
    calendarWorkingScheduleKindsStore.saveKinds(tenantId, updated);

    if (newVal !== oldVal) {
      calendarWorkingSchedulesStore.migrateScheduleType(tenantId, oldVal, newVal);
    }
    return updated;
  },
  deleteKind: (
    tenantId: string | null | undefined,
    valToDelete: string,
    replacementVal?: string
  ) => {
    const list = calendarWorkingScheduleKindsStore.getKinds(tenantId);
    const updated = list.filter((k) => k.value !== valToDelete);
    calendarWorkingScheduleKindsStore.saveKinds(tenantId, updated);

    calendarWorkingSchedulesStore.migrateScheduleType(
      tenantId,
      valToDelete,
      replacementVal || ""
    );
    return updated;
  },
};

export const calendarWorkingSchedulesStore = {
  getSchedules: (tenantId?: string | null): WorkingScheduleRecord[] => {
    const key = `spr_calendar_working_schedules_${tenantId || "default"}`;
    const data = readJSON<WorkingScheduleRecord[]>(key, DEFAULT_WORKING_SCHEDULES);
    return Array.isArray(data) ? data : [];
  },
  saveSchedules: (tenantId: string | null | undefined, schedules: WorkingScheduleRecord[]) => {
    const key = `spr_calendar_working_schedules_${tenantId || "default"}`;
    writeJSON(key, schedules);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("spr_calendar_working_schedules_updated", { detail: schedules })
      );
    }
    return schedules;
  },
  addSchedule: (
    tenantId: string | null | undefined,
    scheduleData: Partial<WorkingScheduleRecord>
  ): WorkingScheduleRecord => {
    const list = calendarWorkingSchedulesStore.getSchedules(tenantId);
    const code = (scheduleData.code || scheduleData.name || "")
      .toUpperCase()
      .replace(/[^A-Z0-9_]/g, "_")
      .slice(0, 35);
    const newSchedule: WorkingScheduleRecord = {
      ...scheduleData,
      id: scheduleData.id || `ws_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      code: code || `SCHEDULE_${Date.now()}`,
      name: scheduleData.name || code,
      type: scheduleData.type || undefined,
      description: scheduleData.description || "",
      order: scheduleData.order || list.length + 1,
      is_active: scheduleData.is_active !== undefined ? scheduleData.is_active : true,
      createdAt: new Date().toISOString(),
    };
    const updated = [...list, newSchedule];
    calendarWorkingSchedulesStore.saveSchedules(tenantId, updated);
    return newSchedule;
  },
  updateSchedule: (
    tenantId: string | null | undefined,
    id: string,
    updatedData: Partial<WorkingScheduleRecord>
  ) => {
    const list = calendarWorkingSchedulesStore.getSchedules(tenantId);
    const existing = list.find((s) => s.id === id || s.code === id);
    const oldName = existing?.name;
    const newName = updatedData.name || oldName;

    const updated = list.map((s) =>
      s.id === id || s.code === id
        ? {
            ...s,
            ...updatedData,
            id: s.id,
            code: s.code,
            updatedAt: new Date().toISOString(),
          }
        : s
    );
    calendarWorkingSchedulesStore.saveSchedules(tenantId, updated);

    if (oldName) {
      const calEvents = masterCalendarStore.getEvents(tenantId);
      let changed = false;
      const syncedEvents = calEvents.map((evt) => {
        if (
          evt.title === oldName ||
          evt.workingScheduleId === id ||
          String(evt.id) === String(id)
        ) {
          changed = true;
          return {
            ...evt,
            title: newName || evt.title,
            workingScheduleType:
              updatedData.type !== undefined ? updatedData.type : evt.workingScheduleType,
            description:
              updatedData.description !== undefined ? updatedData.description : evt.description,
            updatedAt: new Date().toISOString(),
          };
        }
        return evt;
      });
      if (changed) {
        masterCalendarStore.saveEvents(tenantId, syncedEvents);
      }
    }
    return updated;
  },
  deleteSchedule: (tenantId: string | null | undefined, id: string) => {
    const list = calendarWorkingSchedulesStore.getSchedules(tenantId);
    const existing = list.find((s) => s.id === id);
    const oldName = existing?.name;
    const updated = list.filter((s) => s.id !== id);
    calendarWorkingSchedulesStore.saveSchedules(tenantId, updated);

    if (oldName) {
      const calEvents = masterCalendarStore.getEvents(tenantId);
      const syncedEvents = calEvents.filter(
        (evt) => evt.title !== oldName && evt.workingScheduleId !== id
      );
      if (syncedEvents.length !== calEvents.length) {
        masterCalendarStore.saveEvents(tenantId, syncedEvents);
      }
    }
    return updated;
  },
  migrateScheduleType: (
    tenantId: string | null | undefined,
    fromType: string,
    toType: string
  ) => {
    const list = calendarWorkingSchedulesStore.getSchedules(tenantId);
    const updated = list.map((s) =>
      s.type === fromType ? { ...s, type: toType || undefined } : s
    );
    calendarWorkingSchedulesStore.saveSchedules(tenantId, updated);
    return updated;
  },
};

// ─── Event Kinds & Event Types Store (Zero Hardcoded Seeds) ─────────────────

export const DEFAULT_CALENDAR_EVENT_TYPES: CalendarEventTypeRecord[] = [];
export const DEFAULT_EVENT_KINDS: CalendarTaxonomyKind[] = [];

export const calendarEventKindsStore = {
  getKinds: (tenantId?: string | null): CalendarTaxonomyKind[] => {
    const key = `spr_calendar_event_kinds_${tenantId || "default"}`;
    const data = readJSON<CalendarTaxonomyKind[]>(key, DEFAULT_EVENT_KINDS);
    return Array.isArray(data) ? data : [];
  },
  saveKinds: (tenantId: string | null | undefined, kinds: CalendarTaxonomyKind[]) => {
    const key = `spr_calendar_event_kinds_${tenantId || "default"}`;
    writeJSON(key, kinds);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("spr_calendar_event_kinds_updated", { detail: kinds }));
    }
    return kinds;
  },
  addKind: (
    tenantId: string | null | undefined,
    kindData: Partial<CalendarTaxonomyKind>
  ): CalendarTaxonomyKind => {
    const list = calendarEventKindsStore.getKinds(tenantId);
    const code = (kindData.value || kindData.label || "")
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "_")
      .slice(0, 30);
    const newKind: CalendarTaxonomyKind = {
      id: code || `kind_${Date.now()}`,
      value: code || `KIND_${Date.now()}`,
      label: kindData.label || code,
      color: kindData.color || "eucalyptus",
    };
    const updated = [...list, newKind];
    calendarEventKindsStore.saveKinds(tenantId, updated);
    return newKind;
  },
  updateKind: (
    tenantId: string | null | undefined,
    oldVal: string,
    updatedData: Partial<CalendarTaxonomyKind>
  ) => {
    const list = calendarEventKindsStore.getKinds(tenantId);
    const newVal = updatedData.value
      ? updatedData.value.toUpperCase().replace(/[^A-Z0-9]/g, "_")
      : oldVal;
    const updated = list.map((k) =>
      k.value === oldVal ? { ...k, ...updatedData, value: newVal } : k
    );
    calendarEventKindsStore.saveKinds(tenantId, updated);

    if (newVal !== oldVal) {
      calendarEventTypesStore.migrateEventType(tenantId, oldVal, newVal);
      masterCalendarStore.migrateEventCategory(tenantId, oldVal, newVal);
    }
    return updated;
  },
  deleteKind: (
    tenantId: string | null | undefined,
    valToDelete: string,
    replacementVal?: string
  ) => {
    const list = calendarEventKindsStore.getKinds(tenantId);
    const updated = list.filter((k) => k.value !== valToDelete);
    calendarEventKindsStore.saveKinds(tenantId, updated);

    calendarEventTypesStore.migrateEventType(tenantId, valToDelete, replacementVal || "");
    if (replacementVal) {
      masterCalendarStore.migrateEventCategory(tenantId, valToDelete, replacementVal);
    }
    return updated;
  },
};

export const calendarEventTypesStore = {
  getEventTypes: (tenantId?: string | null): CalendarEventTypeRecord[] => {
    const key = `spr_calendar_event_types_${tenantId || "default"}`;
    const data = readJSON<CalendarEventTypeRecord[]>(key, DEFAULT_CALENDAR_EVENT_TYPES);
    return Array.isArray(data) ? data : [];
  },
  saveEventTypes: (tenantId: string | null | undefined, types: CalendarEventTypeRecord[]) => {
    const key = `spr_calendar_event_types_${tenantId || "default"}`;
    writeJSON(key, types);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("spr_calendar_event_types_updated", { detail: types }));
    }
    return types;
  },
  addEventType: (
    tenantId: string | null | undefined,
    typeData: Partial<CalendarEventTypeRecord>
  ): CalendarEventTypeRecord => {
    const list = calendarEventTypesStore.getEventTypes(tenantId);
    const newType: CalendarEventTypeRecord = {
      ...typeData,
      id: typeData.id || `et_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: typeData.name || "Untitled Event",
      order: typeData.order || list.length + 1,
      is_active: typeData.is_active !== undefined ? typeData.is_active : true,
      createdAt: new Date().toISOString(),
    };
    const updated = [...list, newType];
    calendarEventTypesStore.saveEventTypes(tenantId, updated);
    return newType;
  },
  updateEventType: (
    tenantId: string | null | undefined,
    id: string,
    updatedData: Partial<CalendarEventTypeRecord>
  ) => {
    const list = calendarEventTypesStore.getEventTypes(tenantId);
    const existing = list.find((t) => t.id === id || t.code === id);
    const oldName = existing?.name;
    const newName = updatedData.name || oldName;
    const oldType = existing?.type;
    const newType = updatedData.type || oldType;

    const updated = list.map((t) =>
      t.id === id || t.code === id
        ? {
            ...t,
            ...updatedData,
            id: t.id,
            code: t.code,
            updatedAt: new Date().toISOString(),
          }
        : t
    );
    calendarEventTypesStore.saveEventTypes(tenantId, updated);

    if (oldName) {
      const calEvents = masterCalendarStore.getEvents(tenantId);
      let changed = false;
      const syncedEvents = calEvents.map((evt) => {
        if (evt.title === oldName || evt.eventTypeId === id || String(evt.id) === String(id)) {
          changed = true;
          return {
            ...evt,
            title: newName || evt.title,
            type: newType || evt.type,
            description:
              updatedData.description !== undefined ? updatedData.description : evt.description,
            updatedAt: new Date().toISOString(),
          };
        }
        return evt;
      });
      if (changed) {
        masterCalendarStore.saveEvents(tenantId, syncedEvents);
      }
    }
    return updated;
  },
  deleteEventType: (tenantId: string | null | undefined, id: string) => {
    const list = calendarEventTypesStore.getEventTypes(tenantId);
    const existing = list.find((t) => t.id === id);
    const oldName = existing?.name;
    const updated = list.filter((t) => t.id !== id);
    calendarEventTypesStore.saveEventTypes(tenantId, updated);

    if (oldName) {
      const calEvents = masterCalendarStore.getEvents(tenantId);
      const syncedEvents = calEvents.filter(
        (evt) => evt.title !== oldName && evt.eventTypeId !== id
      );
      if (syncedEvents.length !== calEvents.length) {
        masterCalendarStore.saveEvents(tenantId, syncedEvents);
      }
    }
    return updated;
  },
  migrateEventType: (
    tenantId: string | null | undefined,
    fromType: string,
    toType: string
  ) => {
    const list = calendarEventTypesStore.getEventTypes(tenantId);
    const updated = list.map((t) =>
      t.type === fromType ? { ...t, type: toType || undefined } : t
    );
    calendarEventTypesStore.saveEventTypes(tenantId, updated);
    return updated;
  },
};

// ─── System Impact Scopes Store ─────────────────────────────────────────────

export const DEFAULT_SYSTEM_IMPACT_SCOPES: SystemImpactScopeRecord[] = [
  {
    id: "class_attendance",
    name: "Class Attendance",
    code: "CLASS_ATTENDANCE",
    badge: "Class Attendance",
    description: "Sync events, schedules, and holidays to student class periodic registers",
    is_active: true,
    order: 1,
  },
  {
    id: "residential_attendance",
    name: "Residential Attendance",
    code: "RESIDENTIAL_ATTENDANCE",
    badge: "Residential",
    description: "Sync events and roll-calls to boarding hostel & prayer checkpoints",
    is_active: true,
    order: 2,
  },
  {
    id: "teacher_attendance",
    name: "Teacher Class Attendance",
    code: "TEACHER_ATTENDANCE",
    badge: "Teacher Attendance",
    description: "Sync class schedule changes and leaves to teacher class conduction registers",
    is_active: true,
    order: 3,
  },
  {
    id: "staff_attendance",
    name: "Staff Daily Attendance",
    code: "STAFF_ATTENDANCE",
    badge: "Staff Attendance",
    description: "Sync institutional holidays and duty shifts to employee daily registers",
    is_active: true,
    order: 4,
  },
  {
    id: "notifications",
    name: "Push & In-App Notifications",
    code: "NOTIFICATIONS",
    badge: "Notifications",
    description: "Send instant alert and reminders to target audience members",
    is_active: true,
    order: 5,
  },
  {
    id: "routine",
    name: "Daily Timetable & Periods",
    code: "ROUTINE",
    badge: "Routine",
    description: "Adjust period slots, bells, and classroom routine during this time",
    is_active: true,
    order: 6,
  },
  {
    id: "reports",
    name: "Exam & Report Evaluation",
    code: "REPORTS",
    badge: "Reports",
    description: "Include event timetable in exam schedules and report builders",
    is_active: true,
    order: 7,
  },
  {
    id: "gate_access",
    name: "Gate & Biometric Movement",
    code: "GATE_ACCESS",
    badge: "Gate & RFID",
    description: "Synchronize campus entry/exit timings and biometric RFID gates",
    is_active: true,
    order: 8,
  },
];

export const calendarImpactScopesStore = {
  getScopes: (tenantId?: string | null): SystemImpactScopeRecord[] => {
    const key = `spr_calendar_impact_scopes_${tenantId || "default"}`;
    const stored = readJSON<SystemImpactScopeRecord[] | null>(key, null);
    if (!stored || !Array.isArray(stored) || stored.length === 0) {
      return DEFAULT_SYSTEM_IMPACT_SCOPES;
    }
    let hasChanges = false;
    const merged = [...stored];
    DEFAULT_SYSTEM_IMPACT_SCOPES.forEach((def) => {
      const exists = merged.some((s) => s.id === def.id || s.code === def.code);
      if (!exists) {
        merged.push(def);
        hasChanges = true;
      }
    });
    if (hasChanges) {
      writeJSON(key, merged);
    }
    return merged;
  },
  saveScopes: (tenantId: string | null | undefined, scopes: SystemImpactScopeRecord[]) => {
    const key = `spr_calendar_impact_scopes_${tenantId || "default"}`;
    writeJSON(key, scopes);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("spr_calendar_impact_scopes_updated", { detail: scopes }));
    }
    return scopes;
  },
  addScope: (
    tenantId: string | null | undefined,
    scopeData: Partial<SystemImpactScopeRecord>
  ): SystemImpactScopeRecord => {
    const list = calendarImpactScopesStore.getScopes(tenantId);
    const code = (scopeData.code || scopeData.name || "")
      .toUpperCase()
      .replace(/[^A-Z0-9_]/g, "_")
      .slice(0, 30);
    const newScope: SystemImpactScopeRecord = {
      ...scopeData,
      id: scopeData.id || code.toLowerCase() || `scope_${Date.now()}`,
      code: code || `SCOPE_${Date.now()}`,
      name: scopeData.name || code,
      badge: scopeData.badge || scopeData.name || code,
      description: scopeData.description || "",
      order: scopeData.order || list.length + 1,
      is_active: scopeData.is_active !== undefined ? scopeData.is_active : true,
      createdAt: new Date().toISOString(),
    };
    const updated = [...list, newScope];
    calendarImpactScopesStore.saveScopes(tenantId, updated);
    return newScope;
  },
  updateScope: (
    tenantId: string | null | undefined,
    id: string,
    updatedData: Partial<SystemImpactScopeRecord>
  ) => {
    const list = calendarImpactScopesStore.getScopes(tenantId);
    const updated = list.map((s) =>
      s.id === id || s.code === id
        ? {
            ...s,
            ...updatedData,
            id: s.id,
            code: s.code,
            updatedAt: new Date().toISOString(),
          }
        : s
    );
    calendarImpactScopesStore.saveScopes(tenantId, updated);
    return updated;
  },
  deleteScope: (tenantId: string | null | undefined, id: string) => {
    const list = calendarImpactScopesStore.getScopes(tenantId);
    const updated = list.filter((s) => s.id !== id && s.code !== id);
    calendarImpactScopesStore.saveScopes(tenantId, updated);
    return updated;
  },
};

// ─── Attendance Restrictions & Policies Store ───────────────────────────────

export const DEFAULT_ATTENDANCE_EVENT_RESTRICTIONS: AttendanceRestrictionsMap = {};

export const attendanceEventRestrictionsStore = {
  getRestrictions: (tenantId?: string | null): AttendanceRestrictionsMap => {
    const key = `spr_attendance_event_restrictions_${tenantId || "default"}`;
    const data = readJSON<AttendanceRestrictionsMap>(
      key,
      DEFAULT_ATTENDANCE_EVENT_RESTRICTIONS
    );
    return data && typeof data === "object" ? data : {};
  },
  saveRestrictions: (
    tenantId: string | null | undefined,
    restrictions: AttendanceRestrictionsMap
  ) => {
    const key = `spr_attendance_event_restrictions_${tenantId || "default"}`;
    writeJSON(key, restrictions);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("spr_attendance_event_restrictions_updated", { detail: restrictions })
      );
    }
    return restrictions;
  },
  setEventDisabled: (
    tenantId: string | null | undefined,
    eventCodeOrId: string,
    isDisabled: boolean,
    extra: Partial<AttendanceRestrictionEntry> = {}
  ) => {
    const current = attendanceEventRestrictionsStore.getRestrictions(tenantId);
    const updated: AttendanceRestrictionsMap = {
      ...current,
      [eventCodeOrId]: {
        ...(current[eventCodeOrId] || {}),
        ...extra,
        disabled: Boolean(isDisabled),
      },
    };
    attendanceEventRestrictionsStore.saveRestrictions(tenantId, updated);
    return updated;
  },
  setTypeDisabled: (
    tenantId: string | null | undefined,
    typeCode: string,
    isDisabled: boolean,
    childIdsToReset: string[] = [],
    extra: Partial<AttendanceRestrictionEntry> = {}
  ) => {
    const normalizedCode = String(typeCode || "").trim().toUpperCase();
    if (!normalizedCode) return attendanceEventRestrictionsStore.getRestrictions(tenantId);
    const current = { ...attendanceEventRestrictionsStore.getRestrictions(tenantId) };

    childIdsToReset.forEach((cid) => {
      if (cid && current[cid] !== undefined) {
        delete current[cid];
      }
    });

    current[normalizedCode] = {
      ...(current[normalizedCode] || {}),
      ...extra,
      eventType: normalizedCode,
      isTypeRule: true,
      auto_excuse: Boolean(isDisabled),
      disabled: Boolean(isDisabled),
    };

    return attendanceEventRestrictionsStore.saveRestrictions(tenantId, current);
  },
  isAttendanceDisabledForType: (tenantId: string | null | undefined, typeCode?: string | null) => {
    const normalized = String(typeCode || "").trim().toUpperCase();
    if (!normalized) return false;
    const restrictions = attendanceEventRestrictionsStore.getRestrictions(tenantId);
    if (restrictions[normalized] !== undefined) {
      return Boolean(restrictions[normalized]?.disabled);
    }
    return normalized === "HOLIDAY";
  },
  isAttendanceDisabledForEvent: (tenantId: string | null | undefined, evt: any): boolean => {
    if (!evt) return false;
    const restrictions = attendanceEventRestrictionsStore.getRestrictions(tenantId);

    // 1. Explicit per-item override lookup
    if (evt.id && restrictions[evt.id] !== undefined) {
      return Boolean(restrictions[evt.id]?.disabled);
    }
    if (evt.workingScheduleId && restrictions[evt.workingScheduleId] !== undefined) {
      return Boolean(restrictions[evt.workingScheduleId]?.disabled);
    }
    if (evt.eventTypeId && restrictions[evt.eventTypeId] !== undefined) {
      return Boolean(restrictions[evt.eventTypeId]?.disabled);
    }
    if (evt.code && restrictions[evt.code] !== undefined) {
      return Boolean(restrictions[evt.code]?.disabled);
    }

    const titleSlug = String(evt.title || "")
      .toUpperCase()
      .replace(/[^A-Z0-9_]/g, "_");
    if (titleSlug && restrictions[titleSlug] !== undefined) {
      return Boolean(restrictions[titleSlug]?.disabled);
    }

    const normalizedTitle = String(evt.title || "").trim().toLowerCase();
    if (normalizedTitle) {
      const matchedByName = Object.values(restrictions).find(
        (entry) =>
          entry &&
          typeof entry === "object" &&
          !entry.isTypeRule &&
          String(entry.eventName || "").trim().toLowerCase() === normalizedTitle
      );
      if (matchedByName !== undefined) {
        return Boolean(matchedByName.disabled);
      }
    }

    // 2. Dynamic Type-level lookup (including resolved taxonomy parent type)
    const candidateTypes: string[] = [];
    if (evt.workingScheduleType) {
      candidateTypes.push(String(evt.workingScheduleType).toUpperCase());
    }
    if (evt.type || evt.rawType) {
      candidateTypes.push(String(evt.type || evt.rawType).toUpperCase());
    }

    // Resolve parent type from dynamic taxonomy stores if not directly attached
    if (evt.category === "WORKING_HOURS") {
      const schedules = calendarWorkingSchedulesStore.getSchedules(tenantId);
      const matchedSchedule = schedules.find(
        (s) =>
          (evt.workingScheduleId && String(s.id) === String(evt.workingScheduleId)) ||
          (normalizedTitle && String(s.name || "").trim().toLowerCase() === normalizedTitle)
      );
      if (matchedSchedule?.type) {
        candidateTypes.push(String(matchedSchedule.type).toUpperCase());
      }
    } else {
      const eventTypes = calendarEventTypesStore.getEventTypes(tenantId);
      const matchedEventType = eventTypes.find(
        (et) =>
          (evt.eventTypeId && String(et.id) === String(evt.eventTypeId)) ||
          (normalizedTitle && String(et.name || "").trim().toLowerCase() === normalizedTitle)
      );
      if (matchedEventType?.type) {
        candidateTypes.push(String(matchedEventType.type).toUpperCase());
      }
    }

    for (const typeCode of candidateTypes) {
      if (typeCode && restrictions[typeCode] !== undefined) {
        return Boolean(restrictions[typeCode]?.disabled);
      }
    }

    // 3. Category-level lookup
    const eventCategory = String(evt.category || "").toUpperCase();
    if (eventCategory && restrictions[eventCategory] !== undefined) {
      return Boolean(restrictions[eventCategory]?.disabled);
    }

    // 4. Default statutory holiday fallback
    if (eventCategory === "HOLIDAY" || candidateTypes.includes("HOLIDAY")) {
      return true;
    }
    return false;
  },
};

export const DEFAULT_ATTENDANCE_TIMING_POLICY: AttendanceTimingPolicy = {
  default_mode: "DAILY_SINGLE",
  default_date_range_view: "full_month",
  auto_excuse_holidays: true,
  auto_notify_absent: false,

  class_late_start_minutes: 10,
  class_late_end_minutes: 25,
  class_end_buffer_minutes: 15,
  class_teacher_edit_window_hours: 4,
  class_auto_absent_on_expiry: true,

  residential_late_start_minutes: 15,
  residential_late_end_minutes: 35,
  residential_end_buffer_minutes: 45,
  residential_teacher_edit_window_hours: 4,
  residential_auto_absent_on_expiry: true,

  staff_start_time: "07:30",
  staff_late_start_time: "08:15",
  staff_late_end_time: "09:00",
  staff_end_time: "10:00",
  staff_teacher_edit_window_hours: 2,
  staff_auto_absent_on_expiry: true,

  admin_edit_window_days: 30,

  effective_from: "2026-01-01",
  history_log: [],
};

export const attendanceTimingPolicyStore = {
  getPolicy: (tenantId?: string | null): AttendanceTimingPolicy => {
    const key = `spr_attendance_timing_policy_${tenantId || "default"}`;
    const raw = readJSON<Partial<AttendanceTimingPolicy> | null>(key, null);
    if (!raw || typeof raw !== "object") {
      writeJSON(key, DEFAULT_ATTENDANCE_TIMING_POLICY);
      return DEFAULT_ATTENDANCE_TIMING_POLICY;
    }
    return { ...DEFAULT_ATTENDANCE_TIMING_POLICY, ...raw };
  },
  getDefaultDateRangeView: (tenantId?: string | null): string => {
    const policy = attendanceTimingPolicyStore.getPolicy(tenantId);
    return policy?.default_date_range_view || "full_month";
  },
  savePolicy: (
    tenantId: string | null | undefined,
    policyData: Partial<AttendanceTimingPolicy>
  ): AttendanceTimingPolicy => {
    const key = `spr_attendance_timing_policy_${tenantId || "default"}`;
    const previous = attendanceTimingPolicyStore.getPolicy(tenantId);
    const todayStr = new Date().toISOString().split("T")[0];

    const coreKeys = [
      "default_mode",
      "default_date_range_view",
      "auto_excuse_holidays",
      "auto_notify_absent",
      "class_late_start_minutes",
      "class_late_end_minutes",
      "class_end_buffer_minutes",
      "class_teacher_edit_window_hours",
      "class_auto_absent_on_expiry",
      "residential_late_start_minutes",
      "residential_late_end_minutes",
      "residential_end_buffer_minutes",
      "residential_teacher_edit_window_hours",
      "residential_auto_absent_on_expiry",
      "staff_start_time",
      "staff_late_start_time",
      "staff_late_end_time",
      "staff_end_time",
      "staff_teacher_edit_window_hours",
      "staff_auto_absent_on_expiry",
      "admin_edit_window_days",
    ];

    const hasChanged = coreKeys.some(
      (k) => previous[k] !== undefined && policyData[k] !== undefined && previous[k] !== policyData[k]
    );

    const historyLog = Array.isArray(previous.history_log) ? [...previous.history_log] : [];

    if (hasChanged && previous.effective_from && previous.effective_from < todayStr) {
      const prevDateObj = new Date();
      prevDateObj.setDate(prevDateObj.getDate() - 1);
      const yesterdayStr = prevDateObj.toISOString().split("T")[0];

      const snapshot: Record<string, any> = {};
      coreKeys.forEach((k) => {
        if (previous[k] !== undefined) snapshot[k] = previous[k];
      });

      historyLog.push({
        id:
          typeof crypto !== "undefined" && crypto.randomUUID
            ? crypto.randomUUID()
            : String(Date.now()),
        effective_from: previous.effective_from,
        effective_to: yesterdayStr,
        created_at: new Date().toISOString(),
        policy: snapshot,
      });
    }

    const merged: AttendanceTimingPolicy = {
      ...DEFAULT_ATTENDANCE_TIMING_POLICY,
      ...previous,
      ...policyData,
      effective_from: hasChanged
        ? todayStr
        : policyData.effective_from || previous.effective_from || todayStr,
      history_log:
        policyData.history_log &&
        Array.isArray(policyData.history_log) &&
        policyData.history_log.length > 0
          ? policyData.history_log
          : historyLog,
    };
    writeJSON(key, merged);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("spr_attendance_timing_policy_updated", { detail: merged })
      );
    }
    return merged;
  },
  fetchRemotePolicy: async (tenantId?: string | null): Promise<AttendanceTimingPolicy> => {
    try {
      const res = await fetch(`/api/v1/attendance/policy/`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("spr_auth_token") || ""}`,
          "X-Tenant-Id": tenantId || "",
        },
      });
      if (res.ok) {
        const data = await res.json();
        return attendanceTimingPolicyStore.savePolicy(tenantId, data);
      }
    } catch (err) {
      console.warn("Could not fetch remote attendance policy, using local store:", err);
    }
    return attendanceTimingPolicyStore.getPolicy(tenantId);
  },
  saveRemotePolicy: async (
    tenantId: string | null | undefined,
    policyData: Partial<AttendanceTimingPolicy>
  ): Promise<AttendanceTimingPolicy> => {
    attendanceTimingPolicyStore.savePolicy(tenantId, policyData);
    try {
      const res = await fetch(`/api/v1/attendance/policy/`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("spr_auth_token") || ""}`,
          "X-Tenant-Id": tenantId || "",
        },
        body: JSON.stringify(policyData),
      });
      if (res.ok) {
        const data = await res.json();
        return attendanceTimingPolicyStore.savePolicy(tenantId, data);
      }
    } catch (err) {
      console.warn("Could not save remote attendance policy:", err);
    }
    return attendanceTimingPolicyStore.getPolicy(tenantId);
  },
};

/**
 * Single Source of Truth: Checks whether a calendar event or working schedule's
 * System Impacts apply to the requested attendance/operational module.
 */
export function isEventImpactedForModule(evt: any, moduleType = "ALL"): boolean {
  if (!evt) return false;
  if (!moduleType || moduleType === "ALL") return true;

  const rawSource = evt.impacts ?? evt.systemImpacts ?? evt.system_impacts;
  let rawImpacts: string[] = [];

  if (Array.isArray(rawSource)) {
    rawImpacts = rawSource.map((v) => String(v).trim()).filter(Boolean);
  } else if (typeof rawSource === "string" && rawSource.trim()) {
    rawImpacts = rawSource
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }

  if (rawImpacts.length === 0) return false;

  const normImpacts = rawImpacts.map((i) =>
    String(i).toUpperCase().replace(/[^A-Z0-9_]/g, "_")
  );
  if (normImpacts.includes("ALL") || normImpacts.includes("ALL_INTEGRATIONS")) {
    return true;
  }

  const target = String(moduleType).toUpperCase();
  if (target === "CLASS" || target === "CLASS_ATTENDANCE") {
    return (
      normImpacts.includes("CLASS_ATTENDANCE") ||
      normImpacts.includes("CLASS") ||
      normImpacts.includes("ATTENDANCE")
    );
  }
  if (target === "RESIDENTIAL" || target === "RESIDENTIAL_ATTENDANCE") {
    return (
      normImpacts.includes("RESIDENTIAL_ATTENDANCE") ||
      normImpacts.includes("RESIDENTIAL")
    );
  }
  if (target === "TEACHER" || target === "TEACHER_CLASS" || target === "TEACHER_ATTENDANCE") {
    return (
      normImpacts.includes("TEACHER_ATTENDANCE") ||
      normImpacts.includes("TEACHER_CLASS") ||
      normImpacts.includes("TEACHER") ||
      normImpacts.includes("CLASS_ATTENDANCE") ||
      normImpacts.includes("ATTENDANCE")
    );
  }
  if (target === "STAFF" || target === "STAFF_ATTENDANCE" || target === "STAFF_DAILY") {
    return (
      normImpacts.includes("STAFF_ATTENDANCE") ||
      normImpacts.includes("STAFF") ||
      normImpacts.includes("ATTENDANCE")
    );
  }

  return normImpacts.includes(target);
}

// ─── Institutional Weekly Holidays & Weekend Settings ────────────────────────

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
 * Synchronizes weekly holiday recurring events directly into the Master Event Calendar.
 */
export const syncWeeklyHolidayEvents = (
  tenantId: string | null | undefined,
  holidayConfig: WeeklyHolidaysConfig | null | undefined
) => {
  const allEvents = masterCalendarStore.getEvents(tenantId);
  const targetTenant = tenantId || "default";
  const syncEventId = `weekly_holidays_sync_${targetTenant}`;

  const remaining = allEvents.filter(
    (e) => !e.isWeeklyHolidayEvent && e.id !== syncEventId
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
    const holidayColor = holidayKind?.color || "radicchio";

    const syncedEvent: CalendarEventRecord = {
      id: syncEventId,
      title: `Weekly Holiday (${dayLabels})`,
      category: "HOLIDAY",
      color: holidayColor,
      audience: "ALL",
      startDate: `${new Date().getFullYear()}-01-01`,
      isFullDay: true,
      repeats: true,
      frequency: "WEEKLY",
      repeatDays: dayNumbers,
      until: "ONGOING",
      priorityRank: 2,
      impacts: ["ALL"],
      description: `Official recurring weekly holiday on ${dayLabels} with automatic attendance excuse.`,
      isWeeklyHolidayEvent: true,
      auto_excuse: true,
      createdAt: new Date().toISOString(),
    };

    const updated = [syncedEvent, ...remaining];
    masterCalendarStore.saveEvents(tenantId, updated);
    return syncedEvent;
  }

  masterCalendarStore.saveEvents(tenantId, remaining);
  return null;
};
