import React from 'react';
import {
  AcademicCapIcon,
  BuildingOfficeIcon,
  DepartmentIcon,
  MinusIcon,
  PlusIcon,
} from '@/components/ui/Icons';
import CustomInput from '@/components/ui/custom-input';
import type {
  CampusQuotaFieldDef,
  CampusQuotaKey,
  CampusStructureQuotaGroupProps,
} from '../types';

export const CAMPUS_STRUCTURE_QUOTA_FIELDS: CampusQuotaFieldDef[] = [
  {
    key: 'max_institutions',
    icon: AcademicCapIcon,
    label: 'Academy Structure',
    singularName: 'Academy',
    inputLabel: 'Total Allowed Academies',
    inputPlaceholder: 'e.g. 5',
    singleDescription: 'Single academy mode',
    multiDescription: (count: number) => `Total ${count} campuses permitted`,
  },
  {
    key: 'max_branches',
    icon: BuildingOfficeIcon,
    label: 'Branch Structure',
    singularName: 'Branch',
    inputLabel: 'Total Allowed Branches',
    inputPlaceholder: 'e.g. 3',
    singleDescription: 'Single branch mode',
    multiDescription: (count: number) => `Total ${count} branches permitted`,
  },
  {
    key: 'max_departments',
    icon: DepartmentIcon,
    label: 'Department Structure',
    singularName: 'Department',
    inputLabel: 'Total Allowed Departments',
    inputPlaceholder: 'e.g. 4',
    singleDescription: 'Single department mode',
    multiDescription: (count: number) => `Total ${count} departments permitted`,
  },
];

/**
 * CampusStructureQuotaGroup
 * Enterprise responsive module component for configuring single vs. multi-capacity limits
 * for Academies, Branches, and Departments in Onboarding and Institution Edit drawers.
 */
export function CampusStructureQuotaGroup({
  values = {},
  onChange,
  title = 'Campus Structure & Quota Capacity',
  subtitle = 'Configure single vs. multi-capacity limits for academies, branches, and departments',
}: CampusStructureQuotaGroupProps) {
  const handleSingleSelect = (key: CampusQuotaKey) => {
    onChange?.(key, 1);
  };

  const handleMultiSelect = (key: CampusQuotaKey) => {
    const currentVal = Number(values[key]) || 1;
    const nextVal = currentVal > 1 ? currentVal : 2;
    onChange?.(key, nextVal);
  };

  const handleNumberChange = (key: CampusQuotaKey, rawVal: string | number) => {
    const parsed = parseInt(String(rawVal), 10);
    const validVal = isNaN(parsed) ? 2 : Math.max(2, Math.min(99, parsed));
    onChange?.(key, validVal);
  };

  return (
    <div className="space-y-3 pt-1 w-full @container">
      <div className="flex items-center gap-2.5 pb-1">
        <div className="w-8 h-8 rounded-xl bg-[var(--accent-main)]/15 theme-accent flex items-center justify-center shrink-0 border-0">
          <BuildingOfficeIcon className="w-4 h-4" />
        </div>
        <div className="min-w-0 flex-1">
          <h4 className="text-xs @[480px]:text-sm font-bold theme-text-primary truncate">
            {title}
          </h4>
          {subtitle && (
            <p className="text-[11px] theme-text-secondary line-clamp-1">{subtitle}</p>
          )}
        </div>
      </div>

      <div className="space-y-2.5 w-full">
        {CAMPUS_STRUCTURE_QUOTA_FIELDS.map((field) => {
          const val = Number(values[field.key]) || 1;
          const isSingle = val <= 1;
          const Icon = field.icon;

          return (
            <div
              key={field.key}
              className={`p-3.5 rounded-2xl transition-all duration-200 border-0 ring-0 ${
                !isSingle
                  ? 'bg-[var(--accent-main)]/10 dark:bg-[var(--accent-main)]/15'
                  : 'theme-bg-app hover:theme-bg-elevated/40'
              }`}
            >
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="w-7 h-7 rounded-lg bg-[var(--accent-main)]/15 theme-accent flex items-center justify-center shrink-0 border-0">
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h5
                      className="text-xs @[480px]:text-sm font-bold theme-text-primary truncate"
                      title={field.label}
                    >
                      {field.label}
                    </h5>
                    <p className="text-[11px] theme-text-secondary truncate">
                      {isSingle ? field.singleDescription : field.multiDescription(val)}
                    </p>
                  </div>
                </div>

                {/* Single vs Multi Toggle */}
                <div className="flex items-center gap-1 p-1 rounded-xl theme-bg-surface shrink-0 border-0 shadow-2xs">
                  <button
                    type="button"
                    onClick={() => handleSingleSelect(field.key)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer border-0 ${
                      isSingle
                        ? 'theme-bg-accent theme-accent-text shadow-2xs'
                        : 'theme-text-secondary hover:theme-text-primary'
                    }`}
                  >
                    Single
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMultiSelect(field.key)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer border-0 ${
                      !isSingle
                        ? 'theme-bg-accent theme-accent-text shadow-2xs'
                        : 'theme-text-secondary hover:theme-text-primary'
                    }`}
                  >
                    Multi
                  </button>
                </div>
              </div>

              {!isSingle && (
                <div className="mt-3 pt-2.5 flex items-center justify-between gap-3 animate-fade-in">
                  <span className="text-xs font-medium theme-text-secondary truncate">
                    {field.inputLabel}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleNumberChange(field.key, val - 1)}
                      disabled={val <= 2}
                      className="w-8 h-8 rounded-xl theme-bg-surface flex items-center justify-center theme-text-secondary hover:theme-text-primary hover:theme-bg-elevated active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition shrink-0 border-0 shadow-2xs"
                      title="Decrease limit"
                    >
                      <MinusIcon className="w-3.5 h-3.5" />
                    </button>
                    <div className="w-20">
                      <CustomInput
                        type="number"
                        min={2}
                        max={99}
                        value={val}
                        onChange={(newVal: string) => handleNumberChange(field.key, newVal)}
                        placeholder={field.inputPlaceholder}
                        size="sm"
                        stepper={false}
                        className="text-center font-mono font-bold text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleNumberChange(field.key, val + 1)}
                      disabled={val >= 99}
                      className="w-8 h-8 rounded-xl theme-bg-surface flex items-center justify-center theme-text-secondary hover:theme-text-primary hover:theme-bg-elevated active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition shrink-0 border-0 shadow-2xs"
                      title="Increase limit"
                    >
                      <PlusIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
