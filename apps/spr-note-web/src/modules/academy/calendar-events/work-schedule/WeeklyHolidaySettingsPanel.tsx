import React, { useState, useEffect, useMemo } from "react";
import { useToast } from "../../../../context/ToastContext";
import { useTenant } from "../../../../context/TenantContext";
import {
  weeklyHolidaysStore,
  WEEKDAY_OPTIONS,
  DEFAULT_WEEKLY_HOLIDAYS_CONFIG,
  type WeeklyHolidaysConfig,
} from "../../../../stores/calendarStore";
import {
  CalendarIcon,
  RefreshIcon,
  SaveIcon,
  ClockIcon,
  ShieldCheckIcon,
  CheckIcon,
} from "../../../../components/ui/Icons";
import CustomButton from "../../../../components/ui/CustomButton";
import { useCalendarTranslation } from "../locales";
import apiClient from "../../../../api/axios";
import { syncWeeklyHolidayToServer } from "../../../../utils/sync/calendarSync";

export type WeeklyHolidayConfig = WeeklyHolidaysConfig;

export interface WeeklyHolidaySettingsPanelProps {
  activeTenantId?: string | null;
}

export const weeklyHolidaysSectionConfig = {
  id: "weekly-holidays",
  group: "Calendar & Schedules",
  title: "Weekly Holidays & Weekends",
  description:
    "Configure official weekly institutional holiday(s), non-academic recess days, and attendance excuse rules",
  icon: CalendarIcon,
};

/**
 * Modern Minimalist Weekly Institutional Holiday & Weekend Settings Panel
 * Container-responsive, zero-border design with 4-language & RTL support.
 */
export const WeeklyHolidaySettingsPanel: React.FC<WeeklyHolidaySettingsPanelProps> = ({
  activeTenantId,
}) => {
  const { showToast } = useToast() as any;
  const { activeTenant } = useTenant() as any;
  const { t, formatNumber } = useCalendarTranslation();
  const effectiveTenantId = activeTenantId || activeTenant?.id || "default";

  const [savedConfig, setSavedConfig] = useState<WeeklyHolidaysConfig>(() =>
    weeklyHolidaysStore.getHolidays(effectiveTenantId)
  );
  const [config, setConfig] = useState<WeeklyHolidaysConfig>(() =>
    weeklyHolidaysStore.getHolidays(effectiveTenantId)
  );
  const [isSaving, setIsSaving] = useState<boolean>(false);

  useEffect(() => {
    const syncFromStore = (customConfig?: WeeklyHolidaysConfig) => {
      const next = customConfig || weeklyHolidaysStore.getHolidays(effectiveTenantId);
      setSavedConfig(next);
      setConfig(next);
    };
    syncFromStore();

    const handleUpdated = (e: any) => syncFromStore(e?.detail);
    const handleTenantChanged = () => syncFromStore();

    // Hydrate weekend configuration from backend AttendancePolicySetting
    let active = true;
    if (effectiveTenantId && effectiveTenantId !== "default" && navigator.onLine) {
      apiClient
        .get("/api/v1/attendance/policy/")
        .then((res) => {
          if (!active || !res?.data) return;
          const serverDays = Array.isArray(res.data.weekend_days) ? res.data.weekend_days : null;
          if (serverDays && serverDays.length > 0) {
            const current = weeklyHolidaysStore.getHolidays(effectiveTenantId);
            const nextConfig: WeeklyHolidaysConfig = {
              ...current,
              weekendDays: serverDays,
              affectsAttendance:
                res.data.auto_excuse_holidays !== undefined
                  ? Boolean(res.data.auto_excuse_holidays)
                  : current.affectsAttendance,
            };
            setSavedConfig(nextConfig);
            setConfig(nextConfig);
          }
        })
        .catch(() => {});
    }

    window.addEventListener("spr_weekly_holidays_updated", handleUpdated);
    window.addEventListener("spr_tenant_changed", handleTenantChanged);
    return () => {
      active = false;
      window.removeEventListener("spr_weekly_holidays_updated", handleUpdated);
      window.removeEventListener("spr_tenant_changed", handleTenantChanged);
    };
  }, [effectiveTenantId]);

  const hasChanges = useMemo(() => {
    return JSON.stringify(config) !== JSON.stringify(savedConfig);
  }, [config, savedConfig]);

  const isDefaultConfig = useMemo(() => {
    return (
      JSON.stringify(config.weekendDays) === JSON.stringify(DEFAULT_WEEKLY_HOLIDAYS_CONFIG.weekendDays) &&
      Boolean(config.affectsTimetable) === Boolean(DEFAULT_WEEKLY_HOLIDAYS_CONFIG.affectsTimetable) &&
      Boolean(config.affectsAttendance) === Boolean(DEFAULT_WEEKLY_HOLIDAYS_CONFIG.affectsAttendance)
    );
  }, [config]);

  const handleToggleDay = (dayCode: string) => {
    setConfig((prev) => {
      const exists = prev.weekendDays.includes(dayCode);
      if (exists && prev.weekendDays.length === 1) {
        showToast(
          t("atLeastOneWeekendWarning", "At least one weekly holiday day must remain selected."),
          "warning"
        );
        return prev;
      }
      const nextDays = exists
        ? prev.weekendDays.filter((d) => d !== dayCode)
        : [...prev.weekendDays, dayCode];
      return {
        ...prev,
        weekendDays: nextDays,
      };
    });
  };

  const handleSave = () => {
    if (!config.weekendDays || config.weekendDays.length === 0) {
      showToast(
        t("atLeastOneWeekendWarning", "At least one weekly holiday day must remain selected."),
        "warning"
      );
      return;
    }
    setIsSaving(true);
    try {
      const saved = weeklyHolidaysStore.saveHolidays(effectiveTenantId, config);
      setSavedConfig(saved);
      setConfig(saved);
      void syncWeeklyHolidayToServer(effectiveTenantId, saved);
      showToast(
        config.affectsAttendance
          ? t(
              "weeklyHolidaysSavedSynced",
              "Weekly holiday settings saved and synced with Calendar & Events."
            )
          : t("weeklyHolidaysSaved", "Weekly holiday settings saved successfully."),
        "success"
      );
    } catch {
      showToast(
        t("weeklyHolidaysSaveError", "Failed to save weekly holiday settings."),
        "error"
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    setConfig(DEFAULT_WEEKLY_HOLIDAYS_CONFIG);
  };

  const workingDays = useMemo(() => {
    return WEEKDAY_OPTIONS.filter((w) => !config.weekendDays.includes(w.code));
  }, [config.weekendDays]);

  const holidayDayLabels = useMemo(() => {
    return config.weekendDays
      .map((code) => {
        const fallback = WEEKDAY_OPTIONS.find((w) => w.code === code)?.label || code;
        return t(`weekday_${code}`, fallback);
      })
      .join(", ");
  }, [config.weekendDays, t]);

  return (
    <div className="@container w-full space-y-5 pb-4 animate-fade-in text-start">
      {/* Header Bar */}
      <div className="p-4 @[520px]:p-5 rounded-3xl theme-bg-surface border-0 shadow-xs flex flex-col @[580px]:flex-row @[580px]:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div className="w-10 h-10 rounded-2xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0">
            <CalendarIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm @[520px]:text-base font-bold theme-text-primary tracking-tight">
                {t("weeklyHolidaysTitle", "Weekly Holidays & Weekends")}
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold theme-bg-accent-soft theme-accent border-0">
                {formatNumber(config.weekendDays.length)}{" "}
                {config.weekendDays.length === 1
                  ? t("weekendDaySingular", "Day Weekend")
                  : t("weekendDaysPlural", "Days Weekend")}
              </span>
            </div>
            <p className="text-xs theme-text-secondary mt-0.5 leading-relaxed">
              {t(
                "weeklyHolidaysSubtitle",
                "Select your institution’s recurring weekly holiday day(s) and configure automatic timetable and attendance sync."
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap justify-end shrink-0">
          {!isDefaultConfig && (
            <CustomButton
              type="button"
              variant="sub"
              size="sm"
              onClick={handleReset}
            >
              {t("resetDefault", "Reset")}
            </CustomButton>
          )}
          {hasChanges && (
            <CustomButton
              type="button"
              variant="sub"
              size="sm"
              icon={RefreshIcon}
              onClick={() => setConfig(savedConfig)}
            >
              {t("cancel", "Cancel")}
            </CustomButton>
          )}
          <CustomButton
            type="button"
            variant="primary"
            size="sm"
            icon={SaveIcon}
            loading={isSaving}
            disabled={!hasChanges || isSaving}
            onClick={handleSave}
          >
            {isSaving
              ? t("savingSettings", "Saving...")
              : t("saveSettings", "Save Changes")}
          </CustomButton>
        </div>
      </div>

      {/* Day Selection Matrix */}
      <div className="p-4 @[520px]:p-5 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-4">
        <div className="flex flex-col @[480px]:flex-row @[480px]:items-center justify-between gap-2">
          <div className="space-y-0.5">
            <h3 className="text-xs @[520px]:text-sm font-bold theme-text-primary flex items-center gap-2">
              <ClockIcon className="w-4 h-4 theme-accent shrink-0" />
              <span>{t("weeklyHolidaySelectionTitle", "Weekly Holiday Days")}</span>
            </h3>
            <p className="text-xs theme-text-secondary">
              {t(
                "weeklyHolidaySelectionDesc",
                "Tap any day to mark it as an institutional weekend or an active working day."
              )}
            </p>
          </div>

          <span className="px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold theme-bg-app theme-text-secondary self-start @[480px]:self-auto shrink-0">
            {t("workingDaysCountLabel", "{{count}} Working Days", {
              count: formatNumber(workingDays.length),
            })}
          </span>
        </div>

        {/* 7-Day Selector Pills */}
        <div className="grid grid-cols-2 @[440px]:grid-cols-4 @[680px]:grid-cols-7 gap-2.5">
          {WEEKDAY_OPTIONS.map((wDay) => {
            const isHoliday = config.weekendDays.includes(wDay.code);
            const dayName = t(`weekday_${wDay.code}`, wDay.label);

            return (
              <button
                key={wDay.code}
                type="button"
                aria-pressed={isHoliday}
                onClick={() => handleToggleDay(wDay.code)}
                className={`p-3.5 rounded-2xl border-0 ring-0 transition cursor-pointer flex flex-col items-center justify-center gap-2 shadow-xs select-none ${
                  isHoliday
                    ? "bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25"
                    : "theme-bg-app hover:theme-bg-elevated/40"
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <span className="text-xs @[520px]:text-sm font-bold theme-text-primary">
                    {dayName}
                  </span>
                  {isHoliday && (
                    <span className="w-4 h-4 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shadow-xs shrink-0">
                      <CheckIcon className="w-2.5 h-2.5" />
                    </span>
                  )}
                </div>

                <span
                  className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-lg border-0 ${
                    isHoliday
                      ? "theme-bg-accent theme-accent-text"
                      : "theme-bg-surface theme-text-secondary"
                  }`}
                >
                  {isHoliday
                    ? t("holidayLabel", "Holiday")
                    : t("workingLabel", "Working")}
                </span>
              </button>
            );
          })}
        </div>

        {/* Compact Week Strip Overview */}
        <div className="px-3.5 py-2.5 rounded-2xl theme-bg-app/75 border-0 flex items-center justify-between gap-2 flex-wrap text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold theme-text-secondary">
              {t("holidayLabel", "Holiday")}:
            </span>
            <span className="font-bold theme-accent">{holidayDayLabels}</span>
          </div>
          <span className="font-mono text-[11px] font-semibold theme-text-secondary">
            {t("workingDaysCountLabel", "{{count}} Working Days", {
              count: formatNumber(workingDays.length),
            })}
          </span>
        </div>
      </div>

      {/* System Integration Switch Cards */}
      <div className="p-4 @[520px]:p-5 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-3.5">
        <h3 className="text-xs @[520px]:text-sm font-bold theme-text-primary flex items-center gap-2">
          <ShieldCheckIcon className="w-4 h-4 theme-accent shrink-0" />
          <span>{t("weeklyHolidayRulesTitle", "System Integration Rules")}</span>
        </h3>

        <div className="grid grid-cols-1 @[560px]:grid-cols-2 gap-3">
          {/* Timetable Integration */}
          <div className="p-3.5 rounded-2xl theme-bg-app/75 border-0 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="text-xs font-bold theme-text-primary">
                {t("affectsTimetableTitle", "Apply to Class Timetables & Routines")}
              </div>
              <p className="text-[11px] theme-text-secondary leading-relaxed">
                {t(
                  "affectsTimetableDesc",
                  "Mark selected weekend days as institutional recess across routine views."
                )}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(config.affectsTimetable)}
              onClick={() =>
                setConfig((prev) => ({
                  ...prev,
                  affectsTimetable: !prev.affectsTimetable,
                }))
              }
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-0 transition-colors duration-200 focus:outline-none ${
                config.affectsTimetable ? "theme-bg-accent" : "theme-bg-elevated"
              }`}
            >
              <span
                aria-hidden="true"
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full theme-bg-surface shadow-sm transition duration-200 mt-0.5 ${
                  config.affectsTimetable
                    ? "translate-x-5.5 rtl:-translate-x-5.5"
                    : "translate-x-0.5 rtl:-translate-x-0.5"
                }`}
              />
            </button>
          </div>

          {/* Attendance & Calendar Sync */}
          <div className="p-3.5 rounded-2xl theme-bg-app/75 border-0 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="text-xs font-bold theme-text-primary">
                {t("affectsAttendanceTitle", "Auto-Excuse in Attendance & Calendar")}
              </div>
              <p className="text-[11px] theme-text-secondary leading-relaxed">
                {t(
                  "affectsAttendanceDesc",
                  "Sync a recurring weekly holiday event into Calendar & Events to pause attendance."
                )}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(config.affectsAttendance)}
              onClick={() =>
                setConfig((prev) => ({
                  ...prev,
                  affectsAttendance: !prev.affectsAttendance,
                }))
              }
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-0 transition-colors duration-200 focus:outline-none ${
                config.affectsAttendance ? "theme-bg-accent" : "theme-bg-elevated"
              }`}
            >
              <span
                aria-hidden="true"
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full theme-bg-surface shadow-sm transition duration-200 mt-0.5 ${
                  config.affectsAttendance
                    ? "translate-x-5.5 rtl:-translate-x-5.5"
                    : "translate-x-0.5 rtl:-translate-x-0.5"
                }`}
              />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WeeklyHolidaySettingsPanel;
