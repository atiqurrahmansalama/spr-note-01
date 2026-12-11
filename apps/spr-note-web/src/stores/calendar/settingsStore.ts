/**
 * SPR Note — Calendar Date-Time Preferences & Attendance Filter Persistence
 */

import { KEYS, readJSON, writeJSON, readString, writeString } from "../coreStore";
import { getSystemTimezone } from "../../constants/calendarConstants";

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
