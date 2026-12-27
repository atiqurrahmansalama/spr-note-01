import React, { useMemo } from 'react';
import CustomSelect from '../ui/CustomSelect';
import { CheckCircleIcon } from '../ui/Icons';
import { useTranslation } from '../../i18n';
import '../../modules/attendance/components/locales';

export type AttendanceScopeKey =
  | 'class_attendance'
  | 'residential_attendance'
  | 'staff_attendance';

export const ATTENDANCE_SCOPE_OPTIONS_DEF: Array<{
  value: AttendanceScopeKey;
  labelKey: string;
  fallbackLabel: string;
}> = [
  { value: 'class_attendance', labelKey: 'scopeClass', fallbackLabel: 'Class' },
  { value: 'residential_attendance', labelKey: 'scopeResidential', fallbackLabel: 'Residential' },
  { value: 'staff_attendance', labelKey: 'scopeStaff', fallbackLabel: 'Staff' },
];

export const ALL_ATTENDANCE_SCOPES: AttendanceScopeKey[] = [
  'class_attendance',
  'residential_attendance',
  'staff_attendance',
];

export interface AttendanceScopeSelectProps {
  value: AttendanceScopeKey[];
  onChange: (next: AttendanceScopeKey[]) => void;
  label?: string;
  placeholder?: string;
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  minSelected?: number;
  className?: string;
}

/**
 * Reusable 3-scope multi-select Attendance Dropdown.
 * "Class" intentionally covers both Student Class and Teacher Class attendance
 * because teacher class conduction is automatically recorded from student class roll calls.
 */
export default function AttendanceScopeSelect({
  value,
  onChange,
  label,
  placeholder,
  size = 'md',
  disabled = false,
  minSelected = 1,
  className = '',
}: AttendanceScopeSelectProps): React.JSX.Element {
  const { t } = useTranslation('classAttendanceOffEvents');

  const options = useMemo(
    () =>
      ATTENDANCE_SCOPE_OPTIONS_DEF.map((item) => ({
        value: item.value,
        label: t(item.labelKey, item.fallbackLabel),
      })),
    [t]
  );

  const handleChange = (rawVal: string | string[]) => {
    const arr = (Array.isArray(rawVal) ? rawVal : rawVal ? [rawVal] : [])
      .map((v) => String(v) as AttendanceScopeKey)
      .filter((v) => ALL_ATTENDANCE_SCOPES.includes(v));
    if (arr.length < minSelected) {
      return;
    }
    onChange(Array.from(new Set(arr)));
  };

  return (
    <div className={`min-w-0 ${className}`}>
      <CustomSelect
        label={label !== undefined ? label : t('scopeFilterLabel', 'Attendance')}
        value={value}
        onChange={handleChange}
        options={options}
        multiple={true}
        searchable={false}
        showBadge={false}
        showDescription={false}
        placeholder={placeholder || t('scopePlaceholder', 'Select Attendance...')}
        icon={CheckCircleIcon}
        size={size}
        disabled={disabled}
      />
    </div>
  );
}
