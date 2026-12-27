import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import CustomSelect from "../../../../components/ui/CustomSelect";
import CustomInput from "../../../../components/ui/custom-input";
import CustomButton from "../../../../components/ui/CustomButton";
import {
  SaveIcon,
  ChevronIcon,
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  UsersIcon,
} from "../../../../components/ui/Icons";
import ReusableCalendar from "../../../../components/common/ReusableCalendar";
import {
  calendarEventTypesStore,
  calendarEventKindsStore,
  calendarWorkingSchedulesStore,
  DEFAULT_SYSTEM_IMPACT_SCOPES,
  masterCalendarStore,
  calendarSettings,
  getDynamicPriorityRankOptions,
} from "../../../../utils/localStore";
import {
  attendanceEventRestrictionsStore,
  expandSettingsScopesToModules,
  normalizeAttendanceModuleKey,
  type AttendanceModuleKey,
} from "../../../../stores/calendar";
import {
  AttendanceScopeSelect,
  ALL_ATTENDANCE_SCOPES,
  type AttendanceScopeKey,
} from "../../../../components/selectors";
import { useTenant } from "../../../../context/TenantContext";
import { useToast } from "../../../../context/ToastContext";
import { useRightSidebar } from "../../../../context/RightSidebarContext";
import { fetchWithAuth } from "../../../../utils/authService";
import { DrawerContainer, DrawerSection, DrawerFooter } from "../../../../components/layout";
import { EVENT_COLORS, EVENT_COLOR_CATEGORIES, resolveCanonicalEventColor } from "../constants/eventColors";
import { useCalendarTranslation } from "../locales";

export { EVENT_COLORS };

import {
  CalendarDateTimeSection,
  InlineTimePicker,
  UntilWhenPicker,
  formatTime12,
} from "./common/CalendarDateTimeSection";

export { InlineTimePicker, UntilWhenPicker, formatTime12 };

import EventColorPickerDropdown from "./EventColorPickerDropdown";
export { EventColorPickerDropdown };

export function resolveEventFormColor(
  evt: any,
  targetCategory?: string,
  kinds: any[] = [],
  types: any[] = []
): string {
  if (evt?.color) {
    return resolveCanonicalEventColor(evt.color);
  }
  const matchedType = (types || []).find(
    (t) => t.id === evt?.eventTypeId || t.name === evt?.title || t.code === evt?.code
  );
  const rawType = matchedType?.type || evt?.type || evt?.event_type || evt?.kind || evt?.category || targetCategory;
  if (rawType) {
    const matchedKind = (kinds || []).find(
      (k) => k.value === rawType || k.id === rawType || String(k.value).toUpperCase() === String(rawType).toUpperCase()
    );
    if (matchedKind?.color) {
      return resolveCanonicalEventColor(matchedKind.color);
    }
  }
  if (rawType === "WORKING_HOURS" || targetCategory === "WORKING_HOURS") return "blueberry";
  if (rawType === "HOLIDAY") return "radicchio";
  if (rawType === "EXAM") return "flamingo";
  if (rawType === "MEETING") return "peacock";
  if (rawType === "ACTIVITY") return "amethyst";
  if (rawType === "GENERAL") return "cocoa";
  return "eucalyptus";
}

export interface TimeScheduleFormData {
  title: string;
  category: string;
  type?: string;
  eventTypeId?: string;
  audience: string[];
  impacts: string[];
  priorityRank: number;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  timezone: string;
  repeats: boolean;
  repeatDays: number[];
  frequency: string;
  until: string;
  untilDate: string;
  isFullDay: boolean;
  description: string;
  color: string;
  [key: string]: any;
}

export interface EventTitleOption {
  id?: string;
  value: string;
  label: string;
  typeLabel?: string;
  category: string;
  type?: string;
  color?: string;
  repeats?: boolean;
  description?: string;
}

export default function TimeScheduleDrawerForm({
  event = null,
  initialDate = '',
  defaultCategory = "WORKING_HOURS",
  defaultImpacts = null,
  formId = "time-schedule-drawer-form",
  onSave = null,
  onSaveSuccess = null,
  onCancel = null,
}: {
  event?: any;
  initialDate?: string;
  defaultCategory?: string;
  defaultImpacts?: string[] | null;
  formId?: string;
  onSave?: ((payload: any) => void) | null;
  onSaveSuccess?: ((payload: any) => void) | null;
  onCancel?: (() => void) | null;
}) {
  const { activeTenantId } = useTenant();
  const { showToast } = useToast() as any;
  const { t, formatNumber } = useCalendarTranslation();
  const navigate = useNavigate();
  const { closeDrawer } = useRightSidebar();
  const [validationErrors, setValidationErrors] = useState<{ title?: string; startDate?: string }>({});
  const [eventTypes, setEventTypes] = useState(() => calendarEventTypesStore.getEventTypes(activeTenantId));
  const [eventKinds, setEventKinds] = useState(() => calendarEventKindsStore.getKinds(activeTenantId));
  const [workingSchedules, setWorkingSchedules] = useState(() => calendarWorkingSchedulesStore.getSchedules(activeTenantId));
  const [availableRoles, setAvailableRoles] = useState(() => {
    try {
      const key = activeTenantId ? `spr_local_roles_${activeTenantId}_v1` : "spr_local_roles_v1";
      const saved = localStorage.getItem(key);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.filter((r) => {
            const code = String(r.code || "").toUpperCase();
            const name = String(r.name || "").toLowerCase();
            return !code.includes("SUPER") && !name.includes("super") && !r.is_superadmin;
          });
        }
      }
    } catch {
      // ignore
    }
    return [
      { code: "TEACHER", name: "Teachers & Faculty" },
      { code: "STUDENT", name: "Students" },
      { code: "GUARDIAN", name: "Guardians & Parents" },
      { code: "STAFF", name: "General Staff" },
      { code: "ADMIN", name: "Administration" },
    ];
  });

  // Fetch dynamic types, kinds, working schedules, and user roles from backend API / active institution
  useEffect(() => {
    let isMounted = true;
    const loadTypes = () => {
      const types = calendarEventTypesStore.getEventTypes(activeTenantId);
      const kinds = calendarEventKindsStore.getKinds(activeTenantId);
      const schedules = calendarWorkingSchedulesStore.getSchedules(activeTenantId);
      if (isMounted) {
        setEventTypes(types || []);
        setEventKinds(kinds || []);
        setWorkingSchedules(schedules || []);
      }
    };
    loadTypes();

    const fetchRoles = async () => {
      try {
        const tenantQuery = activeTenantId ? `?tenant_id=${encodeURIComponent(activeTenantId)}` : "";
        let res = await fetchWithAuth(`/api/v1/roles/${tenantQuery}`);
        if (!res.ok) res = await fetchWithAuth(`/api/roles/${tenantQuery}`);
        if (res.ok) {
          const data = await res.json();
          const list = Array.isArray(data) ? data : data.results || [];
          if (isMounted && list.length > 0) {
            // Strict Tenant Scoping & Exclusion of Super Admin (Tenant Isolation)
            const filtered = list.filter((r: any) => {
              const code = String(r.code || "").toUpperCase();
              const name = String(r.name || "").toLowerCase();
              if (code.includes("SUPER") || name.includes("super") || r.is_superadmin) {
                return false;
              }
              if (r.tenant_id && activeTenantId && String(r.tenant_id) !== String(activeTenantId)) {
                return false;
              }
              return true;
            });

            if (filtered.length > 0) {
              setAvailableRoles(filtered);
              const key = activeTenantId ? `spr_local_roles_${activeTenantId}_v1` : "spr_local_roles_v1";
              localStorage.setItem(key, JSON.stringify(filtered));
              return;
            }
          }
        }
      } catch {
        // Fallback to local store or defaults
      }
    };
    fetchRoles();

    window.addEventListener("spr_calendar_event_types_updated", loadTypes);
    window.addEventListener("spr_calendar_event_kinds_updated", loadTypes);
    window.addEventListener("spr_calendar_working_schedules_updated", loadTypes);
    return () => {
      isMounted = false;
      window.removeEventListener("spr_calendar_event_types_updated", loadTypes);
      window.removeEventListener("spr_calendar_event_kinds_updated", loadTypes);
      window.removeEventListener("spr_calendar_working_schedules_updated", loadTypes);
    };
  }, [activeTenantId]);

  // Dynamic Audience Options based strictly on the active academy's roles (Zero Super Admin)
  const audienceOptions = useMemo(() => {
    const opts = [
      { value: "ALL", label: t("allRoles", "All Roles") },
    ];
    availableRoles.forEach((r) => {
      const code = r.code || r.name;
      const rawName = r.name || r.code;
      const upperCode = String(code || "").toUpperCase();
      const lowerName = String(rawName || "").toLowerCase();

      // Zero-Trust Security: Ensure Super Admin is never exposed
      if (upperCode.includes("SUPER") || lowerName.includes("super") || r.is_superadmin) {
        return;
      }

      if (code && !opts.some((o) => o.value === code)) {
        // Clean role name without any bracket data (e.g. "Student (STUDENT)" -> "Student")
        const cleanName = String(rawName).replace(/\s*\([^)]*\)/g, "").trim() || code;
        opts.push({
          value: code,
          label: cleanName,
        });
      }
    });
    return opts;
  }, [availableRoles, t]);

  const collapseModulesToScopes = useCallback((modules: AttendanceModuleKey[]): AttendanceScopeKey[] => {
    const result: AttendanceScopeKey[] = [];
    if (modules.includes("class_attendance") || modules.includes("teacher_attendance")) {
      result.push("class_attendance");
    }
    if (modules.includes("residential_attendance")) {
      result.push("residential_attendance");
    }
    if (modules.includes("staff_attendance")) {
      result.push("staff_attendance");
    }
    return result;
  }, []);

  const resolveSelectedAttendanceScopes = useCallback((impactsList: string[]): AttendanceScopeKey[] => {
    if (!Array.isArray(impactsList) || impactsList.length === 0) return [];
    if (impactsList.some((x) => String(x).toUpperCase() === "ALL")) {
      return [...ALL_ATTENDANCE_SCOPES];
    }
    const mapped = impactsList
      .map((x) => normalizeAttendanceModuleKey(x))
      .filter((k): k is AttendanceModuleKey => k !== "ALL");
    return collapseModulesToScopes(Array.from(new Set(mapped)));
  }, [collapseModulesToScopes]);

  const normalizeImpacts = (rawList, scopes = []) => {
    if (!Array.isArray(rawList)) return ["ALL"];
    if (rawList.length === 0) return ["ALL"];
    if (rawList.includes("ALL")) return ["ALL"];
    return rawList.map((val) => {
      const str = String(val).toLowerCase();
      const matched = (scopes || []).find((s) => s.id === val || s.code === val || (s.code && s.code.toLowerCase() === str) || (s.id && s.id.toLowerCase() === str));
      return matched ? (matched.id || matched.code) : val;
    });
  };

  const calendarEvents = useMemo(() => {
    return masterCalendarStore.getEvents(activeTenantId) || [];
  }, [activeTenantId]);

  const [formData, setFormData] = useState<TimeScheduleFormData>(() => {
    if (event) {
      let initialAudience = ["ALL"];
      if (Array.isArray(event.audience)) {
        initialAudience = event.audience;
      } else if (typeof event.audience === "string" && event.audience.trim()) {
        initialAudience = event.audience.split(",").map((s) => s.trim()).filter(Boolean);
      }

      let rawImpacts = ["ALL"];
      if (event.impacts) {
        if (Array.isArray(event.impacts)) {
          rawImpacts = event.impacts;
        } else if (typeof event.impacts === "string" && event.impacts.trim()) {
          rawImpacts = event.impacts.split(",").map((s) => s.trim()).filter(Boolean);
        }
      }

      const initialImpacts = normalizeImpacts(rawImpacts, DEFAULT_SYSTEM_IMPACT_SCOPES);
      const initialColor = resolveEventFormColor(event, event.category || defaultCategory, eventKinds, eventTypes);

      return {
        title: event.title || "",
        category: event.category || defaultCategory,
        type: event.type || (event.category === "WORKING_HOURS" ? "WORKING_HOURS" : "ACADEMIC"),
        audience: initialAudience.length > 0 ? initialAudience : ["ALL"],
        impacts: initialImpacts.length > 0 ? initialImpacts : ["ALL"],
        priorityRank: event.priorityRank !== undefined && event.priorityRank !== null
          ? Number(event.priorityRank)
          : (event.rank !== undefined ? Number(event.rank) : 1),
        startDate: event.startDate || new Date().toISOString().split("T")[0],
        endDate: event.endDate || "",
        startTime: event.startTime || "09:00",
        endTime: event.endTime || "17:00",
        timezone: event.timezone || (calendarSettings.getTimezone ? calendarSettings.getTimezone() : "UTC"),
        repeats: Boolean(event.repeats),
        repeatDays: event.repeatDays || [0, 1, 2, 3, 4],
        frequency: event.frequency || "WEEKLY",
        until: event.until || (event.endDate ? "DATE" : "ONGOING"),
        untilDate: event.untilDate || event.endDate || "",
        isFullDay: Boolean(event.isFullDay || (!event.startTime && !event.endTime)),
        description: event.description || "",
        color: initialColor,
      };
    }
    const initialEventsList = masterCalendarStore.getEvents(activeTenantId) || [];
    const initialTitle = defaultCategory === "WORKING_HOURS"
      ? (workingSchedules?.[0]?.name || "")
      : (eventTypes?.[0]?.name || "");
    const initialColor = resolveEventFormColor({ title: initialTitle }, defaultCategory, eventKinds, eventTypes);
    const initialImpacts =
      Array.isArray(defaultImpacts) && defaultImpacts.length > 0
        ? normalizeImpacts(defaultImpacts, DEFAULT_SYSTEM_IMPACT_SCOPES)
        : ["ALL"];

    return {
      title: initialTitle,
      category: defaultCategory,
      type: defaultCategory === "WORKING_HOURS" ? "WORKING_HOURS" : "ACADEMIC",
      audience: ["ALL"],
      impacts: initialImpacts,
      priorityRank: initialEventsList.length + 1,
      startDate: initialDate || new Date().toISOString().split("T")[0],
      endDate: "",
      startTime: "09:00",
      endTime: "12:30",
      timezone: calendarSettings.getTimezone ? calendarSettings.getTimezone() : "UTC",
      repeats: false,
      repeatDays: [0, 1, 2, 3, 4],
      frequency: "WEEKLY",
      until: "ONGOING",
      untilDate: "",
      isFullDay: false,
      description: "",
      color: initialColor,
    };
  });

  // System Impact Options: Initially show ONLY "Attendance". Once Attendance is checked,
  // reveal the 3 specific attendance scopes inside the exact same dropdown (zero duplicate boxes).
  const isWorkingHours = formData.category === "WORKING_HOURS";

  const hasAttendanceChecked = useMemo(() => {
    if (isWorkingHours) return false;
    if (!Array.isArray(formData.impacts) || formData.impacts.length === 0) return false;
    return formData.impacts.some((x) => {
      const upper = String(x).toUpperCase();
      return upper === "ALL" || ALL_ATTENDANCE_SCOPES.includes(String(x) as AttendanceScopeKey);
    });
  }, [formData.impacts, isWorkingHours]);

  const impactOptions = useMemo(() => {
    if (isWorkingHours) return [];
    const opts: Array<{
      value: string;
      label: string;
      badge: string;
      description?: string;
      indent?: boolean;
      checked?: boolean;
    }> = [
      {
        value: "ALL",
        label: t("attendanceCategoryLabel", "Attendance"),
        badge: "",
        description: "",
        checked: hasAttendanceChecked,
      },
    ];
    if (hasAttendanceChecked) {
      DEFAULT_SYSTEM_IMPACT_SCOPES.forEach((s) => {
        const code = s.id || s.code;
        const localizedName = t(`impact_${s.id}`, s.name || s.code);
        if (code && !opts.some((o) => o.value === code)) {
          opts.push({
            value: code,
            label: localizedName,
            badge: localizedName,
            description: "",
            indent: true,
          });
        }
      });
    }
    return opts;
  }, [hasAttendanceChecked, isWorkingHours, t]);

  const priorityRankOptions = useMemo(() => {
    const rawOptions = getDynamicPriorityRankOptions(calendarEvents, event?.id, formData.priorityRank);
    return rawOptions.map((opt) => {
      const rankNum = formatNumber(opt.value, { useGrouping: false });
      const existingAtRank = calendarEvents.find(
        (e: any) => Number(e.priorityRank || e.rank) === Number(opt.value) && String(e.id) !== String(event?.id)
      );
      const localizedLabel = t("priorityRankLabel", "Rank {{rank}}", { rank: rankNum });
      const localizedDesc = existingAtRank
        ? t("priorityRankAssigned", "Currently assigned to: {{title}}", { title: existingAtRank.title })
        : Number(opt.value) === 1
        ? t("priorityRankHighest", "Highest precedence — overrides all coinciding events on the same day")
        : t("priorityRankLevel", "Priority Level {{rank}}", { rank: rankNum });
      return {
        ...opt,
        label: localizedLabel,
        badge: localizedLabel,
        description: localizedDesc,
      };
    });
  }, [calendarEvents, event?.id, formData.priorityRank, t, formatNumber]);

  const prevEventIdRef = useRef(event?.id);
  const prevInitialDateRef = useRef(initialDate);

  // Re-sync form state when event or target initial date changes
  useEffect(() => {
    if (event) {
      if (prevEventIdRef.current !== event.id || prevInitialDateRef.current !== initialDate) {
        prevEventIdRef.current = event.id;
        prevInitialDateRef.current = initialDate;

        let initialAudience = ["ALL"];
        if (Array.isArray(event.audience)) {
          initialAudience = event.audience;
        } else if (typeof event.audience === "string" && event.audience.trim()) {
          initialAudience = event.audience.split(",").map((s) => s.trim()).filter(Boolean);
        }

        let rawImpacts = ["ALL"];
        if (event.impacts) {
          if (Array.isArray(event.impacts)) {
            rawImpacts = event.impacts;
          } else if (typeof event.impacts === "string" && event.impacts.trim()) {
            rawImpacts = event.impacts.split(",").map((s) => s.trim()).filter(Boolean);
          }
        }

        const initialImpacts = normalizeImpacts(rawImpacts, DEFAULT_SYSTEM_IMPACT_SCOPES);
        const initialColor = resolveEventFormColor(event, event.category || defaultCategory, eventKinds, eventTypes);

        setFormData({
          title: event.title || "",
          category: event.category || defaultCategory,
          audience: initialAudience.length > 0 ? initialAudience : ["ALL"],
          impacts: initialImpacts.length > 0 ? initialImpacts : ["ALL"],
          priorityRank: event.priorityRank !== undefined && event.priorityRank !== null
            ? Number(event.priorityRank)
            : (event.rank !== undefined ? Number(event.rank) : 1),
          startDate: event.startDate || initialDate || new Date().toISOString().split("T")[0],
          endDate: event.endDate || "",
          startTime: event.startTime || "09:00",
          endTime: event.endTime || "17:00",
          timezone: event.timezone || (calendarSettings.getTimezone ? calendarSettings.getTimezone() : "UTC"),
          repeats: Boolean(event.repeats),
          repeatDays: event.repeatDays || [0, 1, 2, 3, 4],
          frequency: event.frequency || "WEEKLY",
          until: event.until || (event.endDate ? "DATE" : "ONGOING"),
          untilDate: event.untilDate || event.endDate || "",
          isFullDay: Boolean(event.isFullDay || (!event.startTime && !event.endTime)),
          description: event.description || "",
          color: initialColor,
        });
      }
    } else {
      // Add mode: sync initialDate if it changes
      if (initialDate && prevInitialDateRef.current !== initialDate) {
        prevInitialDateRef.current = initialDate;
        setFormData((prev) => ({
          ...prev,
          startDate: initialDate,
        }));
      }
    }
  }, [event, initialDate, defaultCategory, eventKinds, eventTypes]);

  const eventTitleOptions = useMemo<EventTitleOption[]>(() => {
    const isWorkingHoursCategory = formData.category === "WORKING_HOURS";

    if (isWorkingHoursCategory) {
      const activeSchedules = (workingSchedules || []).filter((ws: any) => ws.is_active !== false);

      const opts: EventTitleOption[] = activeSchedules.map((ws: any) => ({
        id: ws.id,
        value: ws.name,
        label: ws.name,
        typeLabel: ws.type || t("workingHoursLabel", "Working Hours"),
        category: "WORKING_HOURS",
        type: "WORKING_HOURS",
        color: resolveCanonicalEventColor(ws.color, "blueberry"),
        repeats: false,
        description: ws.description || "",
      }));

      if (formData.title && !opts.some((o) => o.value === formData.title)) {
        opts.unshift({
          id: formData.title,
          value: formData.title,
          label: formData.title,
          typeLabel: t("workingHoursLabel", "Working Hours"),
          category: "WORKING_HOURS",
          type: "WORKING_HOURS",
          color: resolveCanonicalEventColor(formData.color, "blueberry"),
          repeats: false,
          description: "",
        });
      }
      return opts;
    }

    // Dynamic Academic Event Categories from Developer Tools
    const kindsMap: Record<string, string> = {
      ACADEMIC: t("catAcademic", "Academic"),
      HOLIDAY: t("catHoliday", "Holiday"),
      EXAM: t("catExam", "Exam"),
      MEETING: t("catMeeting", "Meeting"),
      ACTIVITY: t("catActivity", "Sports & Cultural"),
      GENERAL: t("catGeneral", "General"),
    };
    const kindsColorMap: Record<string, string> = {
      ACADEMIC: "eucalyptus",
      HOLIDAY: "radicchio",
      EXAM: "flamingo",
      MEETING: "peacock",
      ACTIVITY: "amethyst",
      GENERAL: "cocoa",
    };

    (eventKinds || []).forEach((k: any) => {
      const key = k.value || k.id;
      if (key) {
        kindsMap[key] = k.label || k.name || key;
        if (k.color) kindsColorMap[key] = resolveCanonicalEventColor(k.color);
      }
    });

    const activeEvents = (eventTypes || []).filter((et: any) => et.is_active !== false);
    const baseList = activeEvents;

    const opts: EventTitleOption[] = baseList.map((et: any) => {
      const rawType = et.type || et.category || "ACADEMIC";
      const typeLabel = kindsMap[rawType] || (rawType ? rawType.replace(/_/g, " ") : t("academicEventLabel", "Academic Event"));
      const dynamicColor = resolveCanonicalEventColor(kindsColorMap[rawType], "eucalyptus");

      return {
        id: et.id,
        value: et.name,
        label: et.name,
        typeLabel,
        category: "ACADEMIC_EVENT",
        type: rawType,
        color: dynamicColor,
        repeats: false,
        description: et.description || "",
      };
    });

    if (formData.title && !opts.some((o) => o.value === formData.title)) {
      const currentKind = (eventKinds || []).find(
        (k: any) => k.value === formData.type || k.id === formData.type || k.value === formData.category || k.id === formData.category
      );
      opts.unshift({
        id: formData.title,
        value: formData.title,
        label: formData.title,
        typeLabel:
          currentKind?.label ||
          (formData.category === "WORKING_HOURS"
            ? t("workingHoursLabel", "Working Hours")
            : t("academicEventLabel", "Academic Event")),
        category: formData.category,
        type: formData.type || (formData.category === "WORKING_HOURS" ? "WORKING_HOURS" : "ACADEMIC"),
        color: resolveCanonicalEventColor(formData.color || currentKind?.color, "eucalyptus"),
        repeats: false,
        description: "",
      });
    }
    return opts;
  }, [workingSchedules, eventTypes, eventKinds, formData.title, formData.category, formData.type, formData.color, t]);

  const isRecurringOrMultiDay = Boolean(
    event && (event.repeats || (event.endDate && event.endDate !== event.startDate))
  );
  const effectiveTargetDate = initialDate || (event ? event.startDate : formData.startDate) || new Date().toISOString().split("T")[0];
  const [editScope, setEditScope] = useState("ALL_EVENTS"); // "ALL_EVENTS" | "THIS_EVENT" | "THIS_AND_FOLLOWING"

  // Attendance Off scopes synced with Institution Settings -> Attendance Off Events (3 canonical scopes; empty = active)
  const [attendanceOffScopes, setAttendanceOffScopes] = useState<AttendanceScopeKey[]>(() => {
    if (event) {
      const isOff = attendanceEventRestrictionsStore.isAttendanceDisabledForEvent(activeTenantId, event);
      if (!isOff) return [];
      const existingMods = attendanceEventRestrictionsStore.getDisabledModulesForEvent(activeTenantId, event);
      return collapseModulesToScopes(existingMods);
    }
    const typeCode = String(formData.type || formData.category || "").toUpperCase();
    const typeMods = attendanceEventRestrictionsStore.getDisabledModulesForType(activeTenantId, typeCode);
    return collapseModulesToScopes(typeMods);
  });

  const hasAttendanceImpactSelected = useMemo(() => {
    return Array.isArray(formData.impacts) && formData.impacts.length > 0;
  }, [formData.impacts]);

  const editScopeOptions = useMemo(() => {
    return [
      {
        value: "THIS_EVENT",
        label: t("editScopeThisDay", "This day only ({{date}})", { date: effectiveTargetDate }),
        description: "",
      },
      {
        value: "THIS_AND_FOLLOWING",
        label: t("editScopeFollowing", "This and all following days (from {{date}})", { date: effectiveTargetDate }),
        description: "",
      },
      {
        value: "ALL_EVENTS",
        label: t("editScopeAll", "Entire recurring schedule series"),
        description: "",
      },
    ];
  }, [effectiveTargetDate, t]);

  const toggleRepeatDay = (dayIndex) => {
    setFormData((prev) => {
      const days = prev.repeatDays || [];
      if (days.includes(dayIndex)) {
        return { ...prev, repeatDays: days.filter((d) => d !== dayIndex) };
      } else {
        return { ...prev, repeatDays: [...days, dayIndex].sort() };
      }
    });
  };

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    const nextErrors: { title?: string; startDate?: string } = {};
    if (!formData.title.trim()) {
      nextErrors.title = t("titleRequiredError", "Please enter or select a schedule or event title.");
    }
    if (!formData.startDate) {
      nextErrors.startDate = t("startDateRequiredError", "Please specify a start date.");
    }

    if (Object.keys(nextErrors).length > 0) {
      setValidationErrors(nextErrors);
      showToast(nextErrors.title || nextErrors.startDate, "warning");
      return;
    }

    setValidationErrors({});

    const audienceString = Array.isArray(formData.audience)
      ? (formData.audience.length === 0 ? "ALL" : formData.audience.join(", "))
      : (formData.audience || "ALL");

    const resolvedColor = resolveCanonicalEventColor(
      formData.color || resolveEventFormColor(formData, formData.category, eventKinds, eventTypes)
    );
    const matchedPreset = eventTitleOptions.find((o) => o.value === formData.title);
    const matchedWorkingSchedule =
      formData.category === "WORKING_HOURS"
        ? (workingSchedules || []).find(
            (ws: any) =>
              (matchedPreset?.id && String(ws.id) === String(matchedPreset.id)) ||
              String(ws.name || "") === formData.title
          )
        : null;

    const payload = {
      ...formData,
      color: resolvedColor,
      workingScheduleId:
        formData.category === "WORKING_HOURS"
          ? (matchedPreset?.id && matchedPreset.id !== formData.title ? matchedPreset.id : event?.workingScheduleId)
          : undefined,
      workingScheduleType:
        formData.category === "WORKING_HOURS"
          ? matchedWorkingSchedule?.type || event?.workingScheduleType
          : undefined,
      eventTypeId:
        formData.category !== "WORKING_HOURS"
          ? (matchedPreset?.id && matchedPreset.id !== formData.title ? matchedPreset.id : event?.eventTypeId)
          : undefined,
      priorityRank: Number(formData.priorityRank) || 1,
      audience: audienceString,
      impacts: Array.isArray(formData.impacts) ? formData.impacts : (formData.impacts ? [formData.impacts] : ["ALL"]),
      attendanceOff: hasAttendanceImpactSelected && attendanceOffScopes.length > 0,
      attendanceOffModules:
        hasAttendanceImpactSelected && attendanceOffScopes.length > 0
          ? expandSettingsScopesToModules(attendanceOffScopes)
          : [],
      id: event ? event.id : undefined,
      clientUid: event?.clientUid,
      isWeeklyHolidayEvent: event?.isWeeklyHolidayEvent,
      targetDate: effectiveTargetDate,
      editScope: isRecurringOrMultiDay ? editScope : "ALL_EVENTS",
      endDate: formData.until === "DATE" ? (formData.untilDate || formData.endDate) : "",
      startTime: formData.isFullDay ? "" : formData.startTime,
      endTime: formData.isFullDay ? "" : formData.endTime,
    };

    // Sync event attendance ON/OFF decision directly with Attendance Off Events settings store
    if (hasAttendanceImpactSelected) {
      const targetPresetId =
        matchedPreset?.id && matchedPreset.id !== formData.title ? matchedPreset.id : undefined;
      const syncKey =
        targetPresetId ||
        (formData.category === "WORKING_HOURS" ? event?.workingScheduleId : event?.eventTypeId) ||
        event?.id ||
        String(formData.title || "")
          .toUpperCase()
          .replace(/[^A-Z0-9_]/g, "_");
      const isOff = attendanceOffScopes.length > 0;
      const expandedModules = isOff ? expandSettingsScopesToModules(attendanceOffScopes) : [];
      if (syncKey) {
        attendanceEventRestrictionsStore.setEventDisabled(
          activeTenantId,
          String(syncKey),
          isOff,
          {
            disabledModules: expandedModules,
            auto_excuse: isOff,
            eventName: formData.title,
            eventType: matchedPreset?.type || formData.type || formData.category,
          }
        );
      }
    }

    if (onSave) {
      onSave(payload);
    } else if (onSaveSuccess) {
      onSaveSuccess(payload);
    }
  };

  // (isWorkingHours already declared above near formData state)
  const scheduleOrEventLabel = isWorkingHours
    ? t("workingSchedule", "Working Schedule")
    : t("academicEvent", "Academic Event");

  return (
    <DrawerContainer padding="none" spacing="normal">
      <form id={formId} onSubmit={handleSubmit} className="space-y-6 pt-2 pb-6 @container">
        {/* â”€â”€â”€ 1. Schedule Information Section â”€â”€â”€ */}
        <DrawerSection
          title={isWorkingHours ? t("workingScheduleInformation", "Working Schedule Information") : t("eventInformation", "Event Information")}
          icon={UsersIcon}
          variant="streamlined"
        >
          {/* Unified Schedule/Event Picker (CustomSelect reused when presets exist, CustomInput fallback when empty) */}
          <div>
            {eventTitleOptions.length > 0 ? (
              <CustomSelect
                label={scheduleOrEventLabel}
                value={formData.title}
                onChange={(val) => {
                  const matched = eventTitleOptions.find((o) => o.value === val);
                  setValidationErrors((prev) => ({ ...prev, title: undefined }));
                  if (matched) {
                    setFormData((prev) => ({
                      ...prev,
                      title: matched.value,
                      type: matched.type,
                      category: matched.category,
                      color: matched.color ? resolveCanonicalEventColor(matched.color, prev.color) : prev.color,
                      repeats: matched.repeats !== undefined ? matched.repeats : prev.repeats,
                    }));
                  } else {
                    setFormData((prev) => ({ ...prev, title: val }));
                  }
                }}
                options={eventTitleOptions}
                placeholder={
                  isWorkingHours
                    ? t("selectWorkingSchedule", "Select Working Schedule...")
                    : t("selectAcademicEvent", "Select Academic Event...")
                }
                searchable={false}
                showDescription={false}
                showBadge={true}
                onActionClick={() => {
                  if (closeDrawer) closeDrawer();
                  navigate(
                    isWorkingHours
                      ? "/institution-settings/working-schedules"
                      : "/institution-settings/event-types"
                  );
                }}
                actionLabel={
                  isWorkingHours
                    ? t("manageSchedules", "Manage Schedules")
                    : t("manageTypes", "Manage Types")
                }
                actionTitle={
                  isWorkingHours
                    ? t("manageWorkingSchedules", "Manage Working Hours & Types in Institution Settings")
                    : t("manageEventTypes", "Manage Calendar Events & Types in Institution Settings")
                }
                error={validationErrors.title}
              />
            ) : (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-bold uppercase tracking-wider theme-text-secondary">
                    {scheduleOrEventLabel}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      if (closeDrawer) closeDrawer();
                      navigate(
                        isWorkingHours
                          ? "/institution-settings/working-schedules"
                          : "/institution-settings/event-types"
                      );
                    }}
                    className="text-[11px] font-semibold theme-accent hover:underline cursor-pointer border-0 bg-transparent"
                  >
                    {isWorkingHours
                      ? t("manageSchedules", "Manage Schedules")
                      : t("manageTypes", "Manage Types")}
                  </button>
                </div>
                <CustomInput
                  type="text"
                  value={formData.title}
                  onChange={(val) => {
                    setValidationErrors((prev) => ({ ...prev, title: undefined }));
                    setFormData((prev) => ({ ...prev, title: val }));
                  }}
                  placeholder={
                    isWorkingHours
                      ? t("enterWorkingSchedule", "Enter working schedule title...")
                      : t("enterAcademicEvent", "Enter academic event title...")
                  }
                  error={validationErrors.title}
                />
              </div>
            )}
          </div>

          {/* Description / Notes directly below Schedule / Event Title */}
          <div>
            <CustomInput
              type="textarea"
              label={t("descriptionNotes", "Description")}
              optional
              rows={2}
              value={formData.description}
              onChange={(val) => setFormData({ ...formData, description: val })}
              placeholder={t("descriptionPlaceholder", "Add schedule details, agenda, instructions or remarks...")}
            />
          </div>
        </DrawerSection>

        {/* â”€â”€â”€ 2. Timing & Recurrence Section (Unified Reusable Engine) â”€â”€â”€ */}
        <CalendarDateTimeSection
          startDate={formData.startDate}
          endDate={formData.untilDate || formData.endDate}
          until={formData.until}
          isFullDay={formData.isFullDay}
          startTime={formData.startTime}
          endTime={formData.endTime}
          repeats={formData.repeats}
          repeatDays={formData.repeatDays}
          frequency={formData.frequency}
          showUntilPicker={true}
          showAllDayToggle={true}
          showTimePickers={true}
          showRecurrence={true}
          onChangeStartDate={(newDate) => {
            setValidationErrors((prev) => ({ ...prev, startDate: undefined }));
            setFormData((prev) => ({ ...prev, startDate: newDate }));
          }}
          onChangeEndDate={(newEndDate) => {
            setFormData((prev) => ({ ...prev, untilDate: newEndDate, endDate: newEndDate }));
          }}
          onChangeUntil={(newUntil) => {
            setFormData((prev) => ({ ...prev, until: newUntil }));
          }}
          onChangeIsFullDay={(newIsFullDay) => {
            setFormData((prev) => ({ ...prev, isFullDay: newIsFullDay }));
          }}
          onChangeStartTime={(newStartTime) => {
            setFormData((prev) => ({ ...prev, startTime: newStartTime }));
          }}
          onChangeEndTime={(newEndTime) => {
            setFormData((prev) => ({ ...prev, endTime: newEndTime }));
          }}
          onChangeRepeats={(newRepeats) => {
            setFormData((prev) => ({ ...prev, repeats: newRepeats }));
          }}
          onChangeRepeatDays={(newDays) => {
            setFormData((prev) => ({ ...prev, repeatDays: newDays }));
          }}
          onChangeFrequency={(newFreq) => {
            setFormData((prev) => ({ ...prev, frequency: newFreq }));
          }}
          validationErrors={validationErrors}
        />

        {/* Separate Section: Audience, Priority, System Impacts & Event Color */}
        <DrawerSection
          title={t("audienceAndImpact", "Audience & System Impact")}
          icon={CalendarIcon}
          variant="streamlined"
        >
          {/* Audience & Priority (Paired on 1 line even on narrow mobile drawers) */}
          <div className="grid grid-cols-2 gap-2.5 @[480px]:gap-3">
            <div className="min-w-0">
              <CustomSelect
                label={t("targetAudience", "Audience")}
                multiple={true}
                value={formData.audience}
                onChange={(val) => setFormData({ ...formData, audience: val })}
                options={audienceOptions}
                placeholder={t("selectTargetRoles", "Select Target Roles...")}
                showBadge={false}
                showDescription={false}
              />
            </div>

            <div className="min-w-0">
              <CustomSelect
                label={t("priority", "Priority")}
                value={formData.priorityRank || 1}
                onChange={(val) => setFormData({ ...formData, priorityRank: Number(val) })}
                options={priorityRankOptions}
                placeholder={t("selectPriorityRank", "Select Priority Rank...")}
                showBadge={false}
                showDescription={false}
                direction="auto"
              />
            </div>
          </div>

          {/* System Impacts Multi-Select (Events only; hidden for Working Hours) */}
          {!isWorkingHours && (
          <div className="space-y-2">
            <CustomSelect
              label={t("impacts", "System Impacts")}
              multiple={true}
              value={formData.impacts}
              onChange={(val) => {
                const prevImpacts = Array.isArray(formData.impacts) ? formData.impacts : [];
                const rawNext = Array.isArray(val) ? val : val ? [val] : [];
                const prevHadAll = prevImpacts.some((x) => String(x).toUpperCase() === "ALL");
                const nextHasAll = rawNext.some((x) => String(x).toUpperCase() === "ALL");

                let nextImpacts: string[] = [];
                if (rawNext.length === 0) {
                  // User unchecked "Attendance" (or unchecked last remaining child)
                  nextImpacts = [];
                } else if (!prevHadAll && nextHasAll) {
                  // User checked "Attendance": select all 3 child scopes
                  nextImpacts = ["ALL", ...ALL_ATTENDANCE_SCOPES];
                } else {
                  // User toggled an individual child scope: CustomSelect strips "ALL" automatically,
                  // so preserve the exact remaining checked children instead of clearing them.
                  const chosenScopes = rawNext.filter((x) =>
                    ALL_ATTENDANCE_SCOPES.includes(String(x) as AttendanceScopeKey)
                  );
                  nextImpacts =
                    chosenScopes.length === ALL_ATTENDANCE_SCOPES.length
                      ? ["ALL", ...chosenScopes]
                      : chosenScopes;
                }

                setFormData({ ...formData, impacts: nextImpacts });
                setAttendanceOffScopes(resolveSelectedAttendanceScopes(nextImpacts));
              }}
              options={impactOptions}
              placeholder={t("selectImpactedModules", "Select System Impacts...")}
              showBadge={false}
              showDescription={false}
            />
          </div>
          )}

          {/* Event Color Swatch */}
          <EventColorPickerDropdown
            value={formData.color}
            onChange={(val) => setFormData({ ...formData, color: resolveCanonicalEventColor(val) })}
          />

          {/* Apply Changes To Dropdown */}
          {isRecurringOrMultiDay && (
            <div className="pt-1 animate-fade-in">
              <CustomSelect
                label={t("applyChangesTo", "Apply Changes To")}
                value={editScope}
                onChange={(val) => setEditScope(val)}
                options={editScopeOptions}
                placeholder={t("selectUpdateScope", "Select update scope...")}
                showDescription={true}
                direction="auto"
              />
            </div>
          )}
        </DrawerSection>

        {/* Reusable Drawer Footer */}
        <DrawerFooter
          onCancel={onCancel}
          cancelLabel={t("cancel", "Cancel")}
          saveLabel={t("save", "Save Schedule")}
          saveIcon={SaveIcon}
          onSubmit={handleSubmit}
        />
      </form>
    </DrawerContainer>
  );
}
