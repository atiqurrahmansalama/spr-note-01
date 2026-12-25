import React from 'react';
import ReusableCalendar from './ReusableCalendar';
import { CustomTimePicker } from '@repo/ui';
import { CalendarIcon } from '../ui/Icons';
import { useTranslation } from '../../i18n';

export interface ReusableDateTimePickerProps {
  /** Local ISO datetime string formatted as "YYYY-MM-DDTHH:mm" (or empty string) */
  value?: string;
  onChange: (val: string) => void;
  label?: string;
  helperText?: string;
  size?: 'sm' | 'md' | 'lg';
  minDate?: string;
  maxDate?: string;
  disabled?: boolean;
  required?: boolean;
  clearable?: boolean;
  className?: string;
}

/**
 * Splits a local ISO datetime string ("YYYY-MM-DDTHH:mm" or ISO string)
 * into clean date ("YYYY-MM-DD") and time ("HH:mm") parts.
 */
function splitDateTimeParts(raw?: string): { datePart: string; timePart: string } {
  const clean = String(raw || '').trim();
  if (!clean) return { datePart: '', timePart: '' };
  const [dPart = '', tRaw = ''] = clean.split(/[T ]/);
  const timeMatch = tRaw.match(/^(\d{2}:\d{2})/);
  return {
    datePart: /^\d{4}-\d{2}-\d{2}$/.test(dPart) ? dPart : '',
    timePart: timeMatch ? timeMatch[1] : '',
  };
}

/**
 * Enterprise Reusable Date & Time Picker.
 * Composes the canonical app ReusableCalendar + CustomTimePicker (@repo/ui)
 * so no native HTML datetime-local inputs are ever needed.
 */
export default function ReusableDateTimePicker({
  value = '',
  onChange,
  label,
  helperText,
  size = 'sm',
  minDate = '',
  maxDate = '',
  disabled = false,
  required = false,
  clearable = true,
  className = '',
}: ReusableDateTimePickerProps) {
  const { t } = useTranslation('calendarEvents');
  const { datePart, timePart } = splitDateTimeParts(value);

  const handleDateChange = (nextDate: string) => {
    if (!nextDate) {
      onChange('');
      return;
    }
    const resolvedTime = timePart || '09:00';
    onChange(`${nextDate}T${resolvedTime}`);
  };

  const handleTimeChange = (nextTime: string) => {
    if (!nextTime) {
      if (datePart) {
        onChange(`${datePart}T09:00`);
      } else {
        onChange('');
      }
      return;
    }
    if (datePart) {
      onChange(`${datePart}T${nextTime}`);
    } else {
      const now = new Date();
      const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      onChange(`${todayIso}T${nextTime}`);
    }
  };

  return (
    <div className={`@container w-full space-y-1.5 ${className}`}>
      {label && (
        <label className="block text-xs font-bold theme-text-secondary uppercase tracking-wider">
          {label}
          {required && <span className="text-[var(--danger-text)] ml-1">*</span>}
        </label>
      )}
      <div className="grid grid-cols-1 @[340px]:grid-cols-2 gap-2.5 items-center">
        <ReusableCalendar
          selectedDate={datePart}
          onSelectDate={handleDateChange}
          minDate={minDate}
          maxDate={maxDate}
          size={size}
          clearable={clearable}
          disabled={disabled}
          icon={CalendarIcon}
          placeholder={t('selectDate', 'Select Date')}
        />
        <CustomTimePicker
          value={timePart}
          onChange={handleTimeChange}
          size={size}
          disabled={disabled}
          placeholder={t('chooseTime', 'Choose Time')}
          hourLabel={t('timeHour', 'Hour')}
          minuteLabel={t('timeMin', 'Min')}
          amLabel={t('timeAm', 'AM')}
          pmLabel={t('timePm', 'PM')}
        />
      </div>
      {helperText && (
        <p className="text-[10px] theme-text-secondary leading-relaxed">{helperText}</p>
      )}
    </div>
  );
}
