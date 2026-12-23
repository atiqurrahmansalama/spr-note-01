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
const WHEEL_ITEM_HEIGHT = 34;
const WHEEL_CONTAINER_HEIGHT = 170; // 5 visible rows -> center spacer = (170 - 34) / 2 = 68px
const WHEEL_SPACER_PADDING = (WHEEL_CONTAINER_HEIGHT - WHEEL_ITEM_HEIGHT) / 2;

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
  const clickScrollTimerRef = useRef<number | null>(null);
  const isProgrammaticScrollRef = useRef<boolean>(false);
  const dragMovedRef = useRef<boolean>(false);
  const momentumRafRef = useRef<number | null>(null);
  const dragStateRef = useRef<{
    kind: 'hour' | 'minute';
    pointerId: number;
    startY: number;
    startScrollTop: number;
    lastY: number;
    lastTime: number;
    velocity: number;
    moved: boolean;
  } | null>(null);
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
    if (!containerRef.current || typeof window === 'undefined') return;
    const rect = containerRef.current.getBoundingClientRect();
    const popoverWidth = Math.min(180, Math.max(164, window.innerWidth - 24));
    const popoverHeight = popoverRef.current?.offsetHeight || 256;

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
      isProgrammaticScrollRef.current = true;
      const hEl = hoursScrollRef.current;
      if (hEl) {
        const targetIndex = Math.max(0, HOURS_LIST.indexOf(selHour));
        hEl.scrollTop = (HOURS_LIST.length + targetIndex) * WHEEL_ITEM_HEIGHT;
      }
      const mEl = minutesScrollRef.current;
      if (mEl) {
        const targetIndex = Math.max(0, MINUTES_LIST.indexOf(selMinute));
        mEl.scrollTop = (MINUTES_LIST.length + targetIndex) * WHEEL_ITEM_HEIGHT;
      }
      window.requestAnimationFrame(() => {
        isProgrammaticScrollRef.current = false;
      });
    }, 16);

    return () => {
      window.clearTimeout(timer);
      if (clickScrollTimerRef.current) window.clearTimeout(clickScrollTimerRef.current);
      if (momentumRafRef.current) window.cancelAnimationFrame(momentumRafRef.current);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [isOpen, updatePosition]);

  const handleWheelScroll = useCallback((kind: 'hour' | 'minute') => {
    const el = kind === 'hour' ? hoursScrollRef.current : minutesScrollRef.current;
    if (!el || isProgrammaticScrollRef.current) return;

    const baseLen = kind === 'hour' ? HOURS_LIST.length : MINUTES_LIST.length;
    const singleSetHeight = baseLen * WHEEL_ITEM_HEIGHT;

    if (el.scrollTop < singleSetHeight * 0.4 || el.scrollTop > singleSetHeight * 1.6) {
      isProgrammaticScrollRef.current = true;
      const prevSnap = el.style.scrollSnapType;
      el.style.scrollSnapType = 'none';
      if (el.scrollTop < singleSetHeight * 0.4) {
        el.scrollTop += singleSetHeight;
      } else {
        el.scrollTop -= singleSetHeight;
      }
      window.requestAnimationFrame(() => {
        el.style.scrollSnapType = prevSnap;
        isProgrammaticScrollRef.current = false;
      });
    }

    const rawIndex = Math.round(el.scrollTop / WHEEL_ITEM_HEIGHT);
    const wrappedIndex = ((rawIndex % baseLen) + baseLen) % baseLen;

    if (kind === 'hour') {
      const nextHour = HOURS_LIST[wrappedIndex];
      if (nextHour !== selHour) {
        setSelHour(nextHour);
        commitTime(nextHour, selMinute, selPeriod);
      }
    } else {
      const nextMin = MINUTES_LIST[wrappedIndex];
      if (nextMin !== selMinute) {
        setSelMinute(nextMin);
        commitTime(selHour, nextMin, selPeriod);
      }
    }
  }, [selHour, selMinute, selPeriod]);

  // Keep refs to latest scroll/commit handlers so pointer swipe works smoothly across frames
  const latestWheelHandlerRef = useRef(handleWheelScroll);
  latestWheelHandlerRef.current = handleWheelScroll;

  const snapDrumToNearest = useCallback((kind: 'hour' | 'minute', el: HTMLDivElement) => {
    const nearestTop = Math.round(el.scrollTop / WHEEL_ITEM_HEIGHT) * WHEEL_ITEM_HEIGHT;
    isProgrammaticScrollRef.current = true;
    el.style.scrollSnapType = '';
    el.scrollTo({ top: nearestTop, behavior: 'smooth' });
    if (clickScrollTimerRef.current) window.clearTimeout(clickScrollTimerRef.current);
    clickScrollTimerRef.current = window.setTimeout(() => {
      isProgrammaticScrollRef.current = false;
      latestWheelHandlerRef.current(kind);
    }, 180);
  }, []);

  const handleDrumPointerDown = (kind: 'hour' | 'minute', e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const el = kind === 'hour' ? hoursScrollRef.current : minutesScrollRef.current;
    if (!el) return;

    if (momentumRafRef.current) {
      window.cancelAnimationFrame(momentumRafRef.current);
      momentumRafRef.current = null;
    }

    dragMovedRef.current = false;
    dragStateRef.current = {
      kind,
      pointerId: e.pointerId,
      startY: e.clientY,
      startScrollTop: el.scrollTop,
      lastY: e.clientY,
      lastTime: performance.now(),
      velocity: 0,
      moved: false,
    };
  };

  useEffect(() => {
    if (!isOpen) return;

    const onPointerMove = (e: PointerEvent) => {
      const state = dragStateRef.current;
      if (!state || e.pointerId !== state.pointerId) return;
      const el = state.kind === 'hour' ? hoursScrollRef.current : minutesScrollRef.current;
      if (!el) return;

      const totalDy = e.clientY - state.startY;
      if (!state.moved && Math.abs(totalDy) > 4) {
        state.moved = true;
        dragMovedRef.current = true;
        el.style.scrollSnapType = 'none';
      }

      if (state.moved) {
        e.preventDefault();
        const now = performance.now();
        const dt = Math.max(1, now - state.lastTime);
        const stepDy = state.lastY - e.clientY;
        state.velocity = stepDy / dt;
        state.lastY = e.clientY;
        state.lastTime = now;

        el.scrollTop = state.startScrollTop - totalDy;
        // Adjust anchor if infinite wrap shifted scrollTop
        const baseLen = state.kind === 'hour' ? HOURS_LIST.length : MINUTES_LIST.length;
        const singleSetHeight = baseLen * WHEEL_ITEM_HEIGHT;
        if (el.scrollTop < singleSetHeight * 0.4) {
          el.scrollTop += singleSetHeight;
          state.startScrollTop += singleSetHeight;
        } else if (el.scrollTop > singleSetHeight * 1.6) {
          el.scrollTop -= singleSetHeight;
          state.startScrollTop -= singleSetHeight;
        }
        latestWheelHandlerRef.current(state.kind);
      }
    };

    const onPointerEnd = (e: PointerEvent) => {
      const state = dragStateRef.current;
      if (!state || e.pointerId !== state.pointerId) return;
      dragStateRef.current = null;

      const el = state.kind === 'hour' ? hoursScrollRef.current : minutesScrollRef.current;
      if (!el || !state.moved) return;

      // Clear accidental click flag cleanly after pointerup settles
      window.setTimeout(() => {
        dragMovedRef.current = false;
      }, 60);

      let velocity = state.velocity;
      const kind = state.kind;

      if (Math.abs(velocity) > 0.14) {
        let lastFrameTime = performance.now();
        const stepGlide = (now: number) => {
          const dt = Math.min(32, Math.max(1, now - lastFrameTime));
          lastFrameTime = now;

          el.scrollTop += velocity * dt;
          const baseLen = kind === 'hour' ? HOURS_LIST.length : MINUTES_LIST.length;
          const singleSetHeight = baseLen * WHEEL_ITEM_HEIGHT;
          if (el.scrollTop < singleSetHeight * 0.4) {
            el.scrollTop += singleSetHeight;
          } else if (el.scrollTop > singleSetHeight * 1.6) {
            el.scrollTop -= singleSetHeight;
          }
          latestWheelHandlerRef.current(kind);

          velocity *= Math.pow(0.91, dt / 16);
          if (Math.abs(velocity) > 0.04) {
            momentumRafRef.current = window.requestAnimationFrame(stepGlide);
          } else {
            momentumRafRef.current = null;
            snapDrumToNearest(kind, el);
          }
        };
        momentumRafRef.current = window.requestAnimationFrame(stepGlide);
      } else {
        snapDrumToNearest(kind, el);
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerEnd);
    window.addEventListener('pointercancel', onPointerEnd);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerEnd);
      window.removeEventListener('pointercancel', onPointerEnd);
    };
  }, [isOpen, snapDrumToNearest]);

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

  const scrollColumnToIndex = (kind: 'hour' | 'minute', index: number) => {
    const el = kind === 'hour' ? hoursScrollRef.current : minutesScrollRef.current;
    if (!el) return;
    isProgrammaticScrollRef.current = true;
    el.scrollTo({ top: index * WHEEL_ITEM_HEIGHT, behavior: 'smooth' });
    if (clickScrollTimerRef.current) window.clearTimeout(clickScrollTimerRef.current);
    clickScrollTimerRef.current = window.setTimeout(() => {
      isProgrammaticScrollRef.current = false;
    }, 320);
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
        <div className="flex items-center justify-between gap-1.5 mb-2 min-w-0">
          {label ? (
            <label
              htmlFor={triggerId}
              className="block text-xs font-bold uppercase tracking-wider theme-text-secondary truncate min-w-0"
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
          error ? 'theme-bg-danger-soft' : 'theme-bg-surface hover:theme-bg-elevated/40'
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
            width: Math.min(180, typeof window !== 'undefined' ? Math.max(164, window.innerWidth - 24) : 180),
          }}
          className="p-2.5 rounded-2xl theme-bg-surface border-0 shadow-2xl animate-fade-in flex flex-col gap-2 select-none"
        >
          {/* 2 Columns Only: Hour & Min */}
          <div className="grid grid-cols-2 gap-1.5 text-[10px] font-bold uppercase tracking-wider theme-text-secondary px-1">
            <span className="text-center">Hour</span>
            <span className="text-center">Min</span>
          </div>

          {/* Wheel Drum Container: Fixed Center Accent Band while only numbers scroll cleanly */}
          <div
            className="relative grid grid-cols-2 gap-1.5 overflow-hidden"
            style={{ height: WHEEL_CONTAINER_HEIGHT }}
          >
            {/* Fixed Centered Selection Highlight Band (Stays stationary while numbers scroll) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0.5 top-1/2 -translate-y-1/2 grid grid-cols-2 gap-1.5 z-0"
              style={{ height: WHEEL_ITEM_HEIGHT }}
            >
              <div
                className="h-full rounded-xl theme-bg-accent shadow-xs"
                style={{ backgroundColor: 'var(--accent-main)' }}
              />
              <div
                className="h-full rounded-xl theme-bg-accent shadow-xs"
                style={{ backgroundColor: 'var(--accent-main)' }}
              />
            </div>

            {/* Subtle Top & Bottom Edge Fade Masks */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-6 bg-gradient-to-b from-[var(--bg-surface)] to-transparent z-20"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-[var(--bg-surface)] to-transparent z-20"
            />

            {/* Hours Scroll Wheel */}
            <div
              ref={hoursScrollRef}
              onPointerDown={(e) => handleDrumPointerDown('hour', e)}
              onScroll={() => handleWheelScroll('hour')}
              style={{
                paddingTop: WHEEL_SPACER_PADDING,
                paddingBottom: WHEEL_SPACER_PADDING,
                touchAction: 'none',
              }}
              className="relative z-10 h-full overflow-y-auto scrollbar-none snap-y snap-proximity cursor-grab active:cursor-grabbing select-none"
            >
              {REPEATED_HOURS.map((h, idx) => {
                const isSel = selHour === h;
                return (
                  <button
                    key={`hr-${h}-${idx}`}
                    type="button"
                    style={{ height: WHEEL_ITEM_HEIGHT }}
                    onClick={() => {
                      if (dragMovedRef.current) {
                        dragMovedRef.current = false;
                        return;
                      }
                      setSelHour(h);
                      commitTime(h, selMinute, selPeriod);
                      scrollColumnToIndex('hour', idx);
                    }}
                    className={`w-full snap-center flex items-center justify-center text-xs rounded-xl font-mono transition-[transform,opacity,color] duration-150 ease-out cursor-grab active:cursor-grabbing border-0 bg-transparent ${
                      isSel
                        ? 'theme-accent-text font-bold scale-105'
                        : 'theme-text-secondary hover:theme-text-primary opacity-75'
                    }`}
                  >
                    {String(h).padStart(2, '0')}
                  </button>
                );
              })}
            </div>

            {/* Minutes Scroll Wheel */}
            <div
              ref={minutesScrollRef}
              onPointerDown={(e) => handleDrumPointerDown('minute', e)}
              onScroll={() => handleWheelScroll('minute')}
              style={{
                paddingTop: WHEEL_SPACER_PADDING,
                paddingBottom: WHEEL_SPACER_PADDING,
                touchAction: 'none',
              }}
              className="relative z-10 h-full overflow-y-auto scrollbar-none snap-y snap-proximity cursor-grab active:cursor-grabbing select-none"
            >
              {REPEATED_MINUTES.map((m, idx) => {
                const isSel = selMinute === m;
                return (
                  <button
                    key={`min-${m}-${idx}`}
                    type="button"
                    style={{ height: WHEEL_ITEM_HEIGHT }}
                    onClick={() => {
                      if (dragMovedRef.current) {
                        dragMovedRef.current = false;
                        return;
                      }
                      setSelMinute(m);
                      commitTime(selHour, m, selPeriod);
                      scrollColumnToIndex('minute', idx);
                    }}
                    className={`w-full snap-center flex items-center justify-center text-xs rounded-xl font-mono transition-[transform,opacity,color] duration-150 ease-out cursor-grab active:cursor-grabbing border-0 bg-transparent ${
                      isSel
                        ? 'theme-accent-text font-bold scale-105'
                        : 'theme-text-secondary hover:theme-text-primary opacity-75'
                    }`}
                  >
                    {String(m).padStart(2, '0')}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Refined Bottom Bar: Animated AM/PM Segmented Pill on one side, Compact Live Preview on the other */}
          <div className="px-2 py-1.5 rounded-xl theme-bg-sub flex items-center justify-between gap-2 text-xs">
            <div className="relative inline-grid grid-cols-2 items-center p-0.5 rounded-lg theme-bg-surface shadow-xs">
              <span
                aria-hidden="true"
                className="absolute top-0.5 bottom-0.5 rounded-md theme-bg-accent shadow-xs transition-all duration-200 ease-out"
                style={{
                  width: 'calc(50% - 2px)',
                  left: selPeriod === 'pm' ? 'calc(50% + 1px)' : '2px',
                  backgroundColor: 'var(--accent-main)',
                }}
              />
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
                    className={`relative z-10 px-2 py-1 text-[10px] rounded-md font-bold uppercase tracking-wide transition-colors duration-150 text-center cursor-pointer border-0 bg-transparent ${
                      isSel ? 'theme-accent-text' : 'theme-text-secondary hover:theme-text-primary'
                    }`}
                  >
                    {p}
                  </button>
                );
              })}
            </div>

            <span className="font-mono text-[11px] font-bold theme-accent tabular-nums tracking-tight pe-0.5 transition-all duration-150">
              {value
                ? formatTime12(value)
                : formatTime12(
                    `${selPeriod === 'pm' ? (selHour % 12) + 12 : selHour % 12}:${selMinute}`
                  )}
            </span>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

export { CustomTimePicker as InlineTimePicker };
