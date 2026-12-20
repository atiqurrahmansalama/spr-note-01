import React, { useState, useEffect, useMemo, useCallback } from 'react';
import CustomSelect from '../ui/CustomSelect';
import { CalendarIcon } from '../ui/Icons';
import { useTenant } from '../../context/TenantContext';
import { academicYearsStore, getAcademicYearStatus } from '../../stores/academic/academicYearStore';
import type { AcademicYear } from '../../stores/academic/types';

export interface AcademicYearOption {
  value: string;
  label: string;
  description?: string;
  startDate?: string;
  endDate?: string;
  status: 'ACTIVE' | 'UPCOMING' | 'COMPLETED';
  raw: AcademicYear;
}

export interface AcademicYearSelectProps {
  value?: string;
  onChange?: (value: string, selectedOption?: AcademicYearOption | null) => void;
  label?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  searchable?: boolean;
  size?: 'sm' | 'md' | 'lg';
  compactMode?: boolean;
  error?: string | null;
  icon?: React.ComponentType<{ className?: string }>;
  className?: string;
}

/**
 * Reusable Academic Year Selector Component
 * Loads tenant-scoped Academic Years from `academicYearsStore` with live sync.
 */
export default function AcademicYearSelect({
  value = '',
  onChange,
  label = 'Academic Year',
  placeholder = 'Select Academic Year...',
  required = false,
  disabled = false,
  searchable = false,
  size = 'md',
  compactMode = false,
  error = null,
  icon = CalendarIcon,
  className = '',
}: AcademicYearSelectProps): React.JSX.Element {
  const { activeTenantId } = useTenant() as any;
  const [years, setYears] = useState<AcademicYear[]>([]);

  const loadYears = useCallback(() => {
    try {
      const list = academicYearsStore.getAcademicYears(activeTenantId);
      setYears(Array.isArray(list) ? list : []);
    } catch {
      setYears([]);
    }
  }, [activeTenantId]);

  useEffect(() => {
    loadYears();
    window.addEventListener('spr_academic_years_updated', loadYears);
    window.addEventListener('spr_tenant_changed', loadYears);
    window.addEventListener('storage', loadYears);
    return () => {
      window.removeEventListener('spr_academic_years_updated', loadYears);
      window.removeEventListener('spr_tenant_changed', loadYears);
      window.removeEventListener('storage', loadYears);
    };
  }, [loadYears]);

  const options = useMemo<AcademicYearOption[]>(() => {
    return (years || [])
      .slice()
      .sort((a, b) => String(b.startDate || '').localeCompare(String(a.startDate || '')))
      .map((y) => {
        const status = getAcademicYearStatus(y.startDate, y.endDate);
        return {
          value: String(y.id),
          label: y.name,
          description: y.startDate && y.endDate ? `${y.startDate} – ${y.endDate}` : undefined,
          startDate: y.startDate,
          endDate: y.endDate,
          status,
          raw: y,
        };
      });
  }, [years]);

  const handleChange = (selectedVal: string | string[]) => {
    if (!onChange) return;
    const valStr = Array.isArray(selectedVal) ? selectedVal[0] || '' : String(selectedVal || '');
    const selectedObj = options.find((opt) => opt.value === valStr) || null;
    onChange(valStr, selectedObj);
  };

  return (
    <CustomSelect
      label={label}
      placeholder={placeholder}
      options={options}
      value={value}
      onChange={handleChange}
      required={required}
      disabled={disabled || options.length === 0}
      searchable={searchable}
      size={size}
      compactMode={compactMode}
      error={error}
      icon={icon}
      className={className}
    />
  );
}
