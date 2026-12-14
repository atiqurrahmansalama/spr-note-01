/**
 * SPR Note — Calendar Event Kinds, Event Types & Impact Scopes Store
 */

import { readJSON, writeJSON } from "../coreStore";
import { masterCalendarStore } from "./masterCalendarStore";
import type {
  CalendarEventTypeRecord,
  CalendarTaxonomyKind,
  SystemImpactScopeRecord,
} from "./types";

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
  reconcileCalendarEventsIntoEventTypes: (
    tenantId: string | null | undefined,
    calendarEvents?: any[]
  ): CalendarEventTypeRecord[] => {
    const sourceEvents = Array.isArray(calendarEvents)
      ? calendarEvents
      : masterCalendarStore.getEvents(tenantId);
    const list = calendarEventTypesStore.getEventTypes(tenantId);
    const nextList = [...list];
    let mutated = false;

    const nonWorkingEvents = (sourceEvents || []).filter(
      (evt) => evt && evt.category !== "WORKING_HOURS" && String(evt.title || "").trim()
    );

    for (const evt of nonWorkingEvents) {
      const cleanTitle = String(evt.title || "").trim();
      const lowerTitle = cleanTitle.toLowerCase();
      const evtTypeCode = String(
        evt.rawType || evt.type || evt.event_type || (evt.isWeeklyHolidayEvent ? "HOLIDAY" : "ACADEMIC")
      ).toUpperCase();
      const normalizedKind =
        evtTypeCode === "INSTITUTIONAL_HOLIDAY" || evtTypeCode === "PUBLIC_HOLIDAY"
          ? "HOLIDAY"
          : evtTypeCode === "EXAM_PERIOD"
          ? "EXAM"
          : evtTypeCode;

      const weeklyMatch =
        evt.isWeeklyHolidayEvent
          ? nextList.findIndex(
              (item: any) =>
                item.isWeeklyHolidayEvent ||
                (evt.clientUid && item.sourceClientUid === evt.clientUid)
            )
          : -1;

      const existingIndex =
        weeklyMatch >= 0
          ? weeklyMatch
          : nextList.findIndex(
              (item: any) =>
                (evt.eventTypeId && String(item.id) === String(evt.eventTypeId)) ||
                (evt.id && item.sourceEventId && String(item.sourceEventId) === String(evt.id)) ||
                String(item.name || "").trim().toLowerCase() === lowerTitle
            );

      if (existingIndex >= 0) {
        const current = nextList[existingIndex] as any;
        const needsSync =
          (evt.isWeeklyHolidayEvent && current.name !== cleanTitle) ||
          (evt.id && !current.sourceEventId);
        if (needsSync) {
          nextList[existingIndex] = {
            ...current,
            name: cleanTitle,
            type: current.type || normalizedKind,
            color: current.color || evt.color || "eucalyptus",
            description: evt.description || current.description || "",
            repeats: current.repeats !== undefined ? current.repeats : Boolean(evt.repeats),
            isWeeklyHolidayEvent: Boolean(evt.isWeeklyHolidayEvent || current.isWeeklyHolidayEvent),
            sourceEventId: evt.id ? String(evt.id) : current.sourceEventId,
            sourceClientUid: evt.clientUid || current.sourceClientUid,
            updatedAt: new Date().toISOString(),
          };
          mutated = true;
        }
        continue;
      }

      nextList.push({
        id: evt.eventTypeId || `et_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: cleanTitle,
        type: normalizedKind,
        category: evt.category || "ACADEMIC_EVENT",
        color: evt.color || (evt.isWeeklyHolidayEvent ? "radicchio" : "eucalyptus"),
        description: evt.description || "",
        repeats: Boolean(evt.repeats),
        isWeeklyHolidayEvent: Boolean(evt.isWeeklyHolidayEvent),
        sourceEventId: evt.id ? String(evt.id) : undefined,
        sourceClientUid: evt.clientUid || undefined,
        order: nextList.length + 1,
        is_active: true,
        createdAt: evt.createdAt || new Date().toISOString(),
      } as any);
      mutated = true;
    }

    if (mutated) {
      calendarEventTypesStore.saveEventTypes(tenantId, nextList);
    }
    return nextList;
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
    const existing: any = list.find((t) => t.id === id || t.code === id);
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

    if (oldName || existing?.sourceEventId) {
      const calEvents = masterCalendarStore.getEvents(tenantId);
      let changed = false;
      const syncedEvents = calEvents.map((evt) => {
        const isMatch =
          evt.title === oldName ||
          evt.eventTypeId === id ||
          (existing?.sourceEventId && String(evt.id) === String(existing.sourceEventId)) ||
          (existing?.sourceClientUid && evt.clientUid === existing.sourceClientUid) ||
          String(evt.id) === String(id);
        if (isMatch) {
          changed = true;
          return {
            ...evt,
            title: newName || evt.title,
            type: newType || evt.type,
            rawType: newType || evt.rawType,
            color: (updatedData as any).color || evt.color,
            repeats:
              (updatedData as any).repeats !== undefined
                ? Boolean((updatedData as any).repeats)
                : evt.repeats,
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
    const existing: any = list.find((t) => t.id === id);
    const oldName = existing?.name;
    const updated = list.filter((t) => t.id !== id);
    calendarEventTypesStore.saveEventTypes(tenantId, updated);

    if (oldName || existing?.sourceEventId) {
      const calEvents = masterCalendarStore.getEvents(tenantId);
      const syncedEvents = calEvents.filter(
        (evt) =>
          evt.title !== oldName &&
          evt.eventTypeId !== id &&
          !(existing?.sourceEventId && String(evt.id) === String(existing.sourceEventId))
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
