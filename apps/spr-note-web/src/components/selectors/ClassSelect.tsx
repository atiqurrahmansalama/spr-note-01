import React, { useState, useEffect, useMemo } from 'react';
import CustomSelect from '../ui/CustomSelect';
import { ClassIcon } from '../ui/Icons';
import { fetchWithAuth } from '../../utils/authService';
import { useTenant } from '../../context/TenantContext';
import { admissionSettingsStore } from '../../utils/localStore';

export interface ClassItem {
  id: string | number;
  name: string;
  code?: string;
  department?: any;
  department_id?: string | number;
  departmentId?: string | number;
  department_details?: any;
  [key: string]: any;
}

export interface ClassSelectProps {
  value?: string | string[] | number;
  onChange: (value: any, selectedObj?: any) => void;
  classes?: ClassItem[];
  departmentId?: string | string[] | number | null;
  multiple?: boolean;
  label?: string;
  placeholder?: string;
  allowAll?: boolean;
  allLabel?: string;
  allValue?: string;
  autoSelectFirst?: boolean;
  admissionFilter?: boolean;
  branchId?: string | number | null;
  allowedClassIds?: Array<string | number> | null;
  required?: boolean;
  disabled?: boolean;
  searchable?: boolean;
  showBadge?: boolean;
  size?: 'sm' | 'md' | 'lg';
  compactMode?: boolean;
  error?: string;
  icon?: React.ComponentType<{ className?: string }>;
  onClassesLoaded?: (classes: ClassItem[]) => void;
  [key: string]: any;
}

/**
 * Enterprise Reusable Class Selector Component
 * 
 * Automatically loads classes if not supplied via props.
 * Supports tenant isolation, admission filters, branch binding, search,
 * and seamless design token synchronization.
 */
export default function ClassSelect({
  value,
  onChange,
  classes: propClasses,
  departmentId = null,
  multiple = false,
  label = 'Class',
  placeholder = 'Select Class...',
  allowAll = true,
  allLabel = 'All Classes',
  allValue = 'ALL',
  autoSelectFirst = false,
  admissionFilter = false,
  branchId = null,
  allowedClassIds = null,
  required = false,
  disabled = false,
  searchable = false,
  showBadge = false,
  size = 'md',
  compactMode = false,
  error,
  icon = ClassIcon,
  onClassesLoaded,
  ...rest
}: ClassSelectProps) {
  const tenantContext = useTenant ? useTenant() : null;
  const activeTenantId = tenantContext?.activeTenantId || 'default';

  const [internalClasses, setInternalClasses] = useState<ClassItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [admissionSettingsVersion, setAdmissionSettingsVersion] = useState(0);

  // Listen to admission settings updates
  useEffect(() => {
    const handleUpdate = () => {
      setAdmissionSettingsVersion((v) => v + 1);
    };
    window.addEventListener('spr_admission_settings_updated', handleUpdate);
    return () => {
      window.removeEventListener('spr_admission_settings_updated', handleUpdate);
    };
  }, []);

  // Fetch classes if propClasses is not supplied
  useEffect(() => {
    if (propClasses && Array.isArray(propClasses)) {
      setInternalClasses(propClasses);
      setLoading(false);
      return;
    }

    let isMounted = true;
    const loadClasses = async () => {
      setLoading(true);
      try {
        const res = await fetchWithAuth('/api/v1/classes/?page_size=500&all=true');
        if (res.ok && isMounted) {
          const data = await res.json();
          const list = Array.isArray(data) ? data : data.results || [];
          setInternalClasses(list);
          if (onClassesLoaded) {
            onClassesLoaded(list);
          }
        }
      } catch (err) {
        console.warn('ClassSelect: Failed to load classes:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadClasses();
    return () => {
      isMounted = false;
    };
  }, [propClasses, activeTenantId, onClassesLoaded]);

  const rawClasses = propClasses && Array.isArray(propClasses) ? propClasses : internalClasses;

  // Filter classes according to department, admission rules if admissionFilter is true or allowedClassIds provided
  const activeClasses = useMemo(() => {
    let list = rawClasses;
    const deptIdsRaw = Array.isArray(departmentId)
      ? departmentId.map(String)
      : departmentId
      ? String(departmentId).split(',').map((s) => s.trim())
      : [];
    const targetDeptIds = deptIdsRaw.filter((d) => d && d !== 'ALL');
    if (targetDeptIds.length > 0) {
      const targetSet = new Set(targetDeptIds);
      const cleanSet = new Set(targetDeptIds.map((d) => d.replace(/^dept_/, '').trim().toLowerCase()));
      const deptFiltered = list.filter((c) => {
        const dId = c.department !== undefined && c.department !== null
          ? (typeof c.department === 'object' ? c.department.id : c.department)
          : (c.department_id || c.departmentId || c.dept_id || (c.department_details?.id ?? null));
        const cleanDId = String(dId || '').replace(/^dept_/, '').trim().toLowerCase();
        return (
          (dId !== null && dId !== undefined && targetSet.has(String(dId))) ||
          (cleanDId && cleanSet.has(cleanDId))
        );
      });
      if (deptFiltered.length > 0) {
        list = deptFiltered;
      }
    }
    if (Array.isArray(allowedClassIds) && allowedClassIds.length > 0) {
      list = list.filter((c) => {
        const cId = String(c.id !== undefined && c.id !== null ? c.id : c.value ?? '');
        return allowedClassIds.map(String).includes(cId);
      });
    }
    if (admissionFilter) {
      return admissionSettingsStore.getAllowedAdmissionClasses(activeTenantId, branchId, list);
    }
    return list;
  }, [rawClasses, departmentId, allowedClassIds, admissionFilter, activeTenantId, branchId, admissionSettingsVersion]);

  // Auto-select first class if requested
  useEffect(() => {
    if (!multiple && autoSelectFirst && !allowAll && !value && activeClasses.length > 0) {
      const firstClass = activeClasses[0];
      const firstId = firstClass.id !== undefined && firstClass.id !== null ? firstClass.id : firstClass.value;
      onChange(String(firstId), firstClass);
    }
  }, [multiple, autoSelectFirst, allowAll, value, activeClasses, onChange]);

  // Format options for CustomSelect
  const options = useMemo(() => {
    const list: Array<{ value: string; label: string; typeLabel?: string; badge?: string; raw?: ClassItem | null }> = [];
    if (allowAll) {
      list.push({
        value: allValue !== undefined ? allValue : 'ALL',
        label: allLabel,
        raw: null,
      });
    }

    activeClasses.forEach((c) => {
      const classId = String(c.id !== undefined && c.id !== null ? c.id : c.value ?? '');
      // Prevent duplicate 'All Classes' option if already present in passed array
      if (allowAll && (classId === '' || classId === 'ALL' || classId === allValue)) {
        return;
      }

      const className = c.name || c.class_name || c.className || c.label || 'Class';
      const classCode = c.code || c.class_code || c.classCode || '';

      const formattedLabel = classCode && !className.includes(classCode) ? `${className} (${classCode})` : className;

      list.push({
        value: classId,
        label: formattedLabel,
        typeLabel: showBadge ? (classCode || 'Class') : undefined,
        badge: showBadge ? (classCode || 'Class') : undefined,
        raw: c,
      });
    });

    return list;
  }, [activeClasses, allowAll, allLabel, allValue, showBadge]);

  const handleChange = (selectedVal: any) => {
    if (multiple) {
      const vals = Array.isArray(selectedVal) ? selectedVal.map(String) : [];
      const foundObjs = activeClasses.filter((c) => {
        const classId = String(c.id !== undefined && c.id !== null ? c.id : c.value ?? '');
        return vals.includes(classId);
      });
      onChange(vals, foundObjs);
      return;
    }
    const foundObj = activeClasses.find((c) => {
      const classId = String(c.id !== undefined && c.id !== null ? c.id : c.value ?? '');
      return classId === String(selectedVal);
    }) || null;
    onChange(selectedVal, foundObj);
  };

  const normalizedValue = useMemo(() => {
    const resolvedAll = allValue !== undefined ? allValue : 'ALL';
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
      placeholder={loading && options.length === 0 ? 'Loading classes...' : placeholder}
      required={required}
      disabled={disabled}
      searchable={searchable}
      showBadge={showBadge}
      size={size}
      compactMode={compactMode}
      error={error}
      icon={icon}
      {...rest}
    />
  );
}
