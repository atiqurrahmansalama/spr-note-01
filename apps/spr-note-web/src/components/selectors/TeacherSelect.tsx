import React, { useState, useEffect, useMemo } from 'react';
import CustomSelect from '../ui/CustomSelect';
import { TeacherIcon } from '../ui/Icons';
import { fetchWithAuth } from '../../utils/authService';
import { useTenant } from '../../context/TenantContext';

export interface TeacherItem {
  id: string | number;
  user?: string | number;
  user_name?: string;
  name?: string;
  name_en?: string;
  full_name?: string;
  bangla_name?: string;
  user_phone?: string;
  user_email?: string;
  user_type?: string;
  staff_type?: string;
  type?: string;
  designation?: string;
  employee_id?: string;
  is_active?: boolean;
  is_deleted?: boolean;
  [key: string]: any;
}

export interface TeacherSelectProps {
  value?: string | string[] | number | null;
  onChange: (value: any, item?: any) => void;
  teachers?: TeacherItem[];
  multiple?: boolean;
  onlyTeachers?: boolean;
  valueKey?: 'user' | 'id';
  label?: string;
  placeholder?: string;
  allowAll?: boolean;
  allLabel?: string;
  allValue?: string | number;
  required?: boolean;
  disabled?: boolean;
  searchable?: boolean;
  showBadge?: boolean;
  hideDesignation?: boolean;
  size?: 'sm' | 'md' | 'lg';
  compactMode?: boolean;
  error?: string;
  icon?: React.ComponentType<{ className?: string }>;
  onTeachersLoaded?: (teachers: TeacherItem[]) => void;
  [key: string]: any;
}

/**
 * Enterprise Reusable Teacher / Staff Selector Component
 * 
 * Automatically loads teachers/staff from `/api/v1/staff/` if not provided via props,
 * supports tenant isolation, filters by teaching staff, provides "All Teachers" mode,
 * search, and design token integration.
 */
export default function TeacherSelect({
  value,
  onChange,
  teachers: propTeachers,
  multiple = false,
  onlyTeachers = false,
  valueKey = 'user',
  label = 'Select Teacher',
  placeholder = 'Select Teacher...',
  allowAll = true,
  allLabel = 'All Teachers',
  allValue = 'ALL',
  required = false,
  disabled = false,
  searchable = false,
  showBadge = false,
  hideDesignation = false,
  size = 'md',
  compactMode = false,
  error,
  icon = TeacherIcon,
  onTeachersLoaded,
  ...rest
}: TeacherSelectProps) {
  const { activeTenantId } = useTenant();
  const [internalTeachers, setInternalTeachers] = useState<TeacherItem[]>([]);
  const [loading, setLoading] = useState(false);

  // Fetch staff/teachers if propTeachers is not supplied
  useEffect(() => {
    if (propTeachers && Array.isArray(propTeachers)) {
      setInternalTeachers(propTeachers);
      setLoading(false);
      return;
    }

    let isMounted = true;
    const loadTeachers = async () => {
      setLoading(true);
      try {
        const tenantQuery = activeTenantId && activeTenantId !== 'ALL' ? `&institution=${activeTenantId}` : '';
        const typeQuery = onlyTeachers ? '&staff_type=TEACHING' : '';
        const res = await fetchWithAuth(`/api/v1/staff/?page_size=500${tenantQuery}${typeQuery}`);
        if (res.ok && isMounted) {
          const data = await res.json();
          const list = Array.isArray(data) ? data : data.results || [];
          const activeList = list.filter((s: TeacherItem) => !s.is_deleted && s.is_active);
          setInternalTeachers(activeList);
          if (onTeachersLoaded) {
            onTeachersLoaded(activeList);
          }
        }
      } catch (err) {
        console.warn('TeacherSelect: Failed to load teachers:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadTeachers();
    return () => {
      isMounted = false;
    };
  }, [propTeachers, activeTenantId, onlyTeachers, onTeachersLoaded]);

  const rawTeachers = propTeachers && Array.isArray(propTeachers) ? propTeachers : internalTeachers;

  // Filter only teaching staff if requested
  const filteredTeachers = useMemo(() => {
    if (!onlyTeachers) return rawTeachers;
    return rawTeachers.filter((t) => {
      const type = (t.staff_type || t.type || t.user_type || '').toUpperCase();
      return !type || type === 'TEACHING' || type === 'TEACHER' || type === 'ADMIN' || type === 'SUPER_ADMIN';
    });
  }, [rawTeachers, onlyTeachers]);

  // Format options for CustomSelect
  const options = useMemo(() => {
    const list: Array<{ value: string; label: string; typeLabel?: string; badge?: string; raw: TeacherItem | null }> = [];
    if (allowAll) {
      list.push({
        value: allValue !== undefined ? String(allValue) : 'ALL',
        label: allLabel,
        raw: null,
      });
    }

    filteredTeachers.forEach((t) => {
      const rawBaseName =
        t.name_en ||
        t.user_name ||
        t.name ||
        t.full_name ||
        t.employee_id ||
        t.user_phone ||
        `Teacher #${t.id}`;
      const nameStr = String(rawBaseName).replace(/\(.*?\)/g, "").trim();
      const designationStr = t.designation || (t.staff_type === 'TEACHING' ? 'Teacher' : '');
      const itemValue = valueKey === 'user' ? String(t.user || t.id) : String(t.id || t.user);

      list.push({
        value: itemValue,
        label: hideDesignation ? nameStr : designationStr ? `${nameStr} (${designationStr})` : nameStr,
        typeLabel: (!hideDesignation && showBadge) ? (designationStr || 'Staff') : undefined,
        badge: (!hideDesignation && showBadge) ? (designationStr || 'Staff') : undefined,
        raw: t,
      });
    });

    return list;
  }, [filteredTeachers, allowAll, allLabel, allValue, showBadge, hideDesignation, valueKey]);

  const handleChange = (selectedVal: any) => {
    if (multiple) {
      const vals = Array.isArray(selectedVal) ? selectedVal.map(String) : [];
      const foundObjs = filteredTeachers.filter((t) => {
        const itemVal = valueKey === 'user' ? String(t.user || t.id) : String(t.id || t.user);
        return vals.includes(itemVal) || vals.includes(String(t.id)) || vals.includes(String(t.user));
      });
      onChange(vals, foundObjs);
      return;
    }
    const foundObj = filteredTeachers.find((t) => {
      const itemVal = valueKey === 'user' ? String(t.user || t.id) : String(t.id || t.user);
      return itemVal === String(selectedVal) || String(t.id) === String(selectedVal) || String(t.user) === String(selectedVal);
    }) || null;
    onChange(selectedVal, foundObj);
  };

  const normalizedValue = useMemo(() => {
    const resolvedAll = allValue !== undefined ? String(allValue) : 'ALL';
    if (multiple) {
      if (Array.isArray(value)) {
        const clean = value.map(String).filter(Boolean);
        return clean.length > 0 ? clean : allowAll ? [resolvedAll] : [];
      }
      if (typeof value === 'string' && value.trim()) {
        const parts = value.split(',').map((s) => s.trim()).filter(Boolean);
        return parts.length > 0 ? parts : allowAll ? [resolvedAll] : [];
      }
      return allowAll ? [resolvedAll] : [];
    }
    if (value === undefined || value === null) return allowAll ? resolvedAll : '';
    const strVal = String(value);
    if (strVal === '' || strVal === 'ALL') {
      return allowAll ? resolvedAll : '';
    }
    return strVal;
  }, [value, multiple, allowAll, allValue]);

  return (
    <CustomSelect
      value={normalizedValue}
      onChange={handleChange}
      multiple={multiple}
      options={options}
      label={label}
      placeholder={loading && options.length === 0 ? 'Loading teachers...' : placeholder}
      required={required}
      disabled={disabled}
      searchable={searchable && options.length > 5}
      showBadge={showBadge}
      size={size}
      compactMode={compactMode}
      error={error}
      icon={icon}
      {...rest}
    />
  );
}
