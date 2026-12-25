import React, { useState, useRef, useEffect, useLayoutEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { createPortal } from "react-dom";
import { ChevronIcon, CalendarIcon, CheckIcon } from "../ui/Icons";
import ReusableCalendar from "../common/ReusableCalendar";
import { useTranslation } from "@/i18n";
import { calendarSettings } from "../../utils/localStore";
import { getCurrentHijriMonthRange } from "../../utils/hijriUtils";
import { 
  getEnrichedTimezoneList, 
  getTimezoneOffsetString, 
  getTodayInTimezone, 
  getSystemTimezone 
} from "@/constants/calendarConstants";

const formatLocalDate = (d: Date | null | undefined): string => {
  if (!d) return "";
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export interface DateRangePickerProps {
  startDate?: string;
  endDate?: string;
  onRangeSelect?: (start: string, end: string) => void;
  minDate?: string;
  maxDate?: string;
  onReset?: () => void;
  showReset?: boolean;
  isHijriEnabled?: boolean;
  showTimezone?: boolean;
  timezoneLink?: string;
  timeZone?: string;
  label?: string;
  placeholder?: string;
  className?: string;
  size?: "sm" | "md" | "lg" | string;
  actionLabel?: string | null;
  actionTo?: string;
  actionTitle?: string;
  onActionClick?: () => void;
  headerAction?: React.ReactNode;
  allowAllTime?: boolean;
}

/**
 * Universal Reusable Date Range Picker Component
 * Supports preset ranges (Past 1 Week, Past 2 Weeks, 1 Month, Full Hijri Month, etc.) and custom range picking.
 * Uses portal-based rendering to prevent container clipping and mobile right-edge overflow.
 */
export default function DateRangePicker({
  startDate = "",
  endDate = "",
  onRangeSelect,
  minDate = "",
  maxDate = "",
  onReset,
  showReset,
  isHijriEnabled,
  showTimezone = false,
  timezoneLink = "/admin-tools/classroom-date-timezone",
  timeZone = "",
  label,
  placeholder,
  className = "",
  size = "md",
  actionLabel = null,
  actionTo,
  actionTitle,
  onActionClick,
  headerAction,
  allowAllTime = true,
}: DateRangePickerProps) {
  const { t, formatNumber } = useTranslation("common");
  const resolvedLabel = label !== undefined ? label : t("dateRange.label", "Select Date Range");
  const resolvedPlaceholder = placeholder || t("dateRange.placeholder", "Select Date Range...");
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [showCustomCalendar, setShowCustomCalendar] = useState(false);
  const [isCustomPicking, setIsCustomPicking] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const [coords, setCoords] = useState({
    top: 0,
    left: 0,
    width: 0,
    openUpward: false,
    maxHeight: 360,
  });

  const [isHijriActive, setIsHijriActive] = useState(() => {
    if (typeof isHijriEnabled === "boolean") return isHijriEnabled;
    return calendarSettings.getHijriEnabled();
  });

  useEffect(() => {
    if (typeof isHijriEnabled === "boolean") {
      setIsHijriActive(isHijriEnabled);
    }
  }, [isHijriEnabled]);

  useEffect(() => {
    const handleCalendarSetting = () => {
      if (typeof isHijriEnabled !== "boolean") {
        setIsHijriActive(calendarSettings.getHijriEnabled());
      }
    };
    window.addEventListener("spr_calendar_settings_updated", handleCalendarSetting);
    return () => window.removeEventListener("spr_calendar_settings_updated", handleCalendarSetting);
  }, [isHijriEnabled]);

  // Viewport position updater
  const updatePosition = () => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (!rect.width) return;

    // Auto-close if trigger is scrolled out of viewport or under top header
    if (rect.bottom < 50 || rect.top > window.innerHeight - 20) {
      setIsDropdownOpen(false);
      setShowCustomCalendar(false);
      setIsCustomPicking(false);
      return;
    }

    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const requiredHeight = showCustomCalendar ? 370 : 270;

    const shouldOpenUpward = spaceBelow < requiredHeight && spaceAbove > spaceBelow;
    const availableHeight = shouldOpenUpward
      ? Math.max(120, spaceAbove - 60)
      : Math.max(120, spaceBelow - 16);

    const maxScreenW = typeof window !== "undefined" ? window.innerWidth - 16 : 340;
    const calculatedDropdownWidth = Math.min(maxScreenW, Math.max(rect.width, 230));
    // Custom calendar keeps its natural intrinsic content width instead of inheriting the trigger input width
    const measuredCalendarW =
      showCustomCalendar && dropdownRef.current?.offsetWidth
        ? Math.min(maxScreenW, dropdownRef.current.offsetWidth)
        : Math.min(maxScreenW, 316);
    const activeClampW = showCustomCalendar ? measuredCalendarW : calculatedDropdownWidth;

    let targetLeft = rect.left;
    if (typeof window !== "undefined") {
      if (targetLeft + activeClampW > window.innerWidth - 8) {
        targetLeft = window.innerWidth - activeClampW - 8;
      }
      if (targetLeft < 8) {
        targetLeft = 8;
      }
    }

    const nextTop = shouldOpenUpward ? rect.top - 6 : rect.bottom + 6;
    const nextMaxHeight = Math.min(420, availableHeight);
    setCoords((prev) =>
      prev.left === targetLeft &&
      prev.width === calculatedDropdownWidth &&
      prev.top === nextTop &&
      prev.openUpward === shouldOpenUpward &&
      prev.maxHeight === nextMaxHeight
        ? prev
        : {
            left: targetLeft,
            width: calculatedDropdownWidth,
            top: nextTop,
            openUpward: shouldOpenUpward,
            maxHeight: nextMaxHeight,
          }
    );
  };

  const handleTriggerClick = () => {
    if (showCustomCalendar) {
      setShowCustomCalendar(false);
      setIsCustomPicking(false);
    } else {
      if (!isDropdownOpen) {
        updatePosition();
        setIsDropdownOpen(true);
      } else {
        setIsDropdownOpen(false);
      }
    }
  };

  // Synchronously measure and place dropdown before browser paint
  useLayoutEffect(() => {
    if (isDropdownOpen || showCustomCalendar) {
      updatePosition();
    }
  }, [isDropdownOpen, showCustomCalendar]);

  useEffect(() => {
    if (isDropdownOpen || showCustomCalendar) {
      const handleScroll = (e: Event) => {
        if (dropdownRef.current && dropdownRef.current.contains(e.target as Node)) return;
        setIsDropdownOpen(false);
        setShowCustomCalendar(false);
        setIsCustomPicking(false);
      };
      window.addEventListener("scroll", handleScroll, true);
      window.addEventListener("resize", updatePosition);
      return () => {
        window.removeEventListener("scroll", handleScroll, true);
        window.removeEventListener("resize", updatePosition);
      };
    }
  }, [isDropdownOpen, showCustomCalendar]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node) &&
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setIsDropdownOpen(false);
        setShowCustomCalendar(false);
        setIsCustomPicking(false);
      }
    };
    if (isDropdownOpen || showCustomCalendar) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("touchstart", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, [isDropdownOpen, showCustomCalendar]);

  const getEffectiveTimezone = () => {
    return timeZone || (calendarSettings?.getTimezone?.() ?? getSystemTimezone());
  };

  const getPresetDates = (presetKey: string) => {
    const effectiveTz = getEffectiveTimezone();
    const todayStr = getTodayInTimezone(effectiveTz);
    const [yStr, mStr, dStr] = todayStr.split("-");
    const baseYear = parseInt(yStr, 10);
    const baseMonth = parseInt(mStr, 10) - 1;
    const baseDay = parseInt(dStr, 10);
    const todayDate = new Date(baseYear, baseMonth, baseDay, 12, 0, 0);

    let start = "";
    let end = "";

    if (presetKey === "today") {
      start = todayStr;
      end = todayStr;
    } else if (presetKey === "yesterday") {
      const yest = new Date(todayDate);
      yest.setDate(yest.getDate() - 1);
      const yestStr = formatLocalDate(yest);
      start = yestStr;
      end = yestStr;
    } else if (presetKey === "past_week") {
      const weekAgo = new Date(todayDate);
      weekAgo.setDate(weekAgo.getDate() - 6);
      start = formatLocalDate(weekAgo);
      end = todayStr;
    } else if (presetKey === "past_2weeks") {
      const twoWeeksAgo = new Date(todayDate);
      twoWeeksAgo.setDate(twoWeeksAgo.getDate() - 13);
      start = formatLocalDate(twoWeeksAgo);
      end = todayStr;
    } else if (presetKey === "this_month") {
      const startOfMonth = formatLocalDate(new Date(baseYear, baseMonth, 1, 12, 0, 0));
      const endOfMonth = formatLocalDate(new Date(baseYear, baseMonth + 1, 0, 12, 0, 0));
      start = startOfMonth;
      end = endOfMonth;
    } else if (presetKey === "full_hijri_month") {
      const hijriRange = getCurrentHijriMonthRange(todayDate);
      start = hijriRange.start;
      end = hijriRange.end;
    } else if (presetKey === "past_month") {
      const monthAgo = new Date(todayDate);
      monthAgo.setDate(monthAgo.getDate() - 29);
      start = formatLocalDate(monthAgo);
      end = todayStr;
    } else if (presetKey === "past_3months") {
      const ago = new Date(todayDate);
      ago.setDate(ago.getDate() - 89);
      start = formatLocalDate(ago);
      end = todayStr;
    } else if (presetKey === "all_time") {
      return { start: minDate || "", end: maxDate || "" };
    }

    // Boundary Clamp: Restrict preset range strictly within Academic Year minDate/maxDate
    if (start && minDate && start < minDate) start = minDate;
    if (end && maxDate && end > maxDate) end = maxDate;
    if (start && maxDate && start > maxDate) start = maxDate;
    if (end && minDate && end < minDate) end = minDate;

    return { start, end };
  };

  const handleSelectPreset = (presetKey: string) => {
    if (presetKey === "custom") {
      setIsCustomPicking(true);
      setIsDropdownOpen(false);
      setShowCustomCalendar(true);
      return;
    }

    if (presetKey === "all_time") {
      if (onRangeSelect) {
        onRangeSelect("", "");
      } else if (onReset) {
        onReset();
      }
      setIsDropdownOpen(false);
      setShowCustomCalendar(false);
      setIsCustomPicking(false);
      return;
    }

    const { start, end } = getPresetDates(presetKey);
    if (onRangeSelect) {
      onRangeSelect(start, end);
    }
    setIsDropdownOpen(false);
    setShowCustomCalendar(false);
    setIsCustomPicking(false);
  };

  const formatDateDisplay = (dStr: string) => {
    if (!dStr) return "";
    const [y, m, d] = dStr.split("-");
    return `${formatNumber(d)}/${formatNumber(m)}/${formatNumber(y.slice(2))}`;
  };

  const getActivePresetKey = () => {
    if (isCustomPicking) return "custom";
    if (!startDate && !endDate) return allowAllTime ? "all_time" : "";

    const effectiveTz = getEffectiveTimezone();
    const todayStr = getTodayInTimezone(effectiveTz);
    const [yStr, mStr, dStr] = todayStr.split("-");
    const baseYear = parseInt(yStr, 10);
    const baseMonth = parseInt(mStr, 10) - 1;
    const baseDay = parseInt(dStr, 10);
    const todayDate = new Date(baseYear, baseMonth, baseDay, 12, 0, 0);

    const yest = new Date(todayDate);
    yest.setDate(yest.getDate() - 1);
    const yestStr = formatLocalDate(yest);

    const weekAgo = new Date(todayDate);
    weekAgo.setDate(weekAgo.getDate() - 6);
    const weekStr = formatLocalDate(weekAgo);

    const twoWeeksAgo = new Date(todayDate);
    twoWeeksAgo.setDate(twoWeeksAgo.getDate() - 13);
    const twoWeeksStr = formatLocalDate(twoWeeksAgo);

    const monthAgo = new Date(todayDate);
    monthAgo.setDate(monthAgo.getDate() - 29);
    const monthStr = formatLocalDate(monthAgo);

    const threeMonthsAgo = new Date(todayDate);
    threeMonthsAgo.setDate(threeMonthsAgo.getDate() - 89);
    const threeMonthStr = formatLocalDate(threeMonthsAgo);

    const startOfMonth = formatLocalDate(new Date(baseYear, baseMonth, 1, 12, 0, 0));
    const endOfMonth = formatLocalDate(new Date(baseYear, baseMonth + 1, 0, 12, 0, 0));

    if (startDate === todayStr && endDate === todayStr) return "today";
    if (startDate === yestStr && endDate === yestStr) return "yesterday";
    if (startDate === weekStr && endDate === todayStr) return "past_week";
    if (startDate === twoWeeksStr && endDate === todayStr) return "past_2weeks";
    if (startDate === startOfMonth && (endDate === endOfMonth || endDate === todayStr)) return "this_month";

    const hijriRange = getCurrentHijriMonthRange(todayDate);
    if (startDate === hijriRange.start && endDate === hijriRange.end) return "full_hijri_month";

    if (startDate === monthStr && endDate === todayStr) return "past_month";
    if (startDate === threeMonthStr && endDate === todayStr) return "past_3months";

    return "custom";
  };

  const activeKey = getActivePresetKey();

  const getLabel = () => {
    if (isCustomPicking) return t("dateRange.pickCustom", "Pick custom range");
    if (activeKey === "today") return t("dateRange.today", "Today");
    if (activeKey === "yesterday") return t("dateRange.yesterday", "Yesterday");
    if (activeKey === "past_week") return t("dateRange.last7Days", "Last 7 Days");
    if (activeKey === "past_2weeks") return t("dateRange.last14Days", "Last 14 Days");
    if (activeKey === "this_month") return t("dateRange.thisMonth", "This Month");
    if (activeKey === "full_hijri_month") {
      return t("dateRange.fullHijriMonth", "Full Hijri Month");
    }
    if (activeKey === "past_month") return t("dateRange.last1Month", "Last 1 Month");
    if (activeKey === "past_3months") return t("dateRange.last3Months", "Last 3 Months");
    if (activeKey === "all_time") return t("dateRange.allTime", "All Time");

    if (startDate && endDate) {
      return `${formatDateDisplay(startDate)} – ${formatDateDisplay(endDate)}`;
    }
    if (startDate) return `${formatDateDisplay(startDate)} – ...`;
    return resolvedPlaceholder;
  };

  const PRESET_OPTIONS = useMemo(() => {
    const list = [
      { key: "today", label: t("dateRange.today", "Today") },
      { key: "yesterday", label: t("dateRange.yesterday", "Yesterday") },
      { key: "past_week", label: t("dateRange.last7Days", "Last 7 Days") },
      { key: "past_2weeks", label: t("dateRange.last14Days", "Last 14 Days") },
      { key: "this_month", label: t("dateRange.thisMonth", "This Month") },
    ];
    if (isHijriActive) {
      list.push({ key: "full_hijri_month", label: t("dateRange.fullHijriMonth", "Full Hijri Month") });
    }
    list.push(
      { key: "past_month", label: t("dateRange.last1Month", "Last 1 Month") },
      { key: "past_3months", label: t("dateRange.last3Months", "Last 3 Months") },
      ...(allowAllTime ? [{ key: "all_time", label: t("dateRange.allTimeLong", "All Time (All History)") }] : []),
      { key: "custom", label: t("dateRange.customRange", "Custom Date Range…") }
    );
    return list;
  }, [isHijriActive, allowAllTime, t]);

  const heightClass =
    size === "sm"
      ? "min-h-[38px] h-[38px] text-xs py-1.5 theme-radius-input-sm"
      : size === "lg"
      ? "min-h-[52px] h-[52px] text-sm py-3 theme-radius-input-lg"
      : "min-h-[44px] h-[44px] text-xs @[560px]:text-sm py-2 theme-radius-input-md";

  // Dropdown Portal Menu Component
  const dropdownPortal =
    isDropdownOpen && coords.width > 0 && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={dropdownRef}
            style={{
              position: "fixed",
              left: `${coords.left}px`,
              top: coords.openUpward ? "auto" : `${coords.top}px`,
              bottom: coords.openUpward ? `${window.innerHeight - coords.top}px` : "auto",
              width: `${coords.width}px`,
              maxHeight: `${coords.maxHeight}px`,
              zIndex: 99999,
            }}
            className="theme-bg-surface theme-border-dropdown theme-radius-dropdown theme-shadow-popover p-1.5 space-y-1 animate-fade-in text-xs font-medium select-none overflow-y-auto"
          >
            {PRESET_OPTIONS.map((opt) => {
              const isSelected = activeKey === opt.key;
              const isCustom = opt.key === "custom";
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => handleSelectPreset(opt.key)}
                  className={`w-full px-3 py-2 theme-radius-dropdown-item flex items-center justify-between transition cursor-pointer text-left border-0 ${
                    isSelected
                      ? "theme-bg-accent-soft theme-accent font-bold"
                      : "hover:bg-[var(--accent-main)]/12 hover:theme-accent theme-text-primary"
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  <div className="flex items-center gap-1.5 shrink-0 ml-1.5">
                    {isSelected && !isCustom && <CheckIcon className="w-3.5 h-3.5 theme-accent" />}
                    {isCustom && (
                      <ChevronIcon
                        isOpen={showCustomCalendar}
                        className="w-3 h-3 theme-text-secondary"
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>,
          document.body
        )
      : null;

  // Custom Calendar Portal Component (Intrinsic self-sizing width independent of trigger input)
  const calendarPortal =
    showCustomCalendar && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={dropdownRef}
            style={{
              position: "fixed",
              left: `${coords.left}px`,
              top: coords.openUpward ? "auto" : `${coords.top}px`,
              bottom: coords.openUpward ? `${window.innerHeight - coords.top}px` : "auto",
              width: "auto",
              maxWidth: "calc(100vw - 16px)",
              maxHeight: `${coords.maxHeight}px`,
              zIndex: 99999,
            }}
            className="w-fit theme-bg-surface theme-border-dropdown theme-radius-lg theme-shadow-popover p-2.5 sm:p-3 animate-fade-in overflow-y-auto"
          >
            <ReusableCalendar
              isInline={true}
              isRange={true}
              startDate={startDate}
              endDate={endDate}
              timeZone={getEffectiveTimezone()}
              onRangeSelect={(start: string, end: string) => {
                if (onRangeSelect) onRangeSelect(start, end);
                setIsDropdownOpen(false);
                setShowCustomCalendar(false);
                setIsCustomPicking(false);
              }}
              minDate={minDate}
              maxDate={maxDate}
              placeholder={t("dateRange.pickCustom", "Pick custom range")}
              className="w-auto flex justify-center"
            />
          </div>,
          document.body
        )
      : null;

  const resolvedTzOffset = useMemo(() => {
    if (!showTimezone) return null;
    const effectiveTz = timeZone || (calendarSettings?.getTimezone?.() ?? "UTC");
    const tzList = typeof getEnrichedTimezoneList === "function" ? getEnrichedTimezoneList() : [];
    const tzObj = tzList.find((t: any) => t?.id === effectiveTz);
    return tzObj?.offset || (typeof getTimezoneOffsetString === "function" ? getTimezoneOffsetString(effectiveTz) : effectiveTz);
  }, [showTimezone, timeZone]);

  return (
    <div ref={containerRef} className={`w-full relative ${className}`}>
      {resolvedLabel && (
        <div className="flex items-center justify-between mb-2">
          <label className="block text-xs font-bold theme-text-secondary uppercase tracking-wider">
            {resolvedLabel}
          </label>
          <div className="flex items-center gap-2">
            {headerAction ? (
              headerAction
            ) : actionTo ? (
              <Link
                to={actionTo}
                className="text-[10px] font-semibold theme-accent hover:underline hover:opacity-80 transition-all flex items-center gap-1 cursor-pointer"
                title={actionTitle || (typeof actionLabel === "string" ? actionLabel : undefined)}
                onClick={(e) => e.stopPropagation()}
              >
                <span>{actionLabel || t("dateRange.add", "+ Add")}</span>
              </Link>
            ) : onActionClick || actionLabel ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onActionClick?.();
                }}
                className="text-[10px] font-semibold theme-accent hover:underline cursor-pointer flex items-center gap-1"
                title={actionTitle || (typeof actionLabel === "string" ? actionLabel : undefined)}
              >
                <span>{actionLabel || t("dateRange.manage", "Manage")}</span>
              </button>
            ) : null}
            {showTimezone && resolvedTzOffset && (
              <Link
                to={timezoneLink || "/admin-tools/classroom-date-timezone"}
                className="text-[11px] font-semibold theme-accent hover:underline cursor-pointer transition-all"
                title={t("dateRange.configureTimezone", "Configure Classroom Timezone")}
                onClick={(e) => e.stopPropagation()}
              >
                {resolvedTzOffset}
              </Link>
            )}
            {(typeof showReset === "boolean" ? showReset : Boolean(startDate || endDate)) && onReset && (
              <button
                type="button"
                onClick={() => {
                  onReset();
                  setIsDropdownOpen(false);
                  setShowCustomCalendar(false);
                  setIsCustomPicking(false);
                }}
                className="text-[10px] font-bold theme-accent hover:underline cursor-pointer transition uppercase tracking-wider"
                title={t("dateRange.resetTooltip", "Reset date filter")}
              >
                {t("dateRange.clear", "Clear")}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Select Dropdown Trigger Button */}
      <button
        type="button"
        onClick={handleTriggerClick}
        className={`w-full ${heightClass} flex items-center justify-between px-3.5 border-0 ring-0 transition-all duration-150 cursor-pointer select-none font-medium ${
          isDropdownOpen || showCustomCalendar
            ? "theme-input-focus theme-text-primary"
            : "theme-input-surface hover:theme-input-hover theme-text-primary"
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1 text-left">
          <CalendarIcon className="w-4 h-4 theme-accent shrink-0" />
          <span className="truncate">{getLabel()}</span>
        </div>
        <ChevronIcon
          isOpen={isDropdownOpen || showCustomCalendar}
          className="w-3.5 h-3.5 theme-text-secondary shrink-0 ml-1"
        />
      </button>

      {/* Render Dropdown & Calendar Portals */}
      {dropdownPortal}
      {calendarPortal}
    </div>
  );
}
