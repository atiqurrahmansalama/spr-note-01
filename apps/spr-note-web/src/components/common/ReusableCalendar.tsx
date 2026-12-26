import React, { useState, useRef, useEffect, useLayoutEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CalendarIcon,
  CloseIcon,
  CheckIcon,
} from '../ui/Icons';
import IconButton from '../ui/IconButton';
import CustomInput from '../ui/custom-input';
import { getLocalizedHijriMonthYear } from '../../utils/hijriUtils';
import { calendarSettings } from '../../utils/localStore';
import { useTranslation } from '../../i18n';
import { Link } from 'react-router-dom';
import { getTodayInTimezone, getEnrichedTimezoneList, getTimezoneOffsetString } from '../../constants/calendarConstants';

const INTL_LOCALE_BY_LANG: Record<string, string> = {
  en: 'en-US',
  bn: 'bn-BD',
  ar: 'ar-EG',
  ur: 'ur-PK',
};

function buildLocalizedCalendarLabels(langCode: string) {
  const locale = INTL_LOCALE_BY_LANG[langCode] || 'en-US';
  const fullFormatter = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' });
  const shortFormatter = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' });
  const weekdayFormatter = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' });

  const full = Array.from({ length: 12 }, (_, m) =>
    fullFormatter.format(new Date(Date.UTC(2026, m, 1)))
  );
  const short = Array.from({ length: 12 }, (_, m) =>
    shortFormatter.format(new Date(Date.UTC(2026, m, 1)))
  );
  const weekdays = Array.from({ length: 7 }, (_, d) =>
    weekdayFormatter.format(new Date(Date.UTC(2026, 2, 1 + d)))
  );
  return { full, short, weekdays };
}

const LOCALIZED_MONTHS: Record<string, { full: string[]; short: string[] }> = {
  en: { full: buildLocalizedCalendarLabels('en').full, short: buildLocalizedCalendarLabels('en').short },
  bn: { full: buildLocalizedCalendarLabels('bn').full, short: buildLocalizedCalendarLabels('bn').short },
  ar: { full: buildLocalizedCalendarLabels('ar').full, short: buildLocalizedCalendarLabels('ar').short },
  ur: { full: buildLocalizedCalendarLabels('ur').full, short: buildLocalizedCalendarLabels('ur').short },
};

const LOCALIZED_WEEKDAYS: Record<string, string[]> = {
  en: buildLocalizedCalendarLabels('en').weekdays,
  bn: buildLocalizedCalendarLabels('bn').weekdays,
  ar: buildLocalizedCalendarLabels('ar').weekdays,
  ur: buildLocalizedCalendarLabels('ur').weekdays,
};

function isoToDMY(isoStr?: string): string {
  if (!isoStr) return '';
  const parts = String(isoStr).split('-');
  if (parts.length === 3) {
    const [y, m, d] = parts;
    if (y && m && d) {
      return `${d.padStart(2, '0')}-${m.padStart(2, '0')}-${y}`;
    }
  }
  return isoStr;
}

function isoToDigits(isoStr?: string): string {
  if (!isoStr) return '';
  const parts = String(isoStr).split('-');
  if (parts.length >= 3) {
    const [y, m, d] = parts;
    if (y && m && d) {
      return `${d.slice(0, 2).padStart(2, '0')}${m.padStart(2, '0')}${y}`;
    }
  }
  return '';
}

function formatMaskedDate(digits: string): string {
  if (!digits || digits.length === 0) return '';
  const d = digits.slice(0, 8);
  const d1 = d[0] || 'd';
  const d2 = d[1] || 'd';
  const m1 = d[2] || 'm';
  const m2 = d[3] || 'm';
  const y1 = d[4] || 'y';
  const y2 = d[5] || 'y';
  const y3 = d[6] || 'y';
  const y4 = d[7] || 'y';
  return `${d1}${d2}-${m1}${m2}-${y1}${y2}${y3}${y4}`;
}

/** Parses YYYY, YYYY-MM, or YYYY-MM-DD safely without UTC timezone shift */
function parseIsoYearMonth(raw?: string): { year: number; month: number } | null {
  const clean = String(raw || '').trim();
  const match = clean.match(/^(\d{4})(?:-(\d{1,2}))?/);
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const month = match[2] ? parseInt(match[2], 10) - 1 : 0;
  if (Number.isNaN(year) || month < 0 || month > 11) return null;
  return { year, month };
}

function getMaskCursorPos(digitCount: number): number {
  if (digitCount === 0) return 0;
  if (digitCount === 1) return 1;
  if (digitCount === 2) return 3;
  if (digitCount === 3) return 4;
  if (digitCount === 4) return 6;
  if (digitCount === 5) return 7;
  if (digitCount === 6) return 8;
  if (digitCount === 7) return 9;
  return 10;
}

export interface DisabledRangeItem {
  startDate: string;
  endDate: string;
  [key: string]: any;
}

export interface ReusableCalendarProps {
  /** Picker granularity: full date (default), month+year only, or year only */
  pickerMode?: 'date' | 'month' | 'year';
  selectedDate?: string;
  startDate?: string;
  endDate?: string;
  onSelectDate?: (dateStr: string) => void;
  onRangeSelect?: (startDate: string, endDate: string) => void;
  isRange?: boolean;
  singleEndLabel?: string;
  disablePresetSummary?: boolean;
  minDate?: string;
  maxDate?: string;
  disabledRanges?: DisabledRangeItem[];
  disabledDates?: string[];
  placeholder?: string;
  className?: string;
  popupClassName?: string;
  alignRight?: boolean;
  isInline?: boolean;
  defaultOpen?: boolean;
  label?: string;
  subLabel?: string;
  required?: boolean;
  optional?: boolean;
  dateFormat?: string;
  timeZone?: string;
  showHijri?: boolean;
  showTimezone?: boolean;
  timezoneLink?: string | null;
  headerAction?: React.ReactNode;
  onManage?: () => void;
  onActionClick?: () => void;
  actionLabel?: string | null;
  actionTo?: string | ((searchTerm: string) => string) | null;
  actionTitle?: string | null;
  manageLabel?: string | null;
  manageTitle?: string | null;
  badge?: React.ReactNode;
  error?: string | null;
  helperText?: string | null;
  disabled?: boolean;
  clearable?: boolean;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'default' | 'filled' | 'elevated' | 'sub' | 'borderless';
  icon?: React.ComponentType<{ className?: string }> | null;
  id?: string;
  name?: string;
  inputClassName?: string;
  wrapperClassName?: string;
}

type CalendarViewMode = 'days' | 'months' | 'years';

/**
 * Enterprise Reusable Calendar Component
 * Design Specifications:
 * - Minimal, clutter-free, aesthetic modern form factor (compact 280px width)
 * - Seamless 3-tier view switcher: Days â†” 3Ã—4 Months Grid â†” 3Ã—4 Years Grid
 * - Smooth hover states, contiguous date range tracks & today indicators
 * - Multi-language (en, bn, ar, ur) & RTL bidirectional compliance
 * - Zero hardcoded colors; 100% theme token integration
 */
export default function ReusableCalendar({
  pickerMode = 'date',
  selectedDate = '',
  startDate = '',
  endDate = '',
  onSelectDate,
  onRangeSelect,
  isRange = false,
  singleEndLabel = '',
  disablePresetSummary = false,
  minDate = '',
  maxDate = '',
  disabledRanges = [],
  disabledDates = [],
  placeholder = 'Select Date',
  className = '',
  popupClassName = '',
  alignRight = false,
  isInline = false,
  defaultOpen = false,
  label = '',
  subLabel = '',
  required = false,
  optional = false,
  badge = null,
  headerAction,
  onManage = null,
  onActionClick = null,
  actionLabel = null,
  actionTo = null,
  actionTitle = null,
  manageLabel = null,
  manageTitle = null,
  dateFormat = '',
  timeZone = '',
  showHijri = false,
  showTimezone = false,
  timezoneLink = '/admin-tools/classroom-date-timezone',
  error = null,
  helperText = null,
  disabled = false,
  clearable = false,
  size = 'md',
  variant = 'sub',
  icon: CustomIcon = null,
  id,
  name,
  inputClassName = '',
  wrapperClassName = '',
}: ReusableCalendarProps) {
  const { t, language, isRTL, formatNumber } = useTranslation('common');

  const initialPopupView: CalendarViewMode =
    pickerMode === 'year' ? 'years' : pickerMode === 'month' ? 'months' : 'days';

  const [isOpen, setIsOpen] = useState<boolean>(defaultOpen);
  const [viewMode, setViewMode] = useState<CalendarViewMode>(initialPopupView);
  const [tempStart, setTempStart] = useState<string>(startDate || selectedDate);
  const [tempEnd, setTempEnd] = useState<string>(endDate);
  const [hoverDate, setHoverDate] = useState<string>('');
  const [rawDigits, setRawDigits] = useState<string>(() => isoToDigits(selectedDate || startDate));
  const [isInputFocused, setIsInputFocused] = useState<boolean>(false);
  const [typedValue, setTypedValue] = useState<string>(() => {
    const digits = isoToDigits(selectedDate || startDate);
    return digits.length === 8 ? isoToDMY(selectedDate || startDate) : formatMaskedDate(digits);
  });
  const inputRef = useRef<HTMLInputElement | null>(null);
  const internalTypingRef = useRef<boolean>(false);

  useEffect(() => {
    if (internalTypingRef.current) {
      internalTypingRef.current = false;
      return;
    }
    if (pickerMode !== 'date') return;
    const digits = isoToDigits(selectedDate || startDate);
    setRawDigits(digits);
    setTypedValue(digits.length === 8 ? isoToDMY(selectedDate || startDate) : formatMaskedDate(digits));
  }, [selectedDate, startDate, pickerMode]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (disabled || isRange || pickerMode !== 'date') return;

    if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      if (rawDigits.length > 0) {
        const el = inputRef.current;
        const isAllSelected =
          Boolean(el) &&
          el!.selectionStart === 0 &&
          el!.selectionEnd === typedValue.length &&
          typedValue.length > 0;
        const nextDigits = isAllSelected ? '' : rawDigits.slice(0, -1);
        setRawDigits(nextDigits);
        const nextDisplay = formatMaskedDate(nextDigits);
        setTypedValue(nextDisplay);
        if (nextDigits.length < 8) {
          setTempStart('');
          internalTypingRef.current = true;
          onSelectDate?.('');
        }
        setTimeout(() => {
          const pos = getMaskCursorPos(nextDigits.length);
          inputRef.current?.setSelectionRange(pos, pos);
        }, 0);
      }
      return;
    }

    if (/^[0-9]$/.test(e.key)) {
      e.preventDefault();
      if (rawDigits.length < 8) {
        const el = inputRef.current;
        const isAllSelected =
          Boolean(el) &&
          el!.selectionStart === 0 &&
          el!.selectionEnd === typedValue.length &&
          typedValue.length > 0;
        const nextDigits = isAllSelected ? e.key : rawDigits + e.key;
        setRawDigits(nextDigits);
        const nextDisplay = formatMaskedDate(nextDigits);
        setTypedValue(nextDisplay);

        setTimeout(() => {
          const pos = getMaskCursorPos(nextDigits.length);
          inputRef.current?.setSelectionRange(pos, pos);
        }, 0);

        if (nextDigits.length === 8) {
          const day = parseInt(nextDigits.slice(0, 2), 10);
          const month = parseInt(nextDigits.slice(2, 4), 10);
          const year = parseInt(nextDigits.slice(4, 8), 10);

          if (month >= 1 && month <= 12 && year >= 1900 && year <= 2150) {
            const maxDays = new Date(year, month, 0).getDate();
            if (day >= 1 && day <= maxDays) {
              const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              setTempStart(iso);
              internalTypingRef.current = true;
              onSelectDate?.(iso);
              setViewYear(year);
              setViewMonth(month - 1);
            }
          }
        }
      }
      return;
    }

    if (['Tab', 'ArrowLeft', 'ArrowRight', 'Enter', 'Escape'].includes(e.key)) {
      return;
    }

    if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1) {
      e.preventDefault();
    }
  };

  const handleFocus = () => {
    setIsInputFocused(true);
    if (isRange || disabled || pickerMode !== 'date') return;
    setTimeout(() => {
      const pos = getMaskCursorPos(rawDigits.length);
      inputRef.current?.setSelectionRange(pos, pos);
    }, 0);
  };

  const handleInputBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    setIsInputFocused(false);
    if (isRange || disabled || pickerMode !== 'date') return;
    const nextFocused = e.relatedTarget as Node | null;
    if (nextFocused && popupRef.current?.contains(nextFocused)) return;
    if (rawDigits.length > 0 && rawDigits.length < 8) {
      setRawDigits('');
      setTypedValue('');
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    if (disabled || isRange || pickerMode !== 'date') return;
    e.preventDefault();
    const pasteText = e.clipboardData.getData('text') || '';
    const pastedDigits = pasteText.replace(/\D/g, '').slice(0, 8);
    if (pastedDigits.length > 0) {
      setRawDigits(pastedDigits);
      const nextDisplay = formatMaskedDate(pastedDigits);
      setTypedValue(nextDisplay);

      setTimeout(() => {
        const pos = getMaskCursorPos(pastedDigits.length);
        inputRef.current?.setSelectionRange(pos, pos);
      }, 0);

      if (pastedDigits.length === 8) {
        const day = parseInt(pastedDigits.slice(0, 2), 10);
        const month = parseInt(pastedDigits.slice(2, 4), 10);
        const year = parseInt(pastedDigits.slice(4, 8), 10);

        if (month >= 1 && month <= 12 && year >= 1900 && year <= 2150) {
          const maxDays = new Date(year, month, 0).getDate();
          if (day >= 1 && day <= maxDays) {
            const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            setTempStart(iso);
            internalTypingRef.current = true;
            onSelectDate?.(iso);
            setViewYear(year);
            setViewMonth(month - 1);
          }
        }
      }
    }
  };

  const containerRef = useRef<HTMLDivElement | null>(null);
  const popupRef = useRef<HTMLDivElement | null>(null);

  const [isSystemHijriEnabled, setIsSystemHijriEnabled] = useState<boolean>(() => calendarSettings?.getHijriEnabled?.() ?? false);

  useEffect(() => {
    const handleUpdate = (e: any) => {
      if (e?.detail?.enableHijri !== undefined) {
        setIsSystemHijriEnabled(Boolean(e.detail.enableHijri));
      } else {
        setIsSystemHijriEnabled(calendarSettings?.getHijriEnabled?.() ?? false);
      }
    };
    const handleStorage = (e: StorageEvent) => {
      if (!e.key || e.key === 'spr_enable_hijri') {
        setIsSystemHijriEnabled(calendarSettings?.getHijriEnabled?.() ?? false);
      }
    };
    window.addEventListener('spr_calendar_settings_updated', handleUpdate);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('spr_calendar_settings_updated', handleUpdate);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const effectiveShowHijri = showHijri && isSystemHijriEnabled;

  const effectiveTz = timeZone || (calendarSettings?.getTimezone?.() ?? "");

  const todayStr = useMemo(() => {
    return effectiveTz ? getTodayInTimezone(effectiveTz) : (() => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    })();
  }, [effectiveTz]);

  // Built-in Reusable TimeZone Action Resolution
  const resolvedHeaderAction = useMemo(() => {
    if (headerAction) return headerAction;
    if (!showTimezone) return undefined;

    const effectiveTz = timeZone || 'UTC';
    const tzList = typeof getEnrichedTimezoneList === 'function' ? getEnrichedTimezoneList() : [];
    const tzObj = tzList.find((t: any) => t?.id === effectiveTz);
    const tzOffset = tzObj?.offset || (typeof getTimezoneOffsetString === 'function' ? getTimezoneOffsetString(effectiveTz) : effectiveTz);

    const targetLink = timezoneLink !== undefined ? timezoneLink : '/admin-tools/classroom-date-timezone';

    if (targetLink) {
      return (
        <Link
          to={targetLink}
          onClick={(e) => e.stopPropagation()}
          className="text-xs font-semibold theme-accent hover:underline transition-all cursor-pointer opacity-90 hover:opacity-100"
          title="Configure Classroom Timezone"
        >
          {tzOffset}
        </Link>
      );
    }

    return <span className="text-xs font-semibold theme-accent">{tzOffset}</span>;
  }, [headerAction, showTimezone, timeZone, timezoneLink]);

  const activeDate = selectedDate || startDate || todayStr;
  const parsedYm = parseIsoYearMonth(activeDate);
  const initYear = parsedYm ? parsedYm.year : new Date().getFullYear();
  const initMonth = parsedYm ? parsedYm.month : new Date().getMonth();
  const [viewYear, setViewYear] = useState<number>(initYear);
  const [viewMonth, setViewMonth] = useState<number>(initMonth);

  // Decade pagination start (e.g. 2020 for 2020-2031)
  const [decadeStart, setDecadeStart] = useState<number>(Math.floor(initYear / 12) * 12);

  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
    openUpward: boolean;
  }>({
    top: 0,
    left: 0,
    width: 280,
    maxHeight: 380,
    openUpward: false,
  });

  const langKey = LOCALIZED_MONTHS[language] ? language : 'en';
  const monthNames = LOCALIZED_MONTHS[langKey].full;
  const monthShortNames = LOCALIZED_MONTHS[langKey].short;
  const weekdayNames = LOCALIZED_WEEKDAYS[langKey] || LOCALIZED_WEEKDAYS.en;

  useEffect(() => {
    if (defaultOpen) {
      setIsOpen(true);
    }
  }, [defaultOpen]);

  useEffect(() => {
    setTempStart(startDate || selectedDate);
    setTempEnd(endDate);
    const ym = parseIsoYearMonth(selectedDate || startDate);
    if (ym) {
      setViewYear(ym.year);
      setViewMonth(ym.month);
      setDecadeStart(Math.floor(ym.year / 12) * 12);
    }
  }, [selectedDate, startDate, endDate]);

  // Viewport-aware position calculator (measures real popup bounds so it never overflows drawer/screen edges)
  const updatePosition = useCallback(() => {
    if (!containerRef.current || typeof window === 'undefined') return;
    const rect = containerRef.current.getBoundingClientRect();
    if (!rect.width) return;

    // Auto-close if trigger is scrolled out of viewport or beneath header
    if (rect.bottom < 40 || rect.top > window.innerHeight - 16) {
      setIsOpen(false);
      return;
    }

    const margin = 12;
    const popupWidth = Math.min(280, Math.max(220, window.innerWidth - margin * 2));
    const measuredHeight = popupRef.current?.offsetHeight || 365;
    const maxViewportHeight = Math.max(220, window.innerHeight - margin * 2);

    const spaceBelow = window.innerHeight - rect.bottom - margin - 6;
    const spaceAbove = rect.top - margin - 6;

    const shouldOpenUpward = spaceBelow < measuredHeight && spaceAbove > spaceBelow;
    const maxHeight = Math.min(
      maxViewportHeight,
      Math.max(220, shouldOpenUpward ? spaceAbove : spaceBelow)
    );

    let targetLeft = alignRight || isRTL ? rect.right - popupWidth : rect.left;
    if (targetLeft + popupWidth > window.innerWidth - margin) {
      targetLeft = window.innerWidth - popupWidth - margin;
    }
    if (targetLeft < margin) {
      targetLeft = margin;
    }

    const rawTop = shouldOpenUpward ? rect.top - 6 : rect.bottom + 6;
    const clampedTop = shouldOpenUpward
      ? Math.max(margin + Math.min(measuredHeight, maxHeight), rawTop)
      : Math.max(margin, Math.min(rawTop, window.innerHeight - Math.min(measuredHeight, maxHeight) - margin));

    setCoords({
      left: targetLeft,
      top: clampedTop,
      openUpward: shouldOpenUpward,
      width: popupWidth,
      maxHeight,
    });
  }, [alignRight, isRTL]);

  const handleToggle = () => {
    if (disabled) return;
    if (!isOpen) {
      setViewMode(initialPopupView);
      updatePosition();
      setIsOpen(true);
    } else {
      setIsOpen(false);
    }
  };

  useLayoutEffect(() => {
    if (isOpen && !isInline) {
      updatePosition();
    }
  }, [isOpen, isInline, viewMode, updatePosition]);

  useEffect(() => {
    if (isOpen && !isInline) {
      const handleScroll = (e: Event) => {
        if (popupRef.current && popupRef.current.contains(e.target as Node)) return;
        setIsOpen(false);
      };
      window.addEventListener('scroll', handleScroll, true);
      window.addEventListener('resize', updatePosition);
      return () => {
        window.removeEventListener('scroll', handleScroll, true);
        window.removeEventListener('resize', updatePosition);
      };
    }
  }, [isOpen, isInline, updatePosition]);

  // Outside click & Escape dismiss handler
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node) &&
        popupRef.current &&
        !popupRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
        setViewMode(initialPopupView);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        setViewMode(initialPopupView);
      }
    };

    if (isOpen && !isInline) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('touchstart', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, isInline]);

  // Calendar Calculation Utilities
  const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

  // Guard against navigating outside minDate or maxDate
  const isPrevMonthDisabled = Boolean(
    minDate && (() => {
      const prevMonthLastDay = new Date(viewYear, viewMonth, 0);
      const prevMonthLastDayStr = `${prevMonthLastDay.getFullYear()}-${String(prevMonthLastDay.getMonth() + 1).padStart(2, '0')}-${String(prevMonthLastDay.getDate()).padStart(2, '0')}`;
      return prevMonthLastDayStr < minDate;
    })()
  );

  const isNextMonthDisabled = Boolean(
    maxDate && (() => {
      const nextMonthFirstDay = new Date(viewYear, viewMonth + 1, 1);
      const nextMonthFirstDayStr = `${nextMonthFirstDay.getFullYear()}-${String(nextMonthFirstDay.getMonth() + 1).padStart(2, '0')}-01`;
      return nextMonthFirstDayStr > maxDate;
    })()
  );

  const handlePrevMonth = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (isPrevMonthDisabled) return;
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (isNextMonthDisabled) return;
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSelectDay = (dayNum: number) => {
    const monthStr = String(viewMonth + 1).padStart(2, '0');
    const dayStr = String(dayNum).padStart(2, '0');
    const dateStr = `${viewYear}-${monthStr}-${dayStr}`;

    if (!isRange) {
      setTempStart(dateStr);
      setRawDigits(isoToDigits(dateStr));
      setTypedValue(isoToDMY(dateStr));
      if (onSelectDate) onSelectDate(dateStr);
      setIsOpen(false);
      return;
    }

    if (!tempStart || (tempStart && tempEnd)) {
      setTempStart(dateStr);
      setTempEnd('');
    } else if (tempStart && !tempEnd) {
      if (dateStr < tempStart) {
        setTempStart(dateStr);
        setTempEnd('');
      } else {
        setTempEnd(dateStr);
        if (onRangeSelect) onRangeSelect(tempStart, dateStr);
        setIsOpen(false);
      }
    }
  };

  const handleSelectToday = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const parts = todayStr.split('-');
    const tYear = parseInt(parts[0], 10);
    const tMonth = parseInt(parts[1], 10) - 1;
    const safeYear = isNaN(tYear) ? new Date().getFullYear() : tYear;
    const safeMonth = isNaN(tMonth) ? new Date().getMonth() : tMonth;
    setViewYear(safeYear);
    setViewMonth(safeMonth);

    if (pickerMode === 'year') {
      const yStr = String(safeYear);
      setTempStart(yStr);
      onSelectDate?.(yStr);
      setViewMode('years');
      setIsOpen(false);
      return;
    }

    if (pickerMode === 'month') {
      const ymStr = `${safeYear}-${String(safeMonth + 1).padStart(2, '0')}`;
      setTempStart(ymStr);
      onSelectDate?.(ymStr);
      setViewMode('months');
      setIsOpen(false);
      return;
    }

    setViewMode('days');

    if (!isRange) {
      setTempStart(todayStr);
      setRawDigits(isoToDigits(todayStr));
      setTypedValue(isoToDMY(todayStr));
      if (onSelectDate) onSelectDate(todayStr);
      setIsOpen(false);
    } else {
      setTempStart(todayStr);
      setTempEnd(todayStr);
      if (onRangeSelect) onRangeSelect(todayStr, todayStr);
      setIsOpen(false);
    }
  };

  const handleClear = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (isRange) {
      setTempStart('');
      setTempEnd('');
      onRangeSelect?.('', '');
    } else {
      setTempStart('');
      setRawDigits('');
      setTypedValue('');
      onSelectDate?.('');
    }
    setIsOpen(false);
  };

  const formatDateDisplay = (dStr: string) => {
    if (!dStr) return '';
    const [y, m, d] = dStr.split('-');
    if (!y || !m || !d) return dStr;
    const raw = dateFormat
      ? dateFormat
          .replace('YYYY', y)
          .replace('YY', y.slice(2))
          .replace('MM', m)
          .replace('DD', d)
      : `${d}/${m}/${y.slice(2)}`;
    return raw.replace(/[0-9]/g, (digit) => formatNumber(Number(digit), { useGrouping: false }));
  };

  const getLabel = () => {
    if (isRange) {
      if (!startDate && !endDate) return placeholder;

      if (!disablePresetSummary) {
        const today = new Date();
        const formatLocalDate = (d: Date) => {
          const year = d.getFullYear();
          const month = String(d.getMonth() + 1).padStart(2, '0');
          const day = String(d.getDate()).padStart(2, '0');
          return `${year}-${month}-${day}`;
        };
        const currentTodayStr = formatLocalDate(today);

        const yest = new Date(today);
        yest.setDate(yest.getDate() - 1);
        const yestStr = formatLocalDate(yest);

        const weekAgo = new Date(today);
        weekAgo.setDate(weekAgo.getDate() - 6);
        const weekStr = formatLocalDate(weekAgo);

        const monthAgo = new Date(today);
        monthAgo.setDate(monthAgo.getDate() - 29);
        const monthStr = formatLocalDate(monthAgo);

        const startOfMonth = formatLocalDate(new Date(today.getFullYear(), today.getMonth(), 1));
        const endOfMonth = formatLocalDate(new Date(today.getFullYear(), today.getMonth() + 1, 0));

        if (startDate === currentTodayStr && endDate === currentTodayStr) return t('today', 'Today');
        if (startDate === yestStr && endDate === yestStr) return t('yesterday', 'Yesterday');
        if (startDate === weekStr && endDate === currentTodayStr) return t('thisWeek', 'This Week');
        if (startDate === startOfMonth && (endDate === endOfMonth || endDate === currentTodayStr)) return t('thisMonth', 'This Month');
        if (startDate === monthStr && endDate === currentTodayStr) return t('pastMonth', 'Past 1 Month');
      }

      if (startDate && endDate && endDate !== startDate) {
        return `${formatDateDisplay(startDate)} — ${formatDateDisplay(endDate)}`;
      }
      if (startDate && endDate === startDate) {
        return formatDateDisplay(startDate);
      }
      if (startDate) {
        return singleEndLabel
          ? `${formatDateDisplay(startDate)} • ${singleEndLabel}`
          : `${formatDateDisplay(startDate)} - ...`;
      }
      return placeholder;
    }
    if (selectedDate) return formatDateDisplay(selectedDate);
    return placeholder;
  };

  // 12-Year Grid range computation
  const yearsGrid = Array.from({ length: 12 }, (_, i) => decadeStart + i);

  // ────────────────── CALENDAR DROPDOWN COMPONENT ──────────────────
  const calendarDropdown = (
    <div
      ref={popupRef}
      dir={isRTL ? 'rtl' : 'ltr'}
      style={
        isInline
          ? {}
          : {
              position: 'fixed',
              left: `${coords.left}px`,
              top: coords.openUpward ? 'auto' : `${coords.top}px`,
              bottom: coords.openUpward ? `${window.innerHeight - coords.top}px` : 'auto',
              width: `${coords.width}px`,
              maxWidth: 'calc(100vw - 24px)',
              maxHeight: `${coords.maxHeight}px`,
              zIndex: 99999,
            }
      }
      className={
        isInline
          ? 'w-[280px] sm:w-[300px] max-w-full p-1 space-y-2 select-none mx-auto'
          : `w-[280px] max-w-[calc(100vw-24px)] p-3 theme-bg-surface theme-border-dropdown theme-radius-lg theme-shadow-popover space-y-2.5 animate-fade-in select-none overflow-y-auto ${popupClassName}`
      }
    >
      {/* â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ 1. MONTH SELECTOR (3x4 Grid) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      {viewMode === 'months' && (
        <div className="space-y-2 animate-fade-in">
          {/* Header with Year Stepper */}
          <div className="flex items-center justify-between pb-1.5">
            <button
              type="button"
              onClick={() => {
                setDecadeStart(Math.floor(viewYear / 12) * 12);
                setViewMode('years');
              }}
              className="flex items-center gap-1 px-1 py-0.5 rounded-md hover:theme-bg-elevated/60 theme-text-primary text-xs font-bold transition cursor-pointer active:scale-95 group"
              title="Click to select year"
            >
              <span>{formatNumber(viewYear, { useGrouping: false })}</span>
              <ChevronIcon isOpen={false} className="w-2.5 h-2.5 theme-accent group-hover:translate-y-0.5 transition-transform" />
            </button>

            <div className="flex items-center gap-0.5">
              <IconButton
                icon={isRTL ? ChevronRightIcon : ChevronLeftIcon}
                size="xs"
                variant="ghost"
                onClick={() => setViewYear((y) => y - 1)}
                title="Previous Year"
              />
              <IconButton
                icon={isRTL ? ChevronLeftIcon : ChevronRightIcon}
                size="xs"
                variant="ghost"
                onClick={() => setViewYear((y) => y + 1)}
                title="Next Year"
              />
            </div>
          </div>

          {/* 3x4 Month Grid */}
          <div className="grid grid-cols-3 gap-1.5 py-1">
            {monthShortNames.map((mShort, idx) => {
              const selectedYm = parseIsoYearMonth(selectedDate);
              const isSelected =
                pickerMode === 'month'
                  ? Boolean(selectedYm && selectedYm.year === viewYear && selectedYm.month === idx)
                  : viewMonth === idx;
              const monthStartStr = `${viewYear}-${String(idx + 1).padStart(2, '0')}-01`;
              const monthLastDay = new Date(viewYear, idx + 1, 0).getDate();
              const monthEndStr = `${viewYear}-${String(idx + 1).padStart(2, '0')}-${String(monthLastDay).padStart(2, '0')}`;

              const isMonthDisabled = Boolean(
                (minDate && monthEndStr < minDate) ||
                (maxDate && monthStartStr > maxDate)
              );

              return (
                <button
                  key={mShort}
                  type="button"
                  disabled={isMonthDisabled}
                  onClick={() => {
                    setViewMonth(idx);
                    if (pickerMode === 'month') {
                      const nextYm = `${viewYear}-${String(idx + 1).padStart(2, '0')}`;
                      setTempStart(nextYm);
                      onSelectDate?.(nextYm);
                      setIsOpen(false);
                    } else {
                      setViewMode('days');
                    }
                  }}
                  className={`h-8 rounded-xl text-xs font-semibold flex items-center justify-center transition-all cursor-pointer border-0 ${
                    isSelected
                      ? 'theme-bg-accent theme-accent-text font-bold shadow-xs scale-102'
                      : isMonthDisabled
                      ? 'opacity-25 cursor-not-allowed line-through'
                      : 'theme-bg-app hover:theme-bg-elevated theme-text-primary active:scale-95'
                  }`}
                >
                  {mShort}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. YEAR SELECTOR (3x4 Grid) */}
      {viewMode === 'years' && (
        <div className="space-y-2 animate-fade-in">
          {/* Decade Stepper Header */}
          <div className="flex items-center justify-between pb-1.5">
            <span className="text-xs font-bold theme-text-primary pl-1">
              {formatNumber(decadeStart, { useGrouping: false })} - {formatNumber(decadeStart + 11, { useGrouping: false })}
            </span>

            <div className="flex items-center gap-0.5">
              <IconButton
                icon={isRTL ? ChevronRightIcon : ChevronLeftIcon}
                size="xs"
                variant="ghost"
                onClick={() => setDecadeStart((d) => d - 12)}
                title="Previous Decade"
              />
              <IconButton
                icon={isRTL ? ChevronLeftIcon : ChevronRightIcon}
                size="xs"
                variant="ghost"
                onClick={() => setDecadeStart((d) => d + 12)}
                title="Next Decade"
              />
            </div>
          </div>

          {/* 3x4 Years Grid */}
          <div className="grid grid-cols-3 gap-1.5 py-1">
            {yearsGrid.map((yr) => {
              const selectedYm = parseIsoYearMonth(selectedDate);
              const isSelected =
                pickerMode === 'year'
                  ? selectedYm?.year === yr || String(selectedDate).trim() === String(yr)
                  : viewYear === yr;
              const yearStartStr = `${yr}-01-01`;
              const yearEndStr = `${yr}-12-31`;

              const isYearDisabled = Boolean(
                (minDate && yearEndStr < minDate) ||
                (maxDate && yearStartStr > maxDate)
              );

              return (
                <button
                  key={yr}
                  type="button"
                  disabled={isYearDisabled}
                  onClick={() => {
                    setViewYear(yr);
                    if (pickerMode === 'year') {
                      const nextY = String(yr);
                      setTempStart(nextY);
                      onSelectDate?.(nextY);
                      setIsOpen(false);
                    } else {
                      setViewMode('months');
                    }
                  }}
                  className={`h-8 rounded-xl text-xs font-semibold flex items-center justify-center transition-all cursor-pointer border-0 ${
                    isSelected
                      ? 'theme-bg-accent theme-accent-text font-bold shadow-xs scale-102'
                      : isYearDisabled
                      ? 'opacity-25 cursor-not-allowed line-through'
                      : 'theme-bg-app hover:theme-bg-elevated theme-text-primary active:scale-95'
                  }`}
                >
                  {formatNumber(yr, { useGrouping: false })}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. STANDARD DAYS VIEW MODE */}
      {viewMode === 'days' && pickerMode === 'date' && (
        <>
          {/* Clean Minimal Header */}
          <div className="flex items-center justify-between pb-1.5">
            <div className="flex flex-col gap-0.5">
              {/* Clickable Month + Year to open Fast Selector */}
              <button
                type="button"
                onClick={() => setViewMode('months')}
                className="flex items-center gap-1.5 px-1 py-0.5 rounded-md hover:theme-bg-elevated/60 theme-text-primary font-bold text-xs transition cursor-pointer active:scale-95 group"
                title="Click to jump month or year"
              >
                <span>{monthNames[viewMonth]} {formatNumber(viewYear, { useGrouping: false })}</span>
                <ChevronIcon isOpen={false} className="w-2.5 h-2.5 theme-accent group-hover:translate-y-0.5 transition-transform" />
              </button>

              {/* Hijri Dynamic Subtitle (Optional) */}
              {effectiveShowHijri && (() => {
                try {
                  const firstDayStr = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-01`;
                  const label = getLocalizedHijriMonthYear(
                    firstDayStr,
                    language,
                    (n: number) => formatNumber(n, { useGrouping: false }),
                    t('hijriEra', 'AH')
                  );
                  if (!label) return null;
                  return (
                    <span className="text-[10px] theme-accent font-semibold leading-none pt-0.5 ps-0.5">
                      {label}
                    </span>
                  );
                } catch {
                  return null;
                }
              })()}
            </div>

            {/* Quick Next/Prev Month Buttons */}
            <div className="flex items-center gap-0.5">
              <IconButton
                icon={isRTL ? ChevronRightIcon : ChevronLeftIcon}
                size="xs"
                variant="ghost"
                disabled={isPrevMonthDisabled}
                onClick={handlePrevMonth}
                title={isPrevMonthDisabled ? 'Previous Month outside range' : 'Previous Month'}
              />
              <IconButton
                icon={isRTL ? ChevronLeftIcon : ChevronRightIcon}
                size="xs"
                variant="ghost"
                disabled={isNextMonthDisabled}
                onClick={handleNextMonth}
                title={isNextMonthDisabled ? 'Next Month outside range' : 'Next Month'}
              />
            </div>
          </div>

          {/* Weekday Row */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {weekdayNames.map((w) => (
              <span key={w} className="text-[11px] font-semibold theme-text-secondary h-6 flex items-center justify-center">
                {w}
              </span>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1 text-center" onMouseLeave={() => setHoverDate('')}>
            {/* Blank offset placeholders from previous month */}
            {Array.from({ length: firstDayOfMonth }).map((_, i) => {
              const prevDateNum = daysInPrevMonth - firstDayOfMonth + i + 1;
              return (
                <span
                  key={`prev-${i}`}
                  className="w-8 h-8 rounded-lg text-[11px] font-medium flex items-center justify-center opacity-25 theme-text-secondary select-none"
                >
                  {formatNumber(prevDateNum, { useGrouping: false })}
                </span>
              );
            })}

            {/* Current Month Days */}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const dayNum = i + 1;
              const monthStr = String(viewMonth + 1).padStart(2, '0');
              const dayStr = String(dayNum).padStart(2, '0');
              const currDateStr = `${viewYear}-${monthStr}-${dayStr}`;

              const isStart = isRange && currDateStr === tempStart;
              const isEnd = isRange && currDateStr === tempEnd;
              const isSelected = isRange ? isStart || isEnd : currDateStr === selectedDate;

              const effectiveEnd = tempEnd || (tempStart && hoverDate && hoverDate >= tempStart ? hoverDate : '');
              const isInRange = isRange && tempStart && effectiveEnd && currDateStr >= tempStart && currDateStr <= effectiveEnd;

              const isToday = currDateStr === todayStr;

              // Date Guard checks
              const isInDisabledRange =
                Array.isArray(disabledRanges) &&
                disabledRanges.some((r) => r?.startDate && r?.endDate && currDateStr >= r.startDate && currDateStr <= r.endDate);

              const isSpecificDisabledDate =
                Array.isArray(disabledDates) && disabledDates.includes(currDateStr);

              const isDisabled =
                (minDate && currDateStr < minDate) ||
                (maxDate && currDateStr > maxDate) ||
                isInDisabledRange ||
                isSpecificDisabledDate;

              return (
                <button
                  key={currDateStr}
                  type="button"
                  disabled={isDisabled}
                  onMouseEnter={() => {
                    if (isRange && tempStart && !tempEnd) {
                      setHoverDate(currDateStr);
                    }
                  }}
                  onClick={() => handleSelectDay(dayNum)}
                  className={`w-8 h-8 text-xs font-medium flex items-center justify-center transition-all cursor-pointer relative select-none ${
                    isSelected
                      ? 'theme-bg-accent theme-accent-text font-bold rounded-lg border border-[var(--accent-main)] z-10'
                      : isInRange
                      ? 'bg-[var(--accent-main)]/15 theme-accent font-semibold rounded-none'
                      : isToday
                      ? 'border border-[var(--accent-main)] theme-accent font-semibold rounded-lg theme-bg-accent-soft/30'
                      : isDisabled
                      ? 'opacity-25 cursor-not-allowed line-through'
                      : 'rounded-lg hover:theme-bg-elevated theme-text-primary active:scale-95'
                  }`}
                >
                  {formatNumber(dayNum, { useGrouping: false })}
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* BOTTOM ACTION BAR */}
      <div className="pt-2 border-0 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {(() => {
            const isTodayDisabled = Boolean((minDate && todayStr < minDate) || (maxDate && todayStr > maxDate));
            return (
              <button
                type="button"
                disabled={isTodayDisabled}
                onClick={handleSelectToday}
                className="text-xs font-semibold theme-text-secondary hover:theme-text-primary px-2 py-0.5 rounded-md hover:theme-bg-elevated transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                title={
                  pickerMode === 'year'
                    ? 'Select Current Year'
                    : pickerMode === 'month'
                    ? 'Select Current Month'
                    : isTodayDisabled
                    ? 'Today is outside valid date range'
                    : 'Select Today'
                }
              >
                {pickerMode === 'year'
                  ? t('thisYear', 'This Year')
                  : pickerMode === 'month'
                  ? t('thisMonth', 'This Month')
                  : t('today', 'Today')}
              </button>
            );
          })()}

          {isRange && singleEndLabel && tempStart && !tempEnd && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRangeSelect?.(tempStart, '');
                setIsOpen(false);
              }}
              className="text-xs font-semibold theme-accent hover:opacity-85 px-2 py-0.5 rounded-md bg-[var(--accent-main)]/10 transition cursor-pointer"
              title="Apply start date as ongoing"
            >
              {singleEndLabel}
            </button>
          )}
        </div>

        {(selectedDate || startDate) && (
          <button
            type="button"
            onClick={handleClear}
            className="text-xs font-medium text-[var(--danger-text)] hover:opacity-80 hover:theme-bg-elevated px-2 py-0.5 rounded-md transition cursor-pointer"
            title="Clear date"
          >
            {t('clear', 'Clear')}
          </button>
        )}
      </div>
    </div>
  );

  const IconToRender = CustomIcon || CalendarIcon;
  const isInteractiveTyping = !isRange && pickerMode === 'date';

  const displayNonTypingValue = (() => {
    if (isRange) return getLabel() === placeholder ? '' : getLabel();
    if (pickerMode === 'year') {
      const y = String(selectedDate || '').slice(0, 4);
      return y ? formatNumber(Number(y), { useGrouping: false }) : '';
    }
    if (pickerMode === 'month') {
      const ym = parseIsoYearMonth(selectedDate);
      return ym ? `${monthNames[ym.month]} ${formatNumber(ym.year, { useGrouping: false })}` : String(selectedDate || '');
    }
    return typedValue;
  })();

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      {!isInline && (
        <div
          className="w-full"
          onClick={() => {
            if (!disabled && !isInteractiveTyping) {
              handleToggle();
            }
          }}
        >
          <CustomInput
            ref={inputRef}
            id={id}
            name={name}
            label={label}
            subLabel={subLabel}
            required={required}
            optional={optional}
            badge={badge}
            headerAction={resolvedHeaderAction}
            onManage={onManage}
            onActionClick={onActionClick}
            actionLabel={actionLabel}
            actionTo={typeof actionTo === 'string' ? actionTo : undefined}
            actionTitle={actionTitle}
            manageLabel={manageLabel}
            manageTitle={manageTitle}
            placeholder={
              placeholder !== 'Select Date'
                ? placeholder
                : isRange
                ? 'Select Date Range'
                : pickerMode === 'month'
                ? 'Select Month & Year'
                : pickerMode === 'year'
                ? 'Select Year'
                : 'dd-mm-yyyy'
            }
            value={
              isInteractiveTyping
                ? isInputFocused
                  ? typedValue
                  : typedValue.replace(/[0-9]/g, (digit) => formatNumber(Number(digit), { useGrouping: false }))
                : displayNonTypingValue
            }
            onKeyDown={isInteractiveTyping ? handleKeyDown : undefined}
            onFocus={isInteractiveTyping ? handleFocus : undefined}
            onBlur={isInteractiveTyping ? handleInputBlur : undefined}
            onPaste={isInteractiveTyping ? handlePaste : undefined}
            readOnly={!isInteractiveTyping || disabled}
            disabled={disabled}
            error={error}
            helperText={helperText}
            size={size}
            variant={variant}
            icon={IconToRender}
            className={inputClassName}
            inputClassName={
              isInteractiveTyping
                ? 'font-mono tracking-wider font-semibold'
                : 'cursor-pointer select-none font-semibold'
            }
            wrapperClassName={wrapperClassName}
            endAdornment={
              <div className="flex items-center gap-1 shrink-0">
                {clearable && (selectedDate || startDate || (!isRange && typedValue)) && !disabled && (
                  <IconButton
                    icon={CloseIcon}
                    size="2xs"
                    variant="ghost"
                    onClick={(e) => {
                      e.stopPropagation();
                      setRawDigits('');
                      setTypedValue('');
                      handleClear(e);
                    }}
                    title="Clear date"
                  />
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleToggle();
                  }}
                  className="p-1 rounded-lg hover:theme-bg-elevated theme-text-secondary transition cursor-pointer border-0 bg-transparent flex items-center justify-center"
                  title="Toggle Calendar Picker"
                >
                  <ChevronIcon isOpen={isOpen} className="w-3.5 h-3.5" />
                </button>
              </div>
            }
          />
        </div>
      )}

      {isInline
        ? calendarDropdown
        : isOpen && coords.top > 0 && typeof document !== 'undefined'
        ? createPortal(calendarDropdown, document.body)
        : null}
    </div>
  );
}
