import React, { useState, useEffect } from 'react';
import CustomSelect from '../ui/CustomSelect';
import { BuildingOfficeIcon } from '../ui/Icons';
import { getResidentialBuildings } from '@/api/residential';
import type { ResidentialBuilding } from '@/types/residential';

export interface ResidentialBuildingSelectProps {
  value?: string;
  onChange?: (value: string, selectedObj: any) => void;
  buildings?: ResidentialBuilding[];
  branchId?: string;
  label?: string;
  placeholder?: string;
  allowAll?: boolean;
  allLabel?: string;
  required?: boolean;
  disabled?: boolean;
  searchable?: boolean;
  size?: 'sm' | 'md' | 'lg';
  icon?: any;
  [key: string]: any;
}

/**
 * Universal Enterprise Residential Building Selector
 * Hydrates directly from the Django REST API when `buildings` prop is not passed.
 */
export default function ResidentialBuildingSelect({
  value,
  onChange,
  buildings: propBuildings,
  branchId,
  label = 'Residential Building',
  placeholder = 'Select Building / Block...',
  allowAll = false,
  allLabel = 'All Buildings',
  required = false,
  disabled = false,
  searchable = false,
  size = 'md',
  icon = BuildingOfficeIcon,
  ...rest
}: ResidentialBuildingSelectProps) {
  const [internalBuildings, setInternalBuildings] = useState<ResidentialBuilding[]>([]);

  useEffect(() => {
    if (propBuildings && Array.isArray(propBuildings)) {
      setInternalBuildings(propBuildings);
      return;
    }

    let active = true;
    const loadBuildings = async () => {
      try {
        const res = await getResidentialBuildings();
        const list = Array.isArray(res) ? res : Array.isArray(res?.results) ? res.results : [];
        if (active) setInternalBuildings(list);
      } catch {
        if (active) setInternalBuildings([]);
      }
    };

    void loadBuildings();
    const onUpdated = () => void loadBuildings();
    window.addEventListener('spr_residential_updated', onUpdated);
    return () => {
      active = false;
      window.removeEventListener('spr_residential_updated', onUpdated);
    };
  }, [propBuildings]);

  let buildingList = propBuildings && Array.isArray(propBuildings) ? propBuildings : internalBuildings;
  if (branchId && branchId !== 'ALL') {
    buildingList = buildingList.filter(
      (b) => String(b.branch || '') === String(branchId) || String((b as any).branch_id || '') === String(branchId)
    );
  }

  const options: Array<{ value: string; label: string; raw?: ResidentialBuilding }> = [];
  if (allowAll) {
    options.push({ value: 'ALL', label: allLabel });
  }

  buildingList.forEach((b) => {
    const bId = b.id || b.code;
    const codeStr = b.code ? ` (${b.code})` : '';
    options.push({
      value: String(bId),
      label: `${b.name}${codeStr}`,
      raw: b,
    });
  });

  const handleChange = (selectedVal: string) => {
    const selectedObj = buildingList.find((b) => String(b.id || b.code) === String(selectedVal)) || null;
    if (onChange) {
      onChange(selectedVal, selectedObj);
    }
  };

  return (
    <CustomSelect
      value={value}
      onChange={handleChange}
      options={options}
      label={label}
      placeholder={placeholder}
      required={required}
      disabled={disabled}
      searchable={searchable}
      size={size}
      icon={icon}
      {...rest}
    />
  );
}
