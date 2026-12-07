import React, { useState, useEffect, useMemo } from 'react';
import CustomInput from '@/components/ui/CustomInput';
import CustomSelect from '@/components/ui/CustomSelect';
import ReusableCalendar from '@/components/common/ReusableCalendar';
import { getDepartments } from '@/api/academy';
import { useStaffCategories } from '../../hooks';
import { useStaffTranslation } from '../../locales';
import type { StaffOnboardingPayload, StaffRankItem } from '../../types';

interface StaffOnboardingStepRoleProps {
  formData: StaffOnboardingPayload;
  ranksList?: StaffRankItem[];
  errors: Record<string, string>;
  onChange: (field: keyof StaffOnboardingPayload, val: any) => void;
  showIntroBanner?: boolean;
  mode?: 'full' | 'quick';
  tokenMeta?: any;
  allowedDesignations?: string[];
  allowedStaffTypes?: string[];
  allowedDepartments?: string[];
}

export const StaffOnboardingStepRole: React.FC<StaffOnboardingStepRoleProps> = ({
  formData,
  ranksList = [],
  errors,
  onChange,
  showIntroBanner = true,
  mode = 'full',
  tokenMeta,
  allowedDesignations,
  allowedStaffTypes,
  allowedDepartments,
}) => {
  const { t } = useStaffTranslation();

  const { categoryOptions } = useStaffCategories({ currentValue: formData.staff_type });

  const permittedStaffTypes = tokenMeta?.allowed_staff_types || allowedStaffTypes;
  const filteredCategoryOptions = useMemo(() => {
    if (Array.isArray(permittedStaffTypes) && permittedStaffTypes.length > 0) {
      const allowedSet = new Set(
        permittedStaffTypes.map((st: string) => String(st).trim().toUpperCase())
      );
      return categoryOptions.filter((opt) => allowedSet.has(opt.value.toUpperCase()));
    }
    return categoryOptions;
  }, [categoryOptions, permittedStaffTypes]);

  useEffect(() => {
    if (filteredCategoryOptions.length > 0) {
      const isCurrentValid = filteredCategoryOptions.some(
        (opt) => opt.value === formData.staff_type
      );
      if (!isCurrentValid) {
        onChange('staff_type', filteredCategoryOptions[0].value);
      }
    }
  }, [filteredCategoryOptions, formData.staff_type, onChange]);

  const [departmentsList, setDepartmentsList] = useState<any[]>(() => {
    if (tokenMeta?.departments && Array.isArray(tokenMeta.departments)) {
      return tokenMeta.departments;
    }
    return [];
  });

  useEffect(() => {
    if (tokenMeta?.departments && Array.isArray(tokenMeta.departments)) {
      setDepartmentsList(tokenMeta.departments);
      return;
    }
    if (!tokenMeta) {
      let isMounted = true;
      getDepartments({ page_size: 500, all: true })
        .then((data: any) => {
          if (isMounted) {
            const list = Array.isArray(data) ? data : data?.results || [];
            setDepartmentsList(list);
          }
        })
        .catch((err) => console.warn('Failed to load departments in role step:', err));
      return () => {
        isMounted = false;
      };
    }
  }, [tokenMeta]);

  const permittedDepts = tokenMeta?.allowed_departments || allowedDepartments;
  const departmentOptions = useMemo(() => {
    let list = departmentsList;
    if (Array.isArray(permittedDepts) && permittedDepts.length > 0) {
      const allowedSet = new Set(permittedDepts.map((d: any) => String(d).trim()));
      list = list.filter((dept) => allowedSet.has(String(dept.id)));
    }
    return list.map((dept: any) => ({
      value: String(dept.id),
      label: dept.name,
      badge: dept.code || undefined,
    }));
  }, [departmentsList, permittedDepts]);

  useEffect(() => {
    if (
      departmentOptions.length === 1 &&
      (!formData.department || formData.department !== departmentOptions[0].value)
    ) {
      onChange('department', departmentOptions[0].value);
    }
  }, [departmentOptions, formData.department, onChange]);

  const permittedDesigs = tokenMeta?.allowed_designations || allowedDesignations;
  const designationOptions = useMemo(() => {
    const items: Array<{ value: string; label: string; rankOrder?: number }> = [];
    const seen = new Set<string>();

    if (Array.isArray(permittedDesigs) && permittedDesigs.length > 0) {
      permittedDesigs.forEach((d: string) => {
        const clean = String(d || '').trim();
        if (clean && !seen.has(clean.toLowerCase())) {
          seen.add(clean.toLowerCase());
          const matchedRank = ranksList.find(
            (r) => String(r.name || '').trim().toLowerCase() === clean.toLowerCase()
          );
          items.push({ value: clean, label: clean, rankOrder: matchedRank?.order });
        }
      });
    } else {
      ranksList
        .filter((r) => r.is_active !== false)
        .filter(
          (r) =>
            !r.type ||
            String(r.type).toUpperCase() === String(formData.staff_type || '').toUpperCase()
        )
        .forEach((r) => {
          const clean = String(r.name || '').trim();
          if (clean && !seen.has(clean.toLowerCase())) {
            seen.add(clean.toLowerCase());
            items.push({ value: clean, label: clean, rankOrder: r.order });
          }
        });
    }

    if (formData.designation && !seen.has(formData.designation.trim().toLowerCase())) {
      items.unshift({
        value: formData.designation,
        label: formData.designation,
        rankOrder: formData.rank_order,
      });
    }

    return items;
  }, [formData.designation, formData.rank_order, formData.staff_type, permittedDesigs, ranksList]);

  const employmentStatusOptions = useMemo(
    () => [
      { value: 'PERMANENT', label: t('empPermanent', 'Permanent Full-Time') },
      { value: 'FULL_TIME', label: t('empFullTime', 'Full-Time') },
      { value: 'PROBATION', label: t('empProbation', 'Probationary') },
      { value: 'CONTRACT', label: t('empContract', 'Contractual') },
      { value: 'PART_TIME', label: t('empPartTime', 'Part-Time') },
      { value: 'VISITING', label: t('empVisiting', 'Visiting / Honorary Faculty') },
    ],
    [t]
  );

  const staffTypeField = (
    <CustomSelect
      label={t('staffType', 'Staff Category')}
      options={filteredCategoryOptions}
      value={formData.staff_type}
      onChange={(val) => onChange('staff_type', val)}
    />
  );

  const designationField = (
    <div data-field-id="designation">
      {designationOptions.length > 0 ? (
        <CustomSelect
          label={t('designation', 'Designation')}
          options={designationOptions}
          value={formData.designation}
          onChange={(val) => {
            onChange('designation', val);
            const matched = designationOptions.find((o) => o.value === val);
            if (matched?.rankOrder !== undefined) {
              onChange('rank_order', matched.rankOrder);
            }
          }}
          placeholder={t('selectDesignation', 'Select Designation')}
          searchable={designationOptions.length > 6}
          error={errors.designation}
        />
      ) : (
        <CustomInput
          id="staff-field-designation"
          label={t('designation', 'Designation')}
          name="designation"
          required={true}
          placeholder={t('designationPlaceholder', 'e.g. Senior Ustadh / Accountant')}
          value={formData.designation || ''}
          onChange={(val) => onChange('designation', val)}
          error={errors.designation}
        />
      )}
    </div>
  );

  const departmentField = (
    <CustomSelect
      label={t('department', 'Department')}
      options={departmentOptions}
      value={formData.department}
      onChange={(val) => onChange('department', val)}
      placeholder={t('selectDepartment', 'Select Department')}
      searchable={false}
      error={errors.department}
    />
  );

  const joiningDateField = (
    <div>
      <label className="text-xs font-bold theme-text-secondary block mb-1.5 text-start">
        {t('joiningDate', 'Joining Date')}
      </label>
      <ReusableCalendar
        selectedDate={formData.joining_date}
        onSelectDate={(val: string) => onChange('joining_date', val)}
        placeholder={t('joiningDatePlaceholder', 'Official joining date')}
      />
    </div>
  );

  // Compact Quick Onboarding mode: container-responsive 2 column grid
  if (mode === 'quick') {
    return (
      <div className="@container border-0">
        <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4 items-start animate-fade-in border-0">
          {staffTypeField}
          {departmentField}
          {designationField}
          {joiningDateField}
        </div>
      </div>
    );
  }

  return (
    <div className="@container space-y-5 animate-fade-in border-0">
      <div className="theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs border-0 space-y-5">
        {showIntroBanner && (
          <div className="text-start">
            <h4 className="text-sm font-bold theme-text-primary">
              {t('roleSectionTitle', 'Department, Role & Employment Details')}
            </h4>
            <p className="text-xs theme-text-secondary mt-0.5">
              {t(
                'roleSectionSubtitle',
                'Select staff category, official designation, target department, and employment status.'
              )}
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4 border-0">
          {staffTypeField}
          {designationField}
        </div>

        <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4 border-0">
          {departmentField}
          <CustomSelect
            label={t('employmentStatus', 'Employment Status')}
            options={employmentStatusOptions}
            value={formData.employment_status}
            onChange={(val) => onChange('employment_status', val)}
          />
        </div>

        <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4 border-0">
          {joiningDateField}
          <CustomInput
            label={t('hierarchyRankOrder', 'Hierarchy Rank Order')}
            name="rank_order"
            type="number"
            placeholder="99"
            value={String(formData.rank_order ?? 99)}
            onChange={(val) => onChange('rank_order', Number(val) || 99)}
          />
        </div>
      </div>
    </div>
  );
};
