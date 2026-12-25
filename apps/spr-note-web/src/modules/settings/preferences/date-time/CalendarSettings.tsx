import React, { useState, useEffect, useMemo } from "react";
import { useOutletContext, Link } from "react-router-dom";
import {
  CalendarIcon,
  ClockIcon,
  GlobeIcon,
  CheckIcon,
  RefreshIcon,
  SearchIcon,
  CloseIcon,
  InfoIcon,
} from "@/components/ui/Icons";
import { CollapsibleSettingCard } from "@/components/common";
import {
  getEnrichedTimezoneList,
  getSystemTimezone,
  getTimezoneOffsetString,
  getTodayInTimezone,
  DATE_FORMAT_LIST,
  FIRST_DAY_LIST,
} from "@/constants/calendarConstants";
import { calendarSettings as calStore } from "@/utils/localStore";
import { getHijriDateString } from "@/utils/hijriUtils";
import { useTranslation } from "@/i18n";
import "./locales";

export interface CalendarSettingsProps {
  timeZone?: string;
  setTimeZone?: (tz: string) => void;
  dateFormat?: string;
  setDateFormat?: (fmt: string) => void;
  hideHeader?: boolean;
  isEmbedded?: boolean;
}

interface OutletContextType {
  timeZone?: string;
  setTimeZone?: (tz: string) => void;
  dateFormat?: string;
  setDateFormat?: (fmt: string) => void;
}

/**
 * Enterprise Date, Time & Calendar Settings Section
 * Borderless & Soft-Surface Visual Architecture with `@container` responsiveness
 * and full 4-language localization.
 */
export default function CalendarSettings({
  timeZone: propTimeZone,
  setTimeZone: propSetTimeZone,
  dateFormat: propDateFormat,
  setDateFormat: propSetDateFormat,
  hideHeader = false,
  isEmbedded = false,
}: CalendarSettingsProps) {
  const outletContext = (useOutletContext() as OutletContextType) || {};
  const { t, language } = useTranslation("dateTimeSettings");

  const activeTimeZone = propTimeZone || outletContext.timeZone || calStore.getTimezone();
  const setTimeZoneHandler = propSetTimeZone || outletContext.setTimeZone || calStore.saveTimezone;

  const activeDateFormat = propDateFormat || outletContext.dateFormat || calStore.getDateFormat();
  const setDateFormatHandler = propSetDateFormat || outletContext.setDateFormat || calStore.saveDateFormat;

  const [firstDay, setFirstDay] = useState<string>(() => calStore.getFirstDay());
  const [enableHijri, setEnableHijri] = useState<boolean>(() => calStore.getHijriEnabled());
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [currentTime, setCurrentTime] = useState<Date>(() => new Date());

  const systemTimezone = useMemo(() => getSystemTimezone(), []);
  const enrichedTimezones = useMemo(() => getEnrichedTimezoneList(), []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const handleTimezoneSelect = (tzId: string) => {
    setTimeZoneHandler(tzId);
    calStore.saveTimezone(tzId);
    window.dispatchEvent(
      new CustomEvent("spr_calendar_settings_updated", {
        detail: { timezone: tzId, dateFormat: activeDateFormat, enableHijri, firstDay },
      })
    );
  };

  const handleDateFormatSelect = (fmtId: string) => {
    setDateFormatHandler(fmtId);
    calStore.saveDateFormat(fmtId);
    window.dispatchEvent(
      new CustomEvent("spr_calendar_settings_updated", {
        detail: { timezone: activeTimeZone, dateFormat: fmtId, enableHijri, firstDay },
      })
    );
  };

  const handleFirstDayChange = (dayId: string) => {
    setFirstDay(dayId);
    calStore.saveFirstDay(dayId);
    window.dispatchEvent(
      new CustomEvent("spr_calendar_settings_updated", {
        detail: { timezone: activeTimeZone, dateFormat: activeDateFormat, enableHijri, firstDay: dayId },
      })
    );
  };

  const handleHijriToggle = () => {
    const nextVal = !enableHijri;
    setEnableHijri(nextVal);
    calStore.saveHijriEnabled(nextVal);
    window.dispatchEvent(
      new CustomEvent("spr_calendar_settings_updated", {
        detail: { timezone: activeTimeZone, dateFormat: activeDateFormat, enableHijri: nextVal, firstDay },
      })
    );
  };

  const handleResetDefaults = () => {
    const defaultTz = getSystemTimezone();
    const defaultFmt = "DD/MM/YYYY";
    const defaultDay = "Saturday";
    const defaultHijri = false;

    setTimeZoneHandler(defaultTz);
    setDateFormatHandler(defaultFmt);
    setFirstDay(defaultDay);
    setEnableHijri(defaultHijri);

    calStore.saveTimezone(defaultTz);
    calStore.saveDateFormat(defaultFmt);
    calStore.saveFirstDay(defaultDay);
    calStore.saveHijriEnabled(defaultHijri);

    window.dispatchEvent(
      new CustomEvent("spr_calendar_settings_updated", {
        detail: {
          timezone: defaultTz,
          dateFormat: defaultFmt,
          enableHijri: defaultHijri,
          firstDay: defaultDay,
        },
      })
    );
  };

  const todayDateStr = useMemo(() => getTodayInTimezone(activeTimeZone), [activeTimeZone]);

  const formattedLiveTime = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(language === "en" ? "en-US" : language, {
        timeZone: activeTimeZone || "UTC",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
      }).format(currentTime);
    } catch {
      return currentTime.toLocaleTimeString();
    }
  }, [currentTime, activeTimeZone, language]);

  const activeOffsetString = useMemo(() => getTimezoneOffsetString(activeTimeZone), [activeTimeZone]);
  const liveHijriDate = useMemo(() => getHijriDateString(todayDateStr), [todayDateStr]);

  const formatSampleDate = (fmt: string, dateStr: string) => {
    if (!dateStr) return "";
    const [y, m, d] = dateStr.split("-");
    const monthIdx = parseInt(m, 10) - 1;
    const shortMonths = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const fullMonths = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December",
    ];
    const shortM = shortMonths[monthIdx] || m;
    const fullM = fullMonths[monthIdx] || m;

    switch (fmt) {
      case "DD/MM/YYYY": return `${d}/${m}/${y}`;
      case "MM/DD/YYYY": return `${m}/${d}/${y}`;
      case "YYYY-MM-DD": return `${y}-${m}-${d}`;
      case "DD MMM YYYY": return `${d} ${shortM} ${y}`;
      case "DD MMMM YYYY": return `${d} ${fullM} ${y}`;
      case "MMM DD, YYYY": return `${shortM} ${d}, ${y}`;
      case "MMMM DD, YYYY": return `${fullM} ${d}, ${y}`;
      case "DD.MM.YYYY": return `${d}.${m}.${y}`;
      case "YYYY/MM/DD": return `${y}/${m}/${d}`;
      default: return `${d}/${m}/${y}`;
    }
  };

  const filteredTimezones = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return enrichedTimezones;
    return enrichedTimezones.filter((tz) => {
      const matchName = tz.name.toLowerCase().includes(q);
      const matchCity = (tz.city || "").toLowerCase().includes(q);
      const matchOffset = tz.offset.toLowerCase().includes(q);
      const matchId = tz.id.toLowerCase().includes(q);
      return matchName || matchCity || matchOffset || matchId;
    });
  }, [searchQuery, enrichedTimezones]);

  const localizedFirstDay = t(`firstDays.${firstDay}`, firstDay);

  return (
    <div
      className={`w-full ${
        isEmbedded ? "max-w-none" : "max-w-4xl mx-auto"
      } flex flex-col space-y-6 animate-fade-in theme-text-primary @container min-w-0 ${
        isEmbedded ? "pt-0 pb-12 sm:pb-16 px-0" : "py-4 px-3 @[560px]:px-6 pb-12 sm:pb-16"
      }`}
    >
      {/* 1. Top Header Card (when not embedded) */}
      {!hideHeader && (
        <div className="w-full theme-bg-surface rounded-3xl p-4 @[520px]:p-6 shadow-xs flex flex-col @[520px]:flex-row items-start @[520px]:items-center justify-between gap-3.5 border-0">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="p-2.5 theme-bg-accent-soft rounded-2xl theme-accent shrink-0">
              <CalendarIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold theme-text-primary tracking-tight">
                {t("title", "Date & Time Settings")}
              </h2>
              <p className="hidden @[480px]:block text-xs theme-text-secondary mt-0.5">
                {t(
                  "subtitle",
                  "Centralized workspace timezone, synchronized clock, regional date formats, and calendar standards."
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetDefaults}
            className="px-3.5 py-1.5 text-xs font-semibold theme-text-secondary hover:theme-text-primary theme-bg-app hover:theme-bg-elevated/40 rounded-xl transition flex items-center gap-1.5 shrink-0 cursor-pointer border-0"
          >
            <RefreshIcon className="w-3.5 h-3.5 theme-text-secondary" />
            <span>{t("resetDefaults", "Reset Defaults")}</span>
          </button>
        </div>
      )}

      {/* 2. Live Clock & Date Preview Card */}
      <div className="w-full theme-bg-surface rounded-3xl p-4 @[520px]:p-6 shadow-xs space-y-5 border-0">
        <div className="flex items-center justify-between gap-2 pb-1 border-0">
          <div className="flex items-center gap-2 min-w-0">
            <ClockIcon className="w-4 h-4 theme-accent shrink-0" />
            <h3 className="text-xs font-bold uppercase tracking-wider theme-text-secondary truncate">
              {t("liveSyncTitle", "Live Regional Synchronizer")}
            </h3>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[11px] font-mono theme-accent theme-bg-accent-soft px-2.5 py-0.5 rounded-lg font-bold">
              {activeOffsetString}
            </span>
            <span className="text-xs font-medium theme-text-secondary hidden @[520px]:inline">
              {activeTimeZone}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 @[480px]:grid-cols-2 @[720px]:grid-cols-3 gap-3">
          {/* Live Digital Clock */}
          <div className="p-4 theme-bg-app hover:theme-bg-elevated/40 transition-colors rounded-2xl border-0 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary truncate">
                {t("liveDigitalTime", "Live Digital Time")}
              </span>
              <span className="w-2 h-2 rounded-full theme-bg-accent animate-pulse shrink-0" />
            </div>
            <div className="text-2xl font-bold font-mono theme-accent tracking-tight mt-2">
              {formattedLiveTime}
            </div>
            <div className="hidden @[480px]:block text-[11px] theme-text-secondary mt-1 font-mono truncate">
              {activeTimeZone}
            </div>
          </div>

          {/* Formatted Date */}
          <div className="p-4 theme-bg-app hover:theme-bg-elevated/40 transition-colors rounded-2xl border-0 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary truncate">
                {t("formattedSystemDate", "Formatted System Date")}
              </span>
              <span className="text-[10px] font-mono font-semibold theme-accent theme-bg-accent-soft px-2 py-0.5 rounded-lg shrink-0">
                {activeDateFormat}
              </span>
            </div>
            <div className="text-xl font-bold font-mono theme-text-primary tracking-tight mt-2">
              {formatSampleDate(activeDateFormat, todayDateStr)}
            </div>
            <div className="hidden @[480px]:block text-[11px] theme-text-secondary mt-1 truncate">
              {t("isoDateLabel", "ISO Date")}: <span className="font-mono">{todayDateStr}</span>
            </div>
          </div>

          {/* Hijri Lunar Preview or Standard Week */}
          <div className="p-4 theme-bg-app hover:theme-bg-elevated/40 transition-colors rounded-2xl border-0 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary truncate">
                {enableHijri
                  ? t("islamicLunarEstimate", "Islamic Lunar Estimate")
                  : t("academicWeekStart", "Academic Week Start")}
              </span>
              <span
                className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-lg shrink-0 ${
                  enableHijri
                    ? "theme-bg-accent-soft theme-accent"
                    : "theme-bg-surface/80 theme-text-secondary"
                }`}
              >
                {enableHijri ? t("hijriActive", "Hijri Active") : localizedFirstDay}
              </span>
            </div>
            <div className="text-lg font-bold theme-text-primary tracking-tight mt-2 truncate">
              {enableHijri
                ? liveHijriDate
                : t("dayOneSuffix", "{{day}} is Day 1", { day: localizedFirstDay })}
            </div>
            <div className="hidden @[480px]:block text-[11px] theme-text-secondary mt-1 truncate">
              {enableHijri
                ? t("hijriCalcNote", "Calculated using Islamic lunar algorithm")
                : t("weekStandardNote", "Institutional and regional attendance standard")}
            </div>
          </div>
        </div>
      </div>

      {/* 3. Workspace Timezone (CollapsibleSettingCard, 2 columns per row on large containers) */}
      <CollapsibleSettingCard
        icon={GlobeIcon}
        iconContainer
        title={t("timezoneTitle", "Workspace Timezone")}
        subtitle={t(
          "timezoneSubtitle",
          "Select your institution primary regional operating timezone"
        )}
        summary={
          <span className="font-mono text-[11px] theme-accent hidden @[420px]:inline">
            {activeTimeZone} ({activeOffsetString})
          </span>
        }
        bodyClassName="space-y-4"
      >
        {activeTimeZone !== systemTimezone && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => handleTimezoneSelect(systemTimezone)}
              className="px-3 py-1.5 text-xs font-semibold theme-text-secondary hover:theme-text-primary theme-bg-app hover:theme-bg-elevated/40 rounded-xl transition flex items-center gap-1.5 shrink-0 cursor-pointer border-0"
            >
              <GlobeIcon className="w-3.5 h-3.5 theme-accent" />
              <span>{t("useDeviceTimezone", "Use Device Timezone ({{tz}})", { tz: systemTimezone })}</span>
            </button>
          </div>
        )}

        {/* Search Bar */}
        <div className="relative w-full">
          <SearchIcon className="w-4 h-4 theme-text-secondary absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t(
              "searchTimezonePlaceholder",
              "Search timezone by city, country or offset (e.g. Dhaka, Riyadh, London, UTC+06)..."
            )}
            className="w-full ps-10 pe-10 py-2.5 text-xs theme-bg-app border-0 rounded-2xl theme-text-primary placeholder:theme-text-secondary/60 focus:outline-none transition"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute end-3.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full hover:theme-bg-elevated/50 theme-text-secondary hover:theme-text-primary transition cursor-pointer"
            >
              <CloseIcon className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Scrollable Timezone Grid (1 col small, 2 cols large) */}
        <div
          className="grid grid-cols-1 @[520px]:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pe-1"
          style={{ scrollbarGutter: "stable" }}
        >
          {filteredTimezones.length === 0 ? (
            <div className="col-span-full text-center py-8 theme-text-secondary text-xs">
              {t("noTimezoneMatch", 'No timezones matched "{{query}}"', { query: searchQuery })}
            </div>
          ) : (
            filteredTimezones.map((tz) => {
              const isSelected = tz.id === activeTimeZone;
              const isSystemTz = tz.id === systemTimezone;
              return (
                <button
                  key={tz.id}
                  type="button"
                  onClick={() => handleTimezoneSelect(tz.id)}
                  className={`w-full px-3.5 py-2.5 rounded-2xl text-start transition-all duration-150 cursor-pointer flex items-center justify-between gap-2.5 border-0 ${
                    isSelected
                      ? "bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 theme-text-primary font-bold shadow-xs"
                      : "theme-bg-app hover:theme-bg-elevated/40 theme-text-secondary hover:theme-text-primary"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <GlobeIcon
                      className={`w-4 h-4 shrink-0 ${
                        isSelected ? "theme-accent" : "theme-text-secondary"
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-xs font-bold theme-text-primary truncate">
                          {tz.name}
                        </span>
                        {isSystemTz && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded-md font-bold uppercase tracking-wider theme-bg-accent-soft theme-accent shrink-0">
                            {t("detectedDeviceBadge", "Detected Device")}
                          </span>
                        )}
                      </div>
                      {tz.city && (
                        <span className="hidden @[480px]:block text-[11px] theme-text-secondary truncate">
                          {tz.city}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-lg theme-bg-surface/80 theme-accent font-semibold">
                      {tz.offset}
                    </span>
                    {isSelected && (
                      <div className="w-5 h-5 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shadow-xs shrink-0">
                        <CheckIcon className="w-3 h-3" />
                      </div>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </CollapsibleSettingCard>

      {/* 4. Date Format Standard (CollapsibleSettingCard, 2 cols small, 3 cols large, 3rd line removed) */}
      <CollapsibleSettingCard
        icon={CalendarIcon}
        iconContainer
        title={t("dateFormatTitle", "Date Format Standard")}
        subtitle={t(
          "dateFormatSubtitle",
          "Determine how dates are rendered throughout tables, cards, exports, and forms"
        )}
        summary={
          <span className="font-mono text-[11px] theme-accent hidden @[420px]:inline">
            {formatSampleDate(activeDateFormat, todayDateStr)}
          </span>
        }
      >
        <div className="grid grid-cols-2 @[720px]:grid-cols-3 gap-2.5">
          {DATE_FORMAT_LIST.map((fmt) => {
            const isSelected = fmt.id === activeDateFormat;
            const liveSample = formatSampleDate(fmt.id, todayDateStr);
            return (
              <button
                key={fmt.id}
                type="button"
                onClick={() => handleDateFormatSelect(fmt.id)}
                className={`p-3.5 rounded-2xl text-start transition-all duration-150 cursor-pointer flex flex-col justify-between gap-1.5 border-0 ${
                  isSelected
                    ? "bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 shadow-xs"
                    : "theme-bg-app hover:theme-bg-elevated/40"
                }`}
              >
                <div className="flex items-center justify-between w-full gap-1.5">
                  <span className="text-xs font-mono font-bold theme-text-primary truncate">
                    {fmt.name}
                  </span>
                  {isSelected && (
                    <div className="w-5 h-5 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shadow-xs shrink-0">
                      <CheckIcon className="w-3 h-3" />
                    </div>
                  )}
                </div>

                <div className="text-sm font-mono font-semibold theme-accent truncate">
                  {liveSample}
                </div>
              </button>
            );
          })}
        </div>
      </CollapsibleSettingCard>

      {/* 5. Academic Week Start & Hijri Estimate Dual Grid */}
      <div className="grid grid-cols-1 @[680px]:grid-cols-2 gap-4">
        {/* First Day of the Week */}
        <div className="w-full theme-bg-surface rounded-3xl p-4 @[520px]:p-6 shadow-xs space-y-3.5 border-0">
          <div className="flex items-center gap-2 pb-1 border-0">
            <CalendarIcon className="w-4 h-4 theme-accent shrink-0" />
            <div className="min-w-0">
              <h3 className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
                {t("firstDayTitle", "First Day of Week")}
              </h3>
              <p className="hidden @[480px]:block text-xs font-medium theme-text-primary mt-0.5">
                {t("firstDaySubtitle", "Sets default start column in calendar views")}
              </p>
            </div>
          </div>

          <div className="flex flex-col space-y-2">
            {FIRST_DAY_LIST.map((item) => {
              const isSelected = item.id === firstDay;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleFirstDayChange(item.id)}
                  className={`w-full px-4 py-2.5 rounded-2xl text-start transition-all cursor-pointer flex items-center justify-between border-0 ${
                    isSelected
                      ? "bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 font-bold shadow-xs"
                      : "theme-bg-app hover:theme-bg-elevated/40 theme-text-secondary hover:theme-text-primary"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold theme-text-primary">
                      {t(`firstDays.${item.id}`, item.name)}
                    </div>
                    <div className="hidden @[480px]:block text-[10px] theme-text-secondary truncate">
                      {t(`firstDays.${item.id}Label`, item.label)}
                    </div>
                  </div>
                  {isSelected && (
                    <div className="w-5 h-5 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shadow-xs shrink-0 ms-2">
                      <CheckIcon className="w-3 h-3" />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Islamic Lunar (Hijri) Estimate Tracking */}
        <div className="w-full theme-bg-surface rounded-3xl p-4 @[520px]:p-6 shadow-xs space-y-3.5 flex flex-col justify-between border-0">
          <div>
            <div className="flex items-center gap-2 pb-1 border-0">
              <CalendarIcon className="w-4 h-4 theme-accent shrink-0" />
              <div className="min-w-0">
                <h3 className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
                  {t("hijriTitle", "Hijri Calendar Estimate")}
                </h3>
                <p className="hidden @[480px]:block text-xs font-medium theme-text-primary mt-0.5">
                  {t("hijriSubtitle", "Display Islamic lunar date alongside Gregorian dates")}
                </p>
              </div>
            </div>

            <div className="p-4 mt-3 theme-bg-app rounded-2xl flex items-center justify-between gap-3 border-0">
              <div className="space-y-1 min-w-0">
                <div className="text-xs font-bold theme-text-primary">
                  {t("enableHijriTitle", "Enable Hijri Tracking")}
                </div>
                <div className="hidden @[480px]:block text-[11px] theme-text-secondary">
                  {t(
                    "enableHijriDesc",
                    "Calculates estimated Islamic lunar date on calendar pickers, attendance headers, and reports."
                  )}
                </div>
                {enableHijri && (
                  <div className="text-xs font-mono font-semibold theme-accent pt-1">
                    {t("hijriToday", "Today: {{date}}", { date: liveHijriDate })}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleHijriToggle}
                className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 border-0 ${
                  enableHijri ? "theme-bg-accent" : "theme-bg-surface/80"
                }`}
                aria-label={t("toggleHijriAria", "Toggle Hijri Calendar")}
                aria-pressed={enableHijri}
              >
                <div
                  className={`w-4 h-4 rounded-full theme-bg-surface transition-transform absolute top-1 ${
                    enableHijri ? "end-1" : "start-1"
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="hidden @[480px]:block text-[11px] theme-text-secondary/80 pt-1">
            {t(
              "hijriDisclaimer",
              "Note: Lunar dates are calculated using astronomical estimates and may vary by 1 day depending on regional moon sightings."
            )}
          </div>
        </div>
      </div>

      {/* 6. Daily Classroom Independent Timezone Information Card */}
      <div className="w-full theme-bg-surface rounded-3xl p-4 @[520px]:p-6 shadow-xs space-y-3 border-0">
        <div className="flex items-start gap-3.5">
          <div className="p-2.5 theme-bg-accent-soft rounded-2xl theme-accent shrink-0 mt-0.5">
            <InfoIcon className="w-5 h-5" />
          </div>
          <div className="space-y-1.5 flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xs font-bold theme-text-primary uppercase tracking-wider">
                {t("multiRegionTitle", "Multi-Region Architecture Standard")}
              </h3>
              <span className="text-[10px] px-2.5 py-0.5 rounded-full font-bold theme-bg-accent-soft theme-accent uppercase tracking-wider">
                {t("dailyClassroomIsolation", "Daily Classroom Isolation")}
              </span>
            </div>
            <p className="hidden @[480px]:block text-xs theme-text-secondary leading-relaxed">
              {t(
                "multiRegionDesc1",
                "This central Date & Time setting dictates system attendance records, academic years, financial transactions, logs, and progress reports institution-wide."
              )}
            </p>
            <p className="hidden @[480px]:block text-xs theme-text-secondary leading-relaxed">
              {t(
                "multiRegionDesc2",
                "For instructors conducting remote classes with students in overseas timezones, Daily Classroom maintains an independent classroom timezone setting without altering campus operations."
              )}
            </p>
            <div className="pt-1">
              <Link
                to="/admin-tools/classroom-date-timezone"
                className="inline-flex items-center gap-1.5 text-xs font-semibold theme-accent hover:underline cursor-pointer"
              >
                <span>{t("configureClassroomTz", "Configure Daily Classroom Timezone")}</span>
                <span className="rtl:rotate-180">&rarr;</span>
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* 7. Reset Defaults Footer */}
      <div className="flex flex-col @[480px]:flex-row items-start @[480px]:items-center justify-between gap-2 pt-2">
        <span className="hidden @[480px]:inline text-xs theme-text-secondary">
          {t("autoSavedNote", "Settings are saved automatically to your local profile.")}
        </span>
        <button
          type="button"
          onClick={handleResetDefaults}
          className="px-3.5 py-1.5 text-xs font-semibold theme-text-secondary hover:theme-text-primary theme-bg-app hover:theme-bg-elevated/40 rounded-xl transition flex items-center gap-1.5 cursor-pointer border-0"
        >
          <RefreshIcon className="w-3.5 h-3.5" />
          <span>{t("resetAllDefaults", "Reset All to System Defaults")}</span>
        </button>
      </div>
    </div>
  );
}
