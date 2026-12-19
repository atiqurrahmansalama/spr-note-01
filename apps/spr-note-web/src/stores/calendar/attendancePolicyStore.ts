/**
 * SPR Note — Attendance Restrictions, Timing Policy & Module Impact Store
 */

import { readJSON, writeJSON } from "../coreStore";
import { calendarEventTypesStore } from "./eventTaxonomiesStore";
import { calendarWorkingSchedulesStore } from "./workingSchedulesStore";
import type {
  AttendanceRestrictionEntry,
  AttendanceRestrictionsMap,
  AttendanceTimingPolicy,
} from "./types";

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

  qr_cooldown_seconds: 60,
  qr_allow_plain_id_fallback: true,
  qr_dynamic_ttl_seconds: 60,
  qr_gate_auto_toggle_direction: true,

  effective_from: "2026-01-01",
  history_log: [],
};

const inFlightPolicyFetches = new Map<string, Promise<AttendanceTimingPolicy>>();
const recentPolicyFetchAt = new Map<string, number>();
const POLICY_FETCH_DEDUPE_MS = 10_000;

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
      "qr_cooldown_seconds",
      "qr_allow_plain_id_fallback",
      "qr_dynamic_ttl_seconds",
      "qr_gate_auto_toggle_direction",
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

    let prevSerialized = "";
    try {
      prevSerialized = JSON.stringify(previous);
    } catch {}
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
    let nextSerialized = "";
    try {
      nextSerialized = JSON.stringify(merged);
    } catch {}
    if (prevSerialized && prevSerialized === nextSerialized) {
      return previous;
    }
    writeJSON(key, merged);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("spr_attendance_timing_policy_updated", { detail: merged })
      );
    }
    return merged;
  },
  fetchRemotePolicy: async (tenantId?: string | null): Promise<AttendanceTimingPolicy> => {
    const cacheKey = tenantId || "default";
    const lastFetched = recentPolicyFetchAt.get(cacheKey) || 0;
    if (Date.now() - lastFetched < POLICY_FETCH_DEDUPE_MS) {
      return attendanceTimingPolicyStore.getPolicy(tenantId);
    }
    const existingPromise = inFlightPolicyFetches.get(cacheKey);
    if (existingPromise) {
      return existingPromise;
    }

    const reqPromise = (async () => {
      try {
        const res = await fetch(`/api/v1/attendance/policy/`, {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("spr_auth_token") || ""}`,
            "X-Tenant-Id": tenantId || "",
          },
        });
        if (res.ok) {
          const data = await res.json();
          recentPolicyFetchAt.set(cacheKey, Date.now());
          return attendanceTimingPolicyStore.savePolicy(tenantId, data);
        }
      } catch (err) {
        console.warn("Could not fetch remote attendance policy, using local store:", err);
      } finally {
        inFlightPolicyFetches.delete(cacheKey);
      }
      return attendanceTimingPolicyStore.getPolicy(tenantId);
    })();

    inFlightPolicyFetches.set(cacheKey, reqPromise);
    return reqPromise;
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
    i.toUpperCase().replace(/[\s-]+/g, "_")
  );
  if (normImpacts.includes("ALL")) return true;

  const target = moduleType.toUpperCase().replace(/[\s-]+/g, "_");
  if (target === "CLASS_ATTENDANCE") {
    return (
      normImpacts.includes("CLASS_ATTENDANCE") ||
      normImpacts.includes("STUDENT_ATTENDANCE") ||
      normImpacts.includes("ATTENDANCE")
    );
  }
  if (target === "RESIDENTIAL_ATTENDANCE") {
    return (
      normImpacts.includes("RESIDENTIAL_ATTENDANCE") ||
      normImpacts.includes("STUDENT_ATTENDANCE") ||
      normImpacts.includes("ATTENDANCE")
    );
  }
  if (target === "TEACHER_ATTENDANCE") {
    return (
      normImpacts.includes("TEACHER_ATTENDANCE") ||
      normImpacts.includes("STAFF_ATTENDANCE") ||
      normImpacts.includes("ATTENDANCE")
    );
  }
  if (target === "STAFF_ATTENDANCE") {
    return (
      normImpacts.includes("STAFF_ATTENDANCE") ||
      normImpacts.includes("TEACHER_ATTENDANCE") ||
      normImpacts.includes("STAFF") ||
      normImpacts.includes("ATTENDANCE")
    );
  }

  return normImpacts.includes(target);
}
