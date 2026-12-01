import React, { useState, useRef, useEffect, useMemo, useCallback, useId } from 'react';
import { createPortal } from 'react-dom';
import { ClockIcon, ChevronIcon, AlertCircleIcon } from './Icons';

/**
 * Formats a 24-hour time string ("09:00", "14:30:00") into compact 12-hour string (e.g. "9:00am").
 */
export function formatTime12(timeStr?: string | null): string {
  if (!timeStr) return '';
  const parts = String(timeStr).split(':');
  let h = parseInt(parts[0], 10);
  const m = String(parseInt(parts[1] || '0', 10) || 0).padStart(2, '0');
  if (isNaN(h)) return String(timeStr);
  const ampm = h >= 12 ? 'pm' : 'am';
  h = h % 12;
  if (h === 0) h = 12;
  return `${h}:${m}${ampm}`;
}

/**
 * Formats a 24-hour time string into standard padded display string (e.g. "08:45 AM").
 */
export function formatDisplayTime(timeStr?: string | null): string {
  if (!timeStr) return '';
  const parts = String(timeStr).split(':');
  let h = parseInt(parts[0], 10);
  const m = String(parseInt(parts[1] || '0', 10) || 0).padStart(2, '0');
  if (isNaN(h)) return String(timeStr);
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12;
  if (h === 0) h = 12;
  return `${String(h).padStart(2, '0')}:${m} ${ampm}`;
}

export interface CustomTimePickerProps {
  value?: string | null;
  onChange?: (val: string) => void;
  label?: React.ReactNode;
  rightElement?: React.ReactNode;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  error?: string | null;
  size?: 'sm' | 'md' | 'lg' | string;
  direction?: 'auto' | 'up' | 'down' | string;
  id?: string;
  className?: string;
}

export type InlineTimePickerProps = CustomTimePickerProps;

const HOURS_LIST = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const MINUTES_LIST = Array.from({ length: 60 }, (_, i) => i);
const REPEATED_HOURS = [...HOURS_LIST, ...HOURS_LIST, ...HOURS_LIST];
const REPEATED_MINUTES = [...MINUTES_LIST, ...MINUTES_LIST, ...MINUTES_LIST];

/**
 * Canonical Enterprise Time Picker (Calendar & Events Cyclic Scroll Standard).
 * Single source of truth reused across Calendar, Routines, Attendance, Exams, and Staff modules.
 */
export default function CustomTimePicker({
  value = '',
  onChange,
  label,
  rightElement = null,
  placeholder = 'Choose Time',
  required = false,
  disabled = false,
  readOnly = false,
  error = null,
  size = 'md',
  direction = 'auto',
  id,
  className = '',
}: CustomTimePickerProps): React.JSX.Element {
  const generatedId = useId();
  const triggerId = id || `${generatedId}-time-picker`;

  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const hoursScrollRef = useRef<HTMLDivElement>(null);
  const minutesScrollRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);

  const parsed = useMemo(() => {
    if (!value) return { hour: 9, minute: 0, period: 'am' };
    const [hStr, mStr] = String(value).split(':');
    const h = parseInt(hStr, 10);
    const m = parseInt(mStr || '0', 10) || 0;
    const validH = isNaN(h) ? 9 : h;
    const period = validH >= 12 ? 'pm' : 'am';
    let hour = validH % 12;
    if (hour === 0) hour = 12;
    return { hour, minute: m, period };
  }, [value]);

  const [selHour, setSelHour] = useState(parsed.hour);
  const [selMinute, setSelMinute] = useState(parsed.minute);
  const [selPeriod, setSelPeriod] = useState(parsed.period);

  useEffect(() => {
    setSelHour(parsed.hour);
    setSelMinute(parsed.minute);
    setSelPeriod(parsed.period);
  }, [parsed]);

  const updatePosition = useCallback(() => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const popoverWidth = 230;
    const popoverHeight = 250;

    let left = rect.left;
    if (left + popoverWidth > window.innerWidth - 12) {
      left = window.innerWidth - popoverWidth - 12;
    }
    if (left < 12) left = 12;

    let top = rect.bottom + 6;
    if (
      direction === 'up' ||
      (direction !== 'down' && top + popoverHeight > window.innerHeight - 12)
    ) {
      top = Math.max(12, rect.top - popoverHeight - 6);
    }

    setCoords({ top, left });
  }, [direction]);

  useEffect(() => {
    if (!isOpen) return;

    updatePosition();
    const handleScrollOrResize = (e?: Event) => {
      if (e?.target && popoverRef.current && popoverRef.current.contains(e.target as Node)) return;
      updatePosition();
    };
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);

    const timer = window.setTimeout(() => {
      const hEl = hoursScrollRef.current;
      if (hEl) {
        const singleSetHeight = hEl.scrollHeight / 3;
        const targetIndex = HOURS_LIST.indexOf(selHour);
        const itemHeight = singleSetHeight / 12;
        hEl.scrollTop =
          singleSetHeight + targetIndex * itemHeight - hEl.clientHeight / 2 + itemHeight / 2;
      }
      const mEl = minutesScrollRef.current;
      if (mEl) {
        const singleSetHeight = mEl.scrollHeight / 3;
        const targetIndex = MINUTES_LIST.indexOf(selMinute);
        const itemHeight = singleSetHeight / 60;
        mEl.scrollTop =
          singleSetHeight + targetIndex * itemHeight - mEl.clientHeight / 2 + itemHeight / 2;
      }
    }, 50);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [isOpen, updatePosition, selHour, selMinute]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutsideOrKey = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent) {
        if (e.key === 'Escape') setIsOpen(false);
        return;
      }
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node) &&
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideOrKey);
    document.addEventListener('keydown', handleOutsideOrKey);
    return () => {
      document.removeEventListener('mousedown', handleOutsideOrKey);
      document.removeEventListener('keydown', handleOutsideOrKey);
    };
  }, [isOpen]);

  const handleInfiniteScroll = (el: HTMLDivElement | null) => {
    if (!el) return;
    const singleSetHeight = el.scrollHeight / 3;
    if (el.scrollTop < singleSetHeight * 0.25) {
      el.scrollTop += singleSetHeight;
    } else if (el.scrollTop > singleSetHeight * 1.75) {
      el.scrollTop -= singleSetHeight;
    }
  };

  const commitTime = (h: number, m: number, p: string) => {
    let hour24 = h % 12;
    if (p === 'pm') hour24 += 12;
    const hh = String(hour24).padStart(2, '0');
    const mm = String(m).padStart(2, '0');
    onChange?.(`${hh}:${mm}`);
  };

  const heightClass =
    size === 'sm'
      ? 'h-[38px] min-h-[38px] px-3 py-1.5 text-xs'
      : size === 'lg'
      ? 'h-[50px] min-h-[50px] px-4 py-3 text-sm'
      : 'h-[46px] min-h-[46px] px-3.5 py-2.5 text-xs sm:text-sm';

  return (
    <div ref={containerRef} className={`relative flex-1 min-w-0 ${className}`}>
      {(label || rightElement) && (
        <div className="flex items-center justify-between gap-2 mb-2">
          {label ? (
            <label
              htmlFor={triggerId}
              className="block text-xs font-bold uppercase tracking-wider theme-text-secondary"
            >
              <span>{label}</span>
              {required && <span className="theme-danger ms-1">*</span>}
            </label>
          ) : (
            <span />
          )}
          {rightElement}
        </div>
      )}

      <button
        id={triggerId}
        type="button"
        disabled={disabled}
        onClick={() => {
          if (disabled || readOnly) return;
          setIsOpen((prev) => !prev);
        }}
        className={`w-full ${heightClass} flex items-center justify-between font-semibold rounded-2xl border-0 shadow-xs transition focus:outline-none ${
          error ? 'theme-bg-danger-soft' : 'theme-bg-surface hover:theme-bg-elevated/50'
        } ${disabled || readOnly ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <ClockIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
          <span
            className={`font-semibold font-mono truncate ${
              value ? 'theme-text-primary' : 'theme-text-muted'
            }`}
          >
            {value ? formatTime12(value) : placeholder}
          </span>
        </div>
        <ChevronIcon
          className={`w-3.5 h-3.5 theme-text-secondary transition-transform shrink-0 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {error && (
        <p className="mt-1.5 text-[11px] font-medium theme-danger flex items-center gap-1">
          <AlertCircleIcon className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}

      {isOpen && coords && typeof document !== 'undefined' && createPortal(
        <div
          ref={popoverRef}
          style={{
            position: 'fixed',
            top: coords.top,
            left: coords.left,
            zIndex: 99999,
            width: 230,
          }}
          className="p-2.5 rounded-2xl theme-bg-surface border-0 shadow-2xl animate-fade-in flex flex-col gap-1.5 select-none"
        >
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider theme-text-secondary px-1 pb-1 border-b theme-border">
            <span className="flex-1 text-center">Hour</span>
            <span className="flex-1 text-center">Min</span>
            <span className="w-12 text-center">Period</span>
          </div>

          <div className="flex gap-1.5 h-44">
            {/* Hours Column */}
            <div
              ref={hoursScrollRef}
              onScroll={() => handleInfiniteScroll(hoursScrollRef.current)}
              className="flex-1 overflow-y-auto scrollbar-none space-y-0.5"
            >
              {REPEATED_HOURS.map((h, idx) => {
                const isSel = selHour === h;
                return (
                  <button
                    key={`hr-${h}-${idx}`}
                    type="button"
                    onClick={() => {
                      setSelHour(h);
                      commitTime(h, selMinute, selPeriod);
                    }}
                    className={`w-full py-1 text-xs rounded-xl font-mono transition text-center cursor-pointer border-0 ${
                      isSel
                        ? 'theme-bg-accent theme-accent-text font-bold shadow-xs'
                        : 'hover:theme-bg-elevated theme-text-primary'
                    }`}
                  >
                    {String(h).padStart(2, '0')}
                  </button>
                );
              })}
            </div>

            {/* Minutes Column */}
            <div
              ref={minutesScrollRef}
              onScroll={() => handleInfiniteScroll(minutesScrollRef.current)}
              className="flex-1 overflow-y-auto scrollbar-none px-0.5 space-y-0.5 border-0"
            >
              {REPEATED_MINUTES.map((m, idx) => {
                const isSel = selMinute === m;
                return (
                  <button
                    key={`min-${m}-${idx}`}
                    type="button"
                    onClick={() => {
                      setSelMinute(m);
                      commitTime(selHour, m, selPeriod);
                    }}
                    className={`w-full py-1 text-xs rounded-xl font-mono transition text-center cursor-pointer border-0 ${
                      isSel
                        ? 'theme-bg-accent theme-accent-text font-bold shadow-xs'
                        : 'hover:theme-bg-elevated theme-text-primary'
                    }`}
                  >
                    {String(m).padStart(2, '0')}
                  </button>
                );
              })}
            </div>

            {/* AM / PM Column */}
            <div className="w-12 flex flex-col justify-center space-y-1">
              {['am', 'pm'].map((p) => {
                const isSel = selPeriod === p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      setSelPeriod(p);
                      commitTime(selHour, selMinute, p);
                    }}
                    className={`w-full py-2 text-xs rounded-xl font-bold uppercase transition text-center cursor-pointer border-0 ${
                      isSel
                        ? 'theme-bg-accent theme-accent-text shadow-xs'
                        : 'theme-bg-tile hover:theme-bg-elevated theme-text-primary'
                    }`}
                  >
                    {p}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-1.5 border-t theme-border flex items-center justify-between text-xs">
            <span className="font-mono text-[11px] font-bold theme-text-primary">
              {value ? formatTime12(value) : formatTime12(`${selPeriod === 'pm' ? (selHour % 12) + 12 : selHour % 12}:${selMinute}`)}
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="px-2.5 py-0.5 rounded-lg text-[11px] font-semibold theme-bg-elevated hover:theme-bg-elevated/80 theme-text-primary cursor-pointer border-0"
            >
              Done
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

export { CustomTimePicker as InlineTimePicker };
