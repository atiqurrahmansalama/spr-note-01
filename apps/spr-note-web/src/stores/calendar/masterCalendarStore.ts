/**
 * SPR Note — Master Calendar Events Store
 * =======================================
 * Manages tenant-scoped calendar event persistence, recurring override splits,
 * legacy demo cleanup, and priority rank ordering.
 */

import { readJSON, writeJSON } from "../coreStore";
import type { CalendarEventRecord, PriorityRankOption } from "./types";

export const DEFAULT_CALENDAR_EVENTS: CalendarEventRecord[] = [];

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

    const generatedId =
      eventData.id || `evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const newEvent: CalendarEventRecord = {
      ...(eventData as CalendarEventRecord),
      institution_id: tenantId || "default",
      tenant_id: tenantId || "default",
      priorityRank: rankVal,
      id: generatedId,
      clientUid: eventData.clientUid || generatedId,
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

        const singleOverrideId = `evt_ovr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const singleOverride: CalendarEventRecord = {
          ...existing,
          ...updatedData,
          priorityRank:
            cleanPriorityRank !== undefined ? cleanPriorityRank : existing.priorityRank || 1,
          impacts: cleanImpacts,
          id: singleOverrideId,
          clientUid: singleOverrideId,
          startDate: targetDate,
          endDate: targetDate,
          repeats: false,
          repeatDays: [],
          until: "DATE",
          untilDate: targetDate,
          parentEventId: eventId,
          isOverride: true,
          isWeeklyHolidayEvent: false,
          server_synced: false,
          pending_sync: true,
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

        const newFutureId = `evt_fut_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const newFutureSeries: CalendarEventRecord = {
          ...existing,
          ...updatedData,
          impacts: cleanImpacts,
          id: newFutureId,
          clientUid: newFutureId,
          startDate: targetDate,
          previousEventId: eventId,
          isWeeklyHolidayEvent: false,
          server_synced: false,
          pending_sync: true,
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
    return updated.find((e) => String(e.id) === String(eventId)) || null;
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
