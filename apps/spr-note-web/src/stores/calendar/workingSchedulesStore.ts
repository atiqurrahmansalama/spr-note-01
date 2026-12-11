/**
 * SPR Note — Working Schedules & Schedule Kinds Store
 */

import { readJSON, writeJSON } from "../coreStore";
import { masterCalendarStore } from "./masterCalendarStore";
import type { CalendarTaxonomyKind, WorkingScheduleRecord } from "./types";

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
