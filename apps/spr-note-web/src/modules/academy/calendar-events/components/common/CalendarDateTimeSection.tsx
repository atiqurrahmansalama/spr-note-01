/**
 * Calendar Date & Timing Reusable Section Component
 * ===================================================
 * Canonical Date & Timing block reused across all 4 calendar/productivity workflows:
 * 1. Add Academic Event
 * 2. Add Working Schedule
 * 3. Assign Official Duty
 * 4. Create Personal Task
 *
 * Design & Standards:
 * - Adheres to Rule 14 (Borderless soft surfaces, zero boxed cards, rounded-3xl / rounded-2xl).
 * - Adheres to Rule 5 & 17 (Container responsiveness with @container and @[480px]:grid-cols-2).
 * - Zero hardcoded colors, zero emojis (RULE 1 & user_rules).
 * - Multi-language localization support via useCalendarTranslation.
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import ReusableCalendar from '@/components/common/ReusableCalendar';
import {
  formatTime12,
  InlineTimePicker,
  type InlineTimePickerProps,
} from '@repo/ui';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomButton from '@/components/ui/CustomButton';
import { DrawerSection } from '@/components/layout';
import {
  CalendarIcon,
  ChevronIcon,
  CheckIcon,
  ClockIcon,
} from '@/components/ui/Icons';
import { useCalendarTranslation } from '../../locales';

export { InlineTimePicker, formatTime12, type InlineTimePickerProps };

export interface UntilWhenPickerProps {
  until?: 'ONGOING' | 'DATE' | string;
  untilDate?: string;
  startDate?: string;
  onChangeUntil: (until: 'ONGOING' | 'DATE' | string) => void;
  onChangeUntilDate: (date: string) => void;
}

export function UntilWhenPicker({
  until = 'ONGOING',
  untilDate = '',
  startDate = '',
  onChangeUntil,
  onChangeUntilDate,
}: UntilWhenPickerProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const { t } = useCalendarTranslation();

  const frequencyOptions = useMemo(
    () => [
      { value: 'WEEKLY', label: t('freqWeekly', 'Every Week') },
      { value: 'BIWEEKLY', label: t('freqBiweekly', 'Every 2 Weeks') },
      { value: 'MONTHLY', label: t('freqMonthly', 'Every Month') },
      { value: 'YEARLY', label: t('freqYearly', 'Annually') },
    ],
    [t]
  );

  const weekdayInitials = useMemo(
    () => [
      { day: 0, label: t('weekdayInitial_0', 'S'), name: t('weekday_SUNDAY', 'Sunday') },
      { day: 1, label: t('weekdayInitial_1', 'M'), name: t('weekday_MONDAY', 'Monday') },
      { day: 2, label: t('weekdayInitial_2', 'T'), name: t('weekday_TUESDAY', 'Tuesday') },
      { day: 3, label: t('weekdayInitial_3', 'W'), name: t('weekday_WEDNESDAY', 'Wednesday') },
      { day: 4, label: t('weekdayInitial_4', 'T'), name: t('weekday_THURSDAY', 'Thursday') },
      { day: 5, label: t('weekdayInitial_5', 'F'), name: t('weekday_FRIDAY', 'Friday') },
      { day: 6, label: t('weekdayInitial_6', 'S'), name: t('weekday_SATURDAY', 'Saturday') },
    ],
    [t]
  );

  const timePickerLabels = useMemo(
    () => ({
      placeholder: t('chooseTime', 'Choose Time'),
      hourLabel: t('timeHour', 'Hour'),
      minuteLabel: t('timeMin', 'Min'),
      amLabel: t('timeAm', 'AM'),
      pmLabel: t('timePm', 'PM'),
    }),
    [t]
  );

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsMenuOpen(false);
        setIsCalendarOpen(false);
      }
    };
    if (isMenuOpen || isCalendarOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isMenuOpen, isCalendarOpen]);

  const handleSelectOngoing = () => {
    onChangeUntil('ONGOING');
    onChangeUntilDate('');
    setIsMenuOpen(false);
    setIsCalendarOpen(false);
  };

  const handleSelectSpecificDate = () => {
    onChangeUntil('DATE');
    if (!untilDate) {
      onChangeUntilDate(startDate || new Date().toISOString().split('T')[0]);
    }
    setIsMenuOpen(false);
    setIsCalendarOpen(true);
  };

  const handleToggle = () => {
    if (until === 'DATE') {
      setIsCalendarOpen((prev) => !prev);
      setIsMenuOpen(false);
    } else {
      setIsMenuOpen((prev) => !prev);
      setIsCalendarOpen(false);
    }
  };

  const formatDateDisplay = (dStr?: string) => {
    if (!dStr) return '';
    const [y, m, d] = String(dStr).split('-');
    return `${d}/${m}/${y ? y.slice(2) : ''}`;
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="flex items-center justify-between mb-2">
        <label className="block text-xs font-bold uppercase tracking-wider theme-text-secondary truncate">
          {t('untilWhen', 'Until when?')}
        </label>
        {until === 'DATE' && (
          <button
            type="button"
            onClick={handleSelectOngoing}
            className="text-[10px] theme-accent hover:underline font-semibold cursor-pointer uppercase tracking-wider"
            title={t('resetToOngoing', 'Reset')}
          >
            {t('resetToOngoing', 'Reset')}
          </button>
        )}
      </div>

      {/* Trigger Button */}
      <button
        type="button"
        onClick={handleToggle}
        className="w-full min-h-[46px] flex items-center justify-between px-3.5 py-2.5 rounded-2xl theme-bg-surface border-0 theme-text-primary text-xs sm:text-sm font-semibold hover:theme-bg-elevated/40 focus:outline-none transition-all duration-200 cursor-pointer select-none shadow-xs"
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {until === 'DATE' ? (
            <>
              <CalendarIcon className="w-4 h-4 theme-accent shrink-0" />
              <span className="truncate font-medium">
                {untilDate ? formatDateDisplay(untilDate) : t('specifyDate', 'Specify date')}
              </span>
            </>
          ) : (
            <span className="truncate font-medium">{t('ongoing', 'Ongoing')}</span>
          )}
        </div>
        <ChevronIcon isOpen={isMenuOpen || isCalendarOpen} className="w-3.5 h-3.5 theme-text-secondary shrink-0 ml-1" />
      </button>

      {/* Menu Dropdown when choosing between Ongoing and Specific Date */}
      {isMenuOpen && (
        <div className="absolute z-50 right-0 left-0 mt-1.5 p-1.5 theme-bg-surface border-0 rounded-2xl shadow-xl space-y-1 animate-fade-in select-none">
          <button
            type="button"
            onClick={handleSelectOngoing}
            className={`w-full text-left px-3 py-2 text-xs rounded-xl transition flex items-center justify-between cursor-pointer border-0 ${
              until === 'ONGOING'
                ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 theme-accent font-bold'
                : 'theme-bg-app hover:theme-bg-elevated/40 theme-text-primary'
            }`}
          >
            <span>{t('ongoing', 'Ongoing')}</span>
            {until === 'ONGOING' && (
              <span className="w-4 h-4 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shadow-xs shrink-0">
                <CheckIcon className="w-2.5 h-2.5" />
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={handleSelectSpecificDate}
            className={`w-full text-left px-3 py-2 text-xs rounded-xl transition flex items-center justify-between cursor-pointer border-0 ${
              until === 'DATE'
                ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 theme-accent font-bold'
                : 'theme-bg-app hover:theme-bg-elevated/40 theme-text-primary'
            }`}
          >
            <div className="flex items-center gap-2">
              <CalendarIcon className="w-3.5 h-3.5 theme-accent" />
              <span>{t('specifyDate', 'Specify date')}</span>
            </div>
            {until === 'DATE' && (
              <span className="w-4 h-4 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shadow-xs shrink-0">
                <CheckIcon className="w-2.5 h-2.5" />
              </span>
            )}
          </button>
        </div>
      )}

      {/* Calendar Picker Popup (Directly below Until when?) */}
      {isCalendarOpen && (
        <div className="absolute z-50 right-0 mt-1.5 w-72 p-4 theme-bg-surface border-0 rounded-2xl shadow-xl space-y-3 animate-fade-in select-none">
          <ReusableCalendar
            isInline={true}
            selectedDate={untilDate || startDate || new Date().toISOString().split('T')[0]}
            minDate={startDate}
            onSelectDate={(newDate) => {
              onChangeUntil('DATE');
              onChangeUntilDate(newDate);
              setIsCalendarOpen(false);
            }}
          />
          <div className="pt-2 border-0 flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={handleSelectOngoing}
              className="text-xs font-semibold theme-text-secondary hover:theme-text-primary cursor-pointer"
            >
              {t('resetToOngoing', 'Reset')}
            </button>
            <CustomButton
              type="button"
              variant="primary"
              size="xs"
              onClick={() => setIsCalendarOpen(false)}
            >
              {t('done', 'Done')}
            </CustomButton>
          </div>
        </div>
      )}
    </div>
  );
}

export interface CalendarDateTimeSectionProps {
  startDate: string;
  endDate?: string;
  until?: 'ONGOING' | 'DATE' | string;
  isFullDay?: boolean;
  startTime?: string;
  endTime?: string;
  repeats?: boolean;
  repeatDays?: number[];
  frequency?: string;

  // Visual & Feature Customization Flags
  title?: string;
  dateLabel?: string;
  timeLabel?: string;
  showUntilPicker?: boolean;
  showAllDayToggle?: boolean;
  showTimePickers?: boolean;
  singleTimeMode?: boolean; // When true, displays 1 time picker instead of From/To
  showRecurrence?: boolean;

  // Change Handlers
  onChangeStartDate: (date: string) => void;
  onChangeEndDate?: (date: string) => void;
  onChangeUntil?: (until: 'ONGOING' | 'DATE' | string) => void;
  onChangeIsFullDay?: (isFullDay: boolean) => void;
  onChangeStartTime?: (time: string) => void;
  onChangeEndTime?: (time: string) => void;
  onChangeRepeats?: (repeats: boolean) => void;
  onChangeRepeatDays?: (days: number[]) => void;
  onChangeFrequency?: (frequency: string) => void;

  validationErrors?: {
    startDate?: string;
    startTime?: string;
    endTime?: string;
  };
}

export function CalendarDateTimeSection({
  startDate,
  endDate,
  until = 'ONGOING',
  isFullDay = false,
  startTime = '09:00',
  endTime = '17:00',
  repeats = false,
  repeatDays = [0, 1, 2, 3, 4],
  frequency = 'WEEKLY',

  title,
  dateLabel,
  timeLabel,
  showUntilPicker = true,
  showAllDayToggle = true,
  showTimePickers = true,
  singleTimeMode = false,
  showRecurrence = false,

  onChangeStartDate,
  onChangeEndDate,
  onChangeUntil,
  onChangeIsFullDay,
  onChangeStartTime,
  onChangeEndTime,
  onChangeRepeats,
  onChangeRepeatDays,
  onChangeFrequency,

  validationErrors = {},
}: CalendarDateTimeSectionProps) {
  const { t } = useCalendarTranslation();

  const frequencyOptions = useMemo(
    () => [
      { value: 'WEEKLY', label: t('freqWeekly', 'Every Week') },
      { value: 'BIWEEKLY', label: t('freqBiweekly', 'Every 2 Weeks') },
      { value: 'MONTHLY', label: t('freqMonthly', 'Every Month') },
      { value: 'YEARLY', label: t('freqYearly', 'Annually') },
    ],
    [t]
  );

  const weekdayInitials = useMemo(
    () => [
      { day: 0, label: t('weekdayInitial_0', 'S'), name: t('weekday_SUNDAY', 'Sunday') },
      { day: 1, label: t('weekdayInitial_1', 'M'), name: t('weekday_MONDAY', 'Monday') },
      { day: 2, label: t('weekdayInitial_2', 'T'), name: t('weekday_TUESDAY', 'Tuesday') },
      { day: 3, label: t('weekdayInitial_3', 'W'), name: t('weekday_WEDNESDAY', 'Wednesday') },
      { day: 4, label: t('weekdayInitial_4', 'T'), name: t('weekday_THURSDAY', 'Thursday') },
      { day: 5, label: t('weekdayInitial_5', 'F'), name: t('weekday_FRIDAY', 'Friday') },
      { day: 6, label: t('weekdayInitial_6', 'S'), name: t('weekday_SATURDAY', 'Saturday') },
    ],
    [t]
  );

  const timePickerLabels = useMemo(
    () => ({
      placeholder: t('chooseTime', 'Choose Time'),
      hourLabel: t('timeHour', 'Hour'),
      minuteLabel: t('timeMin', 'Min'),
      amLabel: t('timeAm', 'AM'),
      pmLabel: t('timePm', 'PM'),
    }),
    [t]
  );

  const toggleRepeatDay = (day: number) => {
    if (!onChangeRepeatDays) return;
    const currentDays = repeatDays || [];
    if (currentDays.includes(day)) {
      if (currentDays.length > 1) {
        onChangeRepeatDays(currentDays.filter((d) => d !== day));
      }
    } else {
      onChangeRepeatDays([...currentDays, day].sort((a, b) => a - b));
    }
  };

  return (
    <DrawerSection
      title={title || t('dateAndTiming', 'Date & Timing')}
      icon={ClockIcon}
      variant="streamlined"
    >
      {/* 1. Unified Single Calendar Range Picker (1st click = Start Date, 2nd click = End Date) */}
      <div>
        <ReusableCalendar
          isRange={true}
          disablePresetSummary={true}
          singleEndLabel={showUntilPicker ? t('ongoing', 'Ongoing') : undefined}
          label={dateLabel || (showUntilPicker ? t('dateAndDuration', 'Date & Duration') : t('dateLabel', 'Date'))}
          startDate={startDate}
          endDate={showUntilPicker ? (until === 'DATE' ? endDate : '') : (endDate || startDate)}
          showHijri={true}
          showTimezone={true}
          headerAction={
            showUntilPicker && until === 'DATE' && endDate ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onChangeUntil?.('ONGOING');
                  onChangeEndDate?.('');
                }}
                className="text-[11px] font-semibold theme-accent hover:underline cursor-pointer border-0 bg-transparent"
              >
                {t('resetToOngoing', 'Reset')}
              </button>
            ) : undefined
          }
          onRangeSelect={(newStart, newEnd) => {
            onChangeStartDate(newStart);
            if (!showUntilPicker) {
              onChangeEndDate?.(newEnd || newStart);
              return;
            }
            if (newEnd) {
              onChangeUntil?.('DATE');
              onChangeEndDate?.(newEnd);
            } else {
              onChangeUntil?.('ONGOING');
              onChangeEndDate?.('');
            }
          }}
        />
        {validationErrors.startDate && (
          <p className="text-[11px] font-medium theme-danger mt-1">{validationErrors.startDate}</p>
        )}
      </div>

      {/* 2. All Day Toggle Row */}
      {showAllDayToggle && (
        <div className="flex items-center justify-between px-4 py-3 rounded-2xl border-0 theme-bg-surface shadow-xs">
          <span className="text-xs font-bold theme-text-primary">{t('allDay', 'All day')}</span>
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(isFullDay)}
            onClick={() => onChangeIsFullDay && onChangeIsFullDay(!isFullDay)}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center px-0.5 cursor-pointer rounded-full border-0 transition-colors duration-200 ease-in-out focus:outline-none ${
              isFullDay ? 'theme-bg-accent' : 'bg-black/15 dark:bg-white/15'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                isFullDay ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      )}

      {/* 3. Time Pickers (Visible when NOT All Day) */}
      {showTimePickers && !isFullDay && (
        <div className="animate-fade-in">
          {singleTimeMode ? (
            <div className="grid grid-cols-1">
              <InlineTimePicker
                label={timeLabel || t('dueTime', 'Due Time')}
                value={startTime}
                placeholder={timePickerLabels.placeholder}
                hourLabel={timePickerLabels.hourLabel}
                minuteLabel={timePickerLabels.minuteLabel}
                amLabel={timePickerLabels.amLabel}
                pmLabel={timePickerLabels.pmLabel}
                onChange={(val) => onChangeStartTime && onChangeStartTime(val)}
              />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              <InlineTimePicker
                label={t('fromTime', 'From')}
                value={startTime || '09:00'}
                placeholder={timePickerLabels.placeholder}
                hourLabel={timePickerLabels.hourLabel}
                minuteLabel={timePickerLabels.minuteLabel}
                amLabel={timePickerLabels.amLabel}
                pmLabel={timePickerLabels.pmLabel}
                onChange={(val) => onChangeStartTime && onChangeStartTime(val)}
              />
              <InlineTimePicker
                label={t('toTime', 'To')}
                value={endTime || '17:00'}
                placeholder={timePickerLabels.placeholder}
                hourLabel={timePickerLabels.hourLabel}
                minuteLabel={timePickerLabels.minuteLabel}
                amLabel={timePickerLabels.amLabel}
                pmLabel={timePickerLabels.pmLabel}
                onChange={(val) => onChangeEndTime && onChangeEndTime(val)}
              />
            </div>
          )}
        </div>
      )}

      {/* 4. Repeats / Recurrence Toggle & Options */}
      {showRecurrence && (
        <div className="space-y-3.5">
          {!repeats ? (
            <div className="flex items-center justify-between px-4 py-3 rounded-2xl border-0 theme-bg-surface shadow-xs">
              <span className="text-xs font-bold theme-text-primary">{t('repeats', 'Repeats')}</span>
              <button
                type="button"
                role="switch"
                aria-checked={false}
                onClick={() => onChangeRepeats && onChangeRepeats(true)}
                className="relative inline-flex h-6 w-11 shrink-0 items-center px-0.5 cursor-pointer rounded-full border-0 transition-colors duration-200 ease-in-out focus:outline-none bg-black/15 dark:bg-white/15"
              >
                <span className="pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out translate-x-0" />
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 @[480px]:gap-3 items-end animate-fade-in">
              {/* Repeats Toggle paired on 1 line with Repeat dropdown */}
              <div className="min-w-0 flex flex-col justify-end">
                <label className="block text-xs font-bold uppercase tracking-wider theme-text-secondary mb-2 truncate">
                  {t('repeats', 'Repeats')}
                </label>
                <div className="h-[46px] min-h-[46px] flex items-center justify-between px-3 sm:px-3.5 py-2.5 rounded-2xl border-0 theme-bg-surface shadow-xs">
                  <span className="text-xs font-semibold theme-text-primary select-none truncate">
                    {t('yes', 'Yes')}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={true}
                    onClick={() => onChangeRepeats && onChangeRepeats(false)}
                    className="relative inline-flex h-6 w-11 shrink-0 items-center px-0.5 cursor-pointer rounded-full border-0 transition-colors duration-200 ease-in-out focus:outline-none theme-bg-accent"
                  >
                    <span className="pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out translate-x-5 rtl:-translate-x-5" />
                  </button>
                </div>
              </div>

              {/* Repeat Frequency */}
              <div className="min-w-0">
                <CustomSelect
                  label={t('repeatFrequency', 'Repeat')}
                  value={frequency}
                  onChange={(val) => onChangeFrequency && onChangeFrequency(String(val))}
                  options={frequencyOptions}
                  placeholder={t('selectHowOften', 'Select How Often')}
                />
              </div>
            </div>
          )}

          {/* Days of Week Selection: visible ONLY for Weekly or Biweekly recurrence */}
          {repeats && (!frequency || frequency === 'WEEKLY' || frequency === 'BIWEEKLY') && (
            <div className="pt-0.5 animate-fade-in">
              <label className="block text-xs font-bold uppercase tracking-wider theme-text-secondary mb-2">
                {t('recurrenceDays', 'Days')}
              </label>
              <div className="grid grid-cols-7 gap-1.5">
                {weekdayInitials.map((item) => {
                  const isSelected = repeatDays.includes(item.day);
                  return (
                    <button
                      key={item.day}
                      type="button"
                      onClick={() => toggleRepeatDay(item.day)}
                      className={`h-9 rounded-2xl text-xs font-bold flex items-center justify-center transition cursor-pointer select-none border-0 ring-0 ${
                        isSelected
                          ? 'theme-bg-accent theme-accent-text shadow-xs'
                          : 'theme-bg-surface theme-text-secondary hover:theme-bg-elevated/40 hover:theme-text-primary shadow-xs'
                      }`}
                      title={item.name}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </DrawerSection>
  );
}

export default CalendarDateTimeSection;
