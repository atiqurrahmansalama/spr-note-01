import React, { useEffect, useMemo } from 'react';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import ReusableCalendar from '@/components/common/ReusableCalendar';
import { BookOpenIcon, BuildingOffice2Icon } from '@/components/ui/Icons';
import { hasAnyLanguageContent } from '@/i18n/localizedEntity';
import { useStaffCategories, useStaffRanks } from '../../hooks';
import { useStaffTranslation } from '../../locales';
import type { StaffOnboardingPayload, StaffRankItem } from '../../types';

interface StaffOnboardingStepRoleProps {
  formData: StaffOnboardingPayload;
  ranksList?: StaffRankItem[];
  departmentsList?: any[];
  errors: Record<string, string>;
  onChange: (field: keyof StaffOnboardingPayload, val: any) => void;
  tokenMeta?: any;
  allowedDesignations?: string[];
  allowedStaffTypes?: string[];
  allowedDepartments?: string[];
}

export const StaffOnboardingStepRole: React.FC<StaffOnboardingStepRoleProps> = ({
  formData,
  departmentsList = [],
  errors,
  onChange,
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

  const permittedDepts = tokenMeta?.allowed_departments || allowedDepartments;
  const departmentOptions = useMemo(() => {
    let list = Array.isArray(departmentsList) ? departmentsList : [];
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

  // Live reactive sync directly from /institution-settings/staff-ranks (zero hardcoded designations)
  const { rankOptions: scopedRankOptions } = useStaffRanks({
    staffType: formData.staff_type,
    allowedDesignations: permittedDesigs,
  });
  const { rankOptions: allRankOptions } = useStaffRanks({
    allowedDesignations: permittedDesigs,
  });

  const designationOptions = useMemo(() => {
    const base = scopedRankOptions.length > 0 ? scopedRankOptions : allRankOptions;
    return base.map((r) => ({
      value: r.value,
      label: r.label,
      rankOrder: r.rank_order,
      badge: r.badge,
    }));
  }, [scopedRankOptions, allRankOptions]);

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

  const shiftOptions = useMemo(
    () => [
      { value: 'MORNING', label: t('shiftMorning', 'Morning Shift') },
      { value: 'EVENING', label: t('shiftEvening', 'Evening Shift') },
      { value: 'NIGHT', label: t('shiftNight', 'Night Shift') },
      { value: 'ROTATIONAL', label: t('shiftRotational', 'Rotational Shift') },
    ],
    [t]
  );

  return (
    <div className="@container space-y-5 animate-fade-in border-0">
      {/* Section 1: Institutional Appointment & Designation (Strictly synced with /institution-settings/staff-ranks) */}
      <div className="theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs border-0 space-y-4">
        <div className="flex items-center gap-2 pb-1">
          <BuildingOffice2Icon className="w-4 h-4 theme-accent shrink-0" />
          <h3 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
            {t('roleSectionTitle', 'Appointment & Designation')}
          </h3>
        </div>

        {/* Row 1: Category, Official Designation, Department */}
        <div className="grid grid-cols-1 @[520px]:grid-cols-3 gap-4 items-start border-0">
          <CustomSelect
            label={t('staffType', 'Staff Category')}
            options={filteredCategoryOptions}
            value={formData.staff_type}
            onChange={(val) => onChange('staff_type', val)}
            required={true}
          />

          <div data-field-id="designation">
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
              required={true}
            />
          </div>

          <CustomSelect
            label={t('department', 'Department')}
            options={departmentOptions}
            value={formData.department}
            onChange={(val) => onChange('department', val)}
            placeholder={t('selectDepartment', 'Select Department')}
            searchable={departmentOptions.length > 6}
            error={errors.department}
          />
        </div>

        {/* Row 2: Employment Status & Joining Date (Rank order input removed cleanly) */}
        <div className="grid grid-cols-1 @[520px]:grid-cols-2 gap-4 items-start border-0">
          <CustomSelect
            label={t('employmentStatus', 'Employment Status')}
            options={employmentStatusOptions}
            value={formData.employment_status}
            onChange={(val) => onChange('employment_status', val)}
          />

          <div>
            <label className="block text-xs font-bold theme-text-secondary uppercase tracking-wider mb-1.5 text-start">
              {t('joiningDate', 'Joining Date')}
            </label>
            <ReusableCalendar
              selectedDate={formData.joining_date}
              onSelectDate={(val: string) => onChange('joining_date', val)}
              placeholder={t('joiningDatePlaceholder', 'Official joining date')}
            />
          </div>
        </div>
      </div>

      {/* Section 2: Academic Qualifications & Experience Summary */}
      <div className="theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs border-0 space-y-4">
        <div className="flex items-center gap-2 pb-1">
          <BookOpenIcon className="w-4 h-4 theme-accent shrink-0" />
          <h3 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
            {t('qualificationsSectionTitle', 'Academic Qualifications & Experience')}
          </h3>
        </div>

        <div
          className={`grid grid-cols-1 ${
            formData.staff_type !== 'TEACHING' ? '@[520px]:grid-cols-3' : '@[520px]:grid-cols-2'
          } gap-4 items-start border-0`}
        >
          <CustomInput
            label={t('highestDegree', 'Highest Academic Degree / Sanad')}
            name="highest_degree"
            placeholder={t(
              'highestDegreePlaceholder',
              'e.g. Dawra-e-Hadith / Masters in Islamic Studies'
            )}
            value={formData.highest_degree || ''}
            onChange={(val) => onChange('highest_degree', val)}
          />

          <CustomInput
            label={t('specializationLabel', 'Area of Specialization / Subject')}
            name="specialization"
            placeholder={t(
              'specializationPlaceholder',
              'e.g. Hifz-ul-Quran, Tajweed, Fiqh, Arabic Grammar'
            )}
            value={formData.specialization || ''}
            onChange={(val) => onChange('specialization', val)}
          />

          {formData.staff_type !== 'TEACHING' && (
            <CustomSelect
              label={t('dutyShiftLabel', 'Operational Duty Shift')}
              options={shiftOptions}
              value={formData.shift_type || 'MORNING'}
              onChange={(val) => onChange('shift_type', val)}
            />
          )}
        </div>

        {/* Dedicated multi-language Experience summary field */}
        <div className="w-full border-0">
          <CustomInput
            type="textarea"
            multiLanguage={true}
            rows={3}
            autoResize={true}
            maxRows={6}
            label={t('experienceDetails', 'Past Work & Teaching Experience')}
            name="experience_details"
            placeholder={t(
              'experiencePlaceholder',
              'Describe previous institutions, roles held, years of experience, or key responsibilities...'
            )}
            value={
              formData.experience_details_i18n &&
              hasAnyLanguageContent(formData.experience_details_i18n)
                ? formData.experience_details_i18n
                : formData.experience_details || ''
            }
            onChange={(val) => onChange('experience_details', val)}
          />
        </div>
      </div>
    </div>
  );
};
