/**
 * SPR Note — Cloud Calendar & Weekly Holiday Synchronization Engine
 * =================================================================
 * Two-way offline-first synchronization between backend `AcademicCalendarEvent`
 * + `AttendancePolicySetting` and tenant-scoped `masterCalendarStore`.
 *
 * Ensures PostgreSQL is the authoritative Source of Truth while preserving
 * instant local cache renders and idempotent offline mutation replay.
 */

import {
  getCalendarEvents,
  createCalendarEvent,
  updateCalendarEvent,
  deleteCalendarEvent,
} from "../../api/calendar";
import apiClient from "../../api/axios";
import {
  masterCalendarStore,
  weeklyHolidaysStore,
  calendarEventTypesStore,
  isAutoWeeklyHolidayTitle,
  isAutoWeeklyHolidayDescription,
  WEEKDAY_OPTIONS,
  type CalendarEventRecord,
  type WeeklyHolidaysConfig,
} from "../../stores/calendar";
import {
  EVENT_COLORS,
  resolveCanonicalEventColor,
} from "../../modules/academy/calendar-events/constants/eventColors";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const COLOR_HEX_BY_ID: Record<string, string> = EVENT_COLORS.reduce(
  (acc, item) => {
    acc[item.id] = item.hex;
    return acc;
  },
  {} as Record<string, string>
);

const inflightSyncByTenant = new Map<string, Promise<CalendarEventRecord[]>>();

export function isUuid(value?: string | null): boolean {
  return Boolean(value && UUID_REGEX.test(String(value).trim()));
}

/**
 * Maps frontend event kind / category to canonical backend `AcademicCalendarEvent.event_type`.
 */
function resolveBackendEventType(evt: Partial<CalendarEventRecord>): string {
  const explicit = String(evt.event_type || evt.rawType || evt.type || "").toUpperCase();
  if (
    [
      "PUBLIC_HOLIDAY",
      "INSTITUTIONAL_HOLIDAY",
      "EXAM_PERIOD",
      "VACATION",
      "SPECIAL_EVENT",
      "TRAINING",
    ].includes(explicit)
  ) {
    return explicit;
  }
  if (explicit === "EXAM") return "EXAM_PERIOD";
  if (explicit === "HOLIDAY" || evt.category === "HOLIDAY" || evt.isWeeklyHolidayEvent) {
    return "INSTITUTIONAL_HOLIDAY";
  }
  if (explicit === "TRAINING" || explicit === "WORKSHOP") return "TRAINING";
  return "SPECIAL_EVENT";
}

/**
 * Converts a backend `AcademicCalendarEvent` payload into a frontend `CalendarEventRecord`.
 */
export function mapApiEventToFrontend(apiEvt: Record<string, any>): CalendarEventRecord {
  const canonicalColor = resolveCanonicalEventColor(
    apiEvt.color_id || apiEvt.color_code,
    "eucalyptus"
  );
  const audienceArr = Array.isArray(apiEvt.audience)
    ? apiEvt.audience
    : typeof apiEvt.audience === "string" && apiEvt.audience.trim()
    ? apiEvt.audience.split(",").map((s: string) => s.trim()).filter(Boolean)
    : ["ALL"];

  const untilMode = apiEvt.until_mode || (apiEvt.repeats && !apiEvt.until_date ? "ONGOING" : "DATE");

  return {
    id: String(apiEvt.id),
    clientUid: apiEvt.client_uid || undefined,
    title: apiEvt.title || "",
    description: apiEvt.description || "",
    category: apiEvt.category || "ACADEMIC_EVENT",
    type: apiEvt.raw_type || apiEvt.event_type || "ACADEMIC",
    rawType: apiEvt.raw_type || apiEvt.event_type || "ACADEMIC",
    event_type: apiEvt.event_type || "SPECIAL_EVENT",
    startDate: apiEvt.start_date || "",
    endDate:
      untilMode === "ONGOING" && apiEvt.repeats
        ? ""
        : apiEvt.end_date || apiEvt.start_date || "",
    until: untilMode,
    untilDate: apiEvt.until_date || (untilMode === "DATE" ? apiEvt.end_date || "" : ""),
    startTime: apiEvt.start_time || "",
    endTime: apiEvt.end_time || "",
    isFullDay: apiEvt.is_full_day !== undefined ? Boolean(apiEvt.is_full_day) : true,
    repeats: Boolean(apiEvt.repeats),
    frequency: apiEvt.frequency || "WEEKLY",
    repeatDays: Array.isArray(apiEvt.repeat_days) ? apiEvt.repeat_days : [],
    exceptions: Array.isArray(apiEvt.exceptions) ? apiEvt.exceptions : [],
    priorityRank:
      apiEvt.priority_rank !== undefined && apiEvt.priority_rank !== null
        ? Number(apiEvt.priority_rank)
        : 1,
    color: canonicalColor,
    audience: audienceArr.join(", "),
    impacts:
      Array.isArray(apiEvt.impacts) && apiEvt.impacts.length > 0 ? apiEvt.impacts : ["ALL"],
    timezone: apiEvt.timezone_name || undefined,
    institution_id: apiEvt.institution ? String(apiEvt.institution) : undefined,
    tenant_id: apiEvt.institution ? String(apiEvt.institution) : undefined,
    isWeeklyHolidayEvent: Boolean(apiEvt.is_weekly_holiday_event),
    auto_excuse:
      apiEvt.is_weekly_holiday_event ||
      ["PUBLIC_HOLIDAY", "INSTITUTIONAL_HOLIDAY", "VACATION"].includes(apiEvt.event_type),
    server_synced: true,
    pending_sync: false,
    createdAt: apiEvt.created_at,
    updatedAt: apiEvt.updated_at,
  };
}

/**
 * Converts a frontend `CalendarEventRecord` into backend `AcademicCalendarEventSerializer` payload.
 */
export function mapFrontendEventToApi(evt: Partial<CalendarEventRecord>): Record<string, any> {
  const canonicalColor = resolveCanonicalEventColor(evt.color, "eucalyptus");
  const hexColor = COLOR_HEX_BY_ID[canonicalColor] || "#4E857B";
  const startDate = evt.startDate || new Date().toISOString().split("T")[0];
  const untilMode = evt.until || (evt.repeats && !evt.endDate && !evt.untilDate ? "ONGOING" : "DATE");
  const rawEndDate = untilMode === "ONGOING" ? startDate : evt.untilDate || evt.endDate || startDate;
  const safeEndDate = rawEndDate >= startDate ? rawEndDate : startDate;

  const audienceList = Array.isArray(evt.audience)
    ? evt.audience
    : typeof evt.audience === "string" && evt.audience.trim()
    ? evt.audience.split(",").map((s) => s.trim()).filter(Boolean)
    : ["ALL"];

  const impactsList = Array.isArray(evt.impacts) && evt.impacts.length > 0 ? evt.impacts : ["ALL"];
  const eventType = resolveBackendEventType(evt);
  const affectsStudents =
    impactsList.includes("ALL") ||
    impactsList.includes("class_attendance") ||
    impactsList.includes("CLASS_ATTENDANCE") ||
    impactsList.includes("residential_attendance");
  const affectsStaff =
    impactsList.includes("ALL") ||
    impactsList.includes("teacher_attendance") ||
    impactsList.includes("staff_attendance") ||
    impactsList.includes("STAFF_ATTENDANCE");

  return {
    client_uid: evt.clientUid || (!isUuid(evt.id) ? evt.id : "") || undefined,
    title: evt.title || "Untitled Event",
    description: evt.description || "",
    category: evt.category || "ACADEMIC_EVENT",
    event_type: eventType,
    raw_type: evt.rawType || evt.type || eventType,
    start_date: startDate,
    end_date: safeEndDate,
    start_time: evt.isFullDay ? "" : evt.startTime || "",
    end_time: evt.isFullDay ? "" : evt.endTime || "",
    is_full_day: evt.isFullDay !== undefined ? Boolean(evt.isFullDay) : !evt.startTime && !evt.endTime,
    repeats: Boolean(evt.repeats),
    frequency: evt.frequency || "WEEKLY",
    repeat_days: Array.isArray(evt.repeatDays) ? evt.repeatDays : [],
    until_mode: untilMode,
    until_date: untilMode === "DATE" && evt.untilDate ? evt.untilDate : null,
    exceptions: Array.isArray(evt.exceptions) ? evt.exceptions : [],
    priority_rank:
      evt.priorityRank !== undefined && evt.priorityRank !== null ? Number(evt.priorityRank) : 1,
    audience: audienceList,
    impacts: impactsList,
    timezone_name: evt.timezone || "",
    is_weekly_holiday_event: Boolean(evt.isWeeklyHolidayEvent),
    affects_students: affectsStudents,
    affects_staff: affectsStaff,
    color_code: hexColor,
    color_id: canonicalColor,
  };
}

/**
 * Fetches authoritative calendar events from PostgreSQL for `tenantId` and
 * reconciles them cleanly into `masterCalendarStore`, purging any stale
 * legacy demo entries while keeping offline pending mutations intact.
 */
export async function syncCalendarEventsFromServer(
  tenantId?: string | null
): Promise<CalendarEventRecord[]> {
  if (!tenantId || tenantId === "default" || tenantId === "ALL") {
    return masterCalendarStore.getEvents(tenantId);
  }
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return masterCalendarStore.getEvents(tenantId);
  }

  const cacheKey = String(tenantId);
  const existingInflight = inflightSyncByTenant.get(cacheKey);
  if (existingInflight) {
    return existingInflight;
  }

  const run = (async () => {
    try {
      const response = await getCalendarEvents({ tenant_id: cacheKey });
      const rawList = Array.isArray(response)
        ? response
        : Array.isArray(response?.results)
        ? response.results
        : null;

      if (!rawList) {
        return masterCalendarStore.getEvents(tenantId);
      }

      const rawServerEvents = rawList.map(mapApiEventToFrontend);
      // Deduplicate recurring Weekly Holiday events per tenant (prefer exact tenant clientUid over legacy _ALL)
      const preferredWeeklyUid = `weekly_holidays_sync_${tenantId}`;
      const seenWeekly = rawServerEvents.filter((e) => e.isWeeklyHolidayEvent);
      const canonicalWeekly =
        seenWeekly.find((e) => e.clientUid === preferredWeeklyUid) || seenWeekly[0] || null;
      const serverEvents = rawServerEvents.filter(
        (e) => !e.isWeeklyHolidayEvent || (canonicalWeekly && String(e.id) === String(canonicalWeekly.id))
      );

      const serverIds = new Set(serverEvents.map((e) => String(e.id)));
      const serverClientUids = new Set(
        serverEvents.map((e) => e.clientUid).filter(Boolean) as string[]
      );

      // Preserve genuinely offline-created pending items not yet persisted in cloud DB
      // Never retain a duplicate local weekly holiday if the server already returned one
      const hasServerWeekly = Boolean(canonicalWeekly);
      const localEvents = masterCalendarStore.getEvents(tenantId);
      const pendingLocals = localEvents.filter(
        (evt) =>
          evt.pending_sync === true &&
          !serverIds.has(String(evt.id)) &&
          !(evt.clientUid && serverClientUids.has(evt.clientUid)) &&
          !(hasServerWeekly && evt.isWeeklyHolidayEvent)
      );

      const reconciled = [...serverEvents, ...pendingLocals];
      masterCalendarStore.saveEvents(tenantId, reconciled);
      calendarEventTypesStore.reconcileCalendarEventsIntoEventTypes(tenantId, reconciled);

      // Keep local weekly holiday config aligned if server holds an active weekly holiday event
      const weeklyEvent = serverEvents.find((e) => e.isWeeklyHolidayEvent);
      if (weeklyEvent && Array.isArray(weeklyEvent.repeatDays) && weeklyEvent.repeatDays.length > 0) {
        const dayIndexToCode: Record<number, string> = {
          0: "SUNDAY",
          1: "MONDAY",
          2: "TUESDAY",
          3: "WEDNESDAY",
          4: "THURSDAY",
          5: "FRIDAY",
          6: "SATURDAY",
        };
        const codes = Array.from(
          new Set(weeklyEvent.repeatDays.map((d) => dayIndexToCode[d]).filter(Boolean))
        );
        if (codes.length > 0) {
          const currentHol = weeklyHolidaysStore.getHolidays(tenantId);
          const normCurrent = [...(currentHol.weekendDays || [])].map((d) => String(d).toUpperCase()).sort();
          const normIncoming = [...codes].sort();
          if (JSON.stringify(normCurrent) !== JSON.stringify(normIncoming)) {
            const storageKey = `spr_weekly_holidays_${tenantId}`;
            try {
              const nextHol = { ...currentHol, weekendDays: codes };
              localStorage.setItem(storageKey, JSON.stringify(nextHol));
              window.dispatchEvent(
                new CustomEvent("spr_weekly_holidays_updated", {
                  detail: nextHol,
                })
              );
            } catch {}
          }
        }
      }

      return reconciled;
    } catch (err) {
      console.warn("[CalendarSync] Cloud fetch skipped/failed, keeping local cache:", err);
      return masterCalendarStore.getEvents(tenantId);
    } finally {
      inflightSyncByTenant.delete(cacheKey);
    }
  })();

  inflightSyncByTenant.set(cacheKey, run);
  return run;
}

/**
 * Pushes a created or updated local calendar event to the backend REST API.
 */
export async function pushCalendarEventToServer(
  tenantId: string | null | undefined,
  savedLocal: CalendarEventRecord | CalendarEventRecord[] | null
): Promise<void> {
  if (!tenantId || tenantId === "default" || !savedLocal) return;
  if (typeof navigator !== "undefined" && !navigator.onLine) return;

  const list = Array.isArray(savedLocal) ? savedLocal : [savedLocal];
  for (const evt of list) {
    if (!evt || !evt.id) continue;
    try {
      const payload = mapFrontendEventToApi(evt);
      let serverRes: any = null;
      if (isUuid(evt.id) && evt.server_synced) {
        serverRes = await updateCalendarEvent(evt.id, payload);
      } else {
        serverRes = await createCalendarEvent(payload);
      }
      if (serverRes?.id) {
        const canonical = mapApiEventToFrontend(serverRes);
        const current = masterCalendarStore.getEvents(tenantId);
        let foundExisting = false;
        const replaced = current.map((item) => {
          const isMatch =
            String(item.id) === String(evt.id) ||
            (Boolean(canonical.clientUid) && item.clientUid === canonical.clientUid) ||
            (canonical.isWeeklyHolidayEvent &&
              item.isWeeklyHolidayEvent &&
              Boolean(canonical.clientUid) &&
              canonical.clientUid === `weekly_holidays_sync_${tenantId}`);
          if (isMatch) {
            foundExisting = true;
            return canonical;
          }
          return item;
        });
        const finalEvents = foundExisting ? replaced : [canonical, ...replaced];
        masterCalendarStore.saveEvents(tenantId, finalEvents);
        calendarEventTypesStore.reconcileCalendarEventsIntoEventTypes(tenantId, finalEvents);

        if (canonical.isWeeklyHolidayEvent && Array.isArray(canonical.repeatDays) && canonical.repeatDays.length > 0) {
          const dayIndexToCode: Record<number, string> = {
            0: "SUNDAY",
            1: "MONDAY",
            2: "TUESDAY",
            3: "WEDNESDAY",
            4: "THURSDAY",
            5: "FRIDAY",
            6: "SATURDAY",
          };
          const codes = Array.from(
            new Set(canonical.repeatDays.map((d) => dayIndexToCode[d]).filter(Boolean))
          );
          if (codes.length > 0) {
            const currentHol = weeklyHolidaysStore.getHolidays(tenantId);
            const nextHol = { ...currentHol, weekendDays: codes };
            try {
              localStorage.setItem(`spr_weekly_holidays_${tenantId}`, JSON.stringify(nextHol));
              window.dispatchEvent(
                new CustomEvent("spr_weekly_holidays_updated", { detail: nextHol })
              );
            } catch {}
          }
        }
      }
    } catch (err) {
      console.warn("[CalendarSync] Failed to push event to server, flagged offline:", err);
    }
  }
}

/**
 * Deletes (or updates scoped recurrence on) an event in the backend PostgreSQL DB.
 */
export async function syncCalendarDeleteToServer(
  tenantId: string | null | undefined,
  eventId: string,
  options: Record<string, any> = {}
): Promise<void> {
  if (!tenantId || tenantId === "default" || !eventId) return;
  if (typeof navigator !== "undefined" && !navigator.onLine) return;

  const scope = options?.deleteScope || options?.scope || "ALL_EVENTS";
  if (scope === "THIS_EVENT" || scope === "THIS_AND_FOLLOWING") {
    const updated = masterCalendarStore.getEvents(tenantId).find((e) => String(e.id) === String(eventId));
    if (updated && isUuid(updated.id)) {
      try {
        await updateCalendarEvent(updated.id, mapFrontendEventToApi(updated));
      } catch (err) {
        console.warn("[CalendarSync] Scoped recurring delete sync failed:", err);
      }
      return;
    }
  }

  if (isUuid(eventId)) {
    try {
      await deleteCalendarEvent(eventId);
    } catch (err) {
      console.warn("[CalendarSync] Cloud delete failed:", err);
    }
  }
}

/**
 * Synchronizes weekly holiday settings to `AttendancePolicySetting` AND updates
 * the ongoing recurring `Weekly Holiday` `AcademicCalendarEvent` in the cloud DB.
 */
export async function syncWeeklyHolidayToServer(
  tenantId: string | null | undefined,
  holidayConfig: WeeklyHolidaysConfig
): Promise<void> {
  if (!tenantId || tenantId === "default") return;
  if (typeof navigator !== "undefined" && !navigator.onLine) return;

  try {
    await apiClient.post("/api/v1/attendance/policy/", {
      weekend_days: holidayConfig.weekendDays || [],
      auto_excuse_holidays: Boolean(holidayConfig.affectsAttendance),
    });
  } catch (err) {
    console.warn("[CalendarSync] Failed to sync attendance policy weekend_days:", err);
  }

  const syncClientUid = `weekly_holidays_sync_${tenantId}`;
  const existing = masterCalendarStore
    .getEvents(tenantId)
    .find((e) => e.isWeeklyHolidayEvent || e.clientUid === syncClientUid);

  if (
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
      .map((code) => dayMap[String(code).toUpperCase().trim()])
      .filter((n): n is number => n !== undefined);
    const dayLabels = holidayConfig.weekendDays
      .map((code) => WEEKDAY_OPTIONS.find((w) => w.code === code)?.label || code)
      .join(", ");

    const nextTitle =
      existing && !isAutoWeeklyHolidayTitle(existing.title)
        ? existing.title
        : `Weekly Holiday (${dayLabels})`;
    const nextDescription =
      existing && !isAutoWeeklyHolidayDescription(existing.description)
        ? existing.description
        : `Official recurring weekly holiday on ${dayLabels} with automatic attendance excuse.`;

    const eventPayload: CalendarEventRecord = {
      ...(existing || {}),
      id: existing?.id || syncClientUid,
      clientUid: existing?.clientUid || syncClientUid,
      title: nextTitle,
      category: existing?.category || "HOLIDAY",
      event_type: existing?.event_type || "INSTITUTIONAL_HOLIDAY",
      color: existing?.color || "radicchio",
      audience: existing?.audience || "ALL",
      startDate: existing?.startDate || `${new Date().getFullYear()}-01-01`,
      isFullDay: existing?.isFullDay !== undefined ? existing.isFullDay : true,
      repeats: true,
      frequency: existing?.frequency || "WEEKLY",
      repeatDays: dayNumbers,
      until: existing?.until || "ONGOING",
      untilDate: existing?.untilDate,
      endDate: existing?.endDate,
      priorityRank: existing?.priorityRank ?? 2,
      impacts:
        Array.isArray(existing?.impacts) && existing.impacts.length > 0
          ? existing.impacts
          : ["ALL"],
      description: nextDescription,
      isWeeklyHolidayEvent: true,
      auto_excuse: true,
      pending_sync: !existing?.server_synced,
    };

    // Ensure masterCalendarStore reflects the latest weekly holiday immediately even before network completes
    const currentAll = masterCalendarStore.getEvents(tenantId);
    const filteredOthers = currentAll.filter(
      (e) => !e.isWeeklyHolidayEvent && e.clientUid !== syncClientUid && e.id !== syncClientUid
    );
    masterCalendarStore.saveEvents(tenantId, [eventPayload, ...filteredOthers]);

    await pushCalendarEventToServer(tenantId, eventPayload);
    calendarEventTypesStore.reconcileCalendarEventsIntoEventTypes(tenantId);
  } else if (existing && isUuid(existing.id)) {
    await syncCalendarDeleteToServer(tenantId, existing.id, { deleteScope: "ALL_EVENTS" });
  }
}
