import React from 'react';
import CustomSelect from '@/components/ui/CustomSelect';
import {
  AcademicCapIcon,
  BuildingLibraryIcon,
  BuildingOfficeIcon,
  CalendarIcon,
  ChecklistIcon,
  EyeIcon,
  SparklesIcon,
  UserCheckIcon,
} from '@/components/ui/Icons';
import { DEFAULT_PREVIOUS_CLASSES } from '@/utils/localStore';
import { useStudentAdmissionTranslation } from '../locales';
import { useAdmissionSettings } from './hooks/useAdmissionSettings';
import { PolicySectionCard } from './components/PolicySectionCard';
import { BranchSummaryGrid } from './components/BranchSummaryGrid';
import { PreviousClassesSection } from './components/PreviousClassesSection';
import type { AdmissionSettingsPanelProps } from './types';

export const admissionSettingsSectionConfig = {
  id: 'admission-settings',
  group: 'Admissions & Recruitment',
  title: 'Admission Policies & Fields',
  description:
    'Configure ongoing admission academic year, branch gender locking, and mother/emergency field visibility controls',
  icon: ChecklistIcon,
};

export const AdmissionSettingsPanel: React.FC<AdmissionSettingsPanelProps> = ({
  activeTenantId: propTenantId,
}) => {
  const { t, isRTL } = useStudentAdmissionTranslation();
  const {
    settings,
    currentActiveAcademicYear,
    academicYearOptions,
    branches,
    openBranches,
    allBranchOptions,
    openBranchOptions,
    activeGenderBranchId,
    setSelectedGenderBranchId,
    activeMotherBranchId,
    setSelectedMotherConfigBranchId,
    activeDeptBranchId,
    setSelectedDeptConfigBranchId,
    activeClassBranchId,
    setSelectedClassConfigBranchId,
    branchDepartmentOptions,
    branchClassOptions,
    handleSave,
    handleBranchRuleUpdate,
    newPrevClassInput,
    setNewPrevClassInput,
    handleAddPreviousClass,
    handleRemovePreviousClass,
    handleResetPreviousClasses,
  } = useAdmissionSettings(propTenantId);

  const selectedYearIds: any[] = Array.isArray(settings.allowed_admission_years)
    ? settings.allowed_admission_years
    : [];

  const branchGenderOptions = [
    { label: t('policies.boysOnly', 'Boys Only (Male)'), value: 'MALE_ONLY' },
    { label: t('policies.girlsOnly', 'Girls Only (Female)'), value: 'FEMALE_ONLY' },
  ];

  const motherVisibilityOptions = [
    { label: t('policies.visibleShort', 'Visible'), value: 'VISIBLE' },
    { label: t('policies.hiddenShort', 'Hidden'), value: 'HIDDEN' },
  ];

  return (
    <div dir={isRTL ? 'rtl' : 'ltr'} className="@container w-full space-y-6 animate-fade-in">
      {/* Header Banner */}
      <div className="p-5 sm:p-6 rounded-3xl border-0 theme-bg-surface shadow-xs flex flex-col @[560px]:flex-row items-start @[560px]:items-center justify-between gap-4">
        <div className="flex items-start @[560px]:items-center gap-3.5 min-w-0 flex-1">
          <div className="w-11 h-11 rounded-2xl bg-[var(--accent-main)]/15 theme-accent shrink-0 flex items-center justify-center">
            <SparklesIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-bold theme-text-primary tracking-tight">
                {t('policies.headerTitle', 'Admission Policies & Controls')}
              </h2>
              <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-lg theme-bg-app border-0 theme-text-secondary">
                {t('policies.configBadge', 'Configuration')}
              </span>
            </div>
            <p className="text-xs theme-text-secondary mt-1 max-w-2xl leading-relaxed">
              {t(
                'policies.headerSubtitle',
                'Configure open admission sessions, branch campus permissions, department offerings, class availability, gender locks, and applicant field visibility.'
              )}
            </p>
          </div>
        </div>

        <span className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-[var(--accent-main)]/15 theme-accent border-0 flex items-center gap-2 shrink-0">
          <span className="w-2 h-2 rounded-full theme-bg-accent animate-pulse" />
          <span>{t('policies.autoSaved', 'Auto Saved')}</span>
        </span>
      </div>

      {/* Section 1: Open Sessions */}
      <PolicySectionCard
        icon={CalendarIcon}
        title={t('policies.yearTitle', 'Ongoing Admission Academic Year')}
        description={t(
          'policies.yearDesc',
          'Select which Academic Sessions are open for applicant admissions.'
        )}
        badgeValue={
          selectedYearIds.length > 0
            ? `${selectedYearIds.length}`
            : currentActiveAcademicYear?.name || 'Active'
        }
      >
        <div className="max-w-md">
          <CustomSelect
            label={t('policies.openSessionsLabel', 'Open Academic Sessions')}
            multiple={true}
            options={academicYearOptions}
            value={selectedYearIds}
            onChange={(val: any) =>
              handleSave({ allowed_admission_years: Array.isArray(val) ? val : [val] })
            }
            placeholder={t('policies.openSessionsPlaceholder', 'Select academic sessions...')}
          />
        </div>
      </PolicySectionCard>

      {/* Section 2: Open Branches */}
      <PolicySectionCard
        icon={BuildingOfficeIcon}
        title={t('policies.branchTitle', 'Open Admission Branches')}
        description={t(
          'policies.branchDesc',
          'Control which branches or campuses are eligible for applicant admissions.'
        )}
        badgeValue={
          settings.branch_admission_mode === 'SPECIFIC'
            ? `${(settings.allowed_admission_branches || []).length}`
            : t('policies.allBranchesOpen', 'All Branches Open')
        }
      >
        <div className="grid grid-cols-1 @[580px]:grid-cols-2 gap-4 max-w-3xl">
          <CustomSelect
            label={t('policies.branchModeLabel', 'Branch Admission Mode')}
            options={[
              { label: t('policies.allBranchesOpen', 'All Branches Open'), value: 'ALL' },
              { label: t('policies.specificBranchesOnly', 'Specific Branches Only'), value: 'SPECIFIC' },
            ]}
            value={settings.branch_admission_mode || 'ALL'}
            onChange={(val: any) => handleSave({ branch_admission_mode: val })}
          />

          {settings.branch_admission_mode === 'SPECIFIC' && (
            <CustomSelect
              label={t('policies.allowedBranchesLabel', 'Allowed Branches')}
              multiple={true}
              options={allBranchOptions}
              value={settings.allowed_admission_branches || []}
              onChange={(val: any) =>
                handleSave({ allowed_admission_branches: Array.isArray(val) ? val : [val] })
              }
              placeholder={t('policies.allowedBranchesPlaceholder', 'Select allowed branches...')}
              searchable={true}
            />
          )}
        </div>

        {settings.branch_admission_mode === 'SPECIFIC' && (
          <BranchSummaryGrid
            branches={branches}
            renderCardContent={(b: any) => {
              const allowed = (settings.allowed_admission_branches || []).map(String);
              const isAllowed = allowed.includes(String(b.id));
              return {
                badgeText: isAllowed ? t('host.activeBadge', 'Active') : t('host.pausedBadge', 'Paused'),
                badgeVariant: isAllowed ? 'success' : 'danger',
                onClickOverride: () => {
                  const updated = isAllowed
                    ? allowed.filter((id: string) => id !== String(b.id))
                    : [...allowed, String(b.id)];
                  handleSave({ allowed_admission_branches: updated });
                },
              };
            }}
          />
        )}
      </PolicySectionCard>

      {/* Section 3: Open Departments */}
      <PolicySectionCard
        icon={BuildingLibraryIcon}
        title={t('policies.deptTitle', 'Open Admission Departments')}
        description={t(
          'policies.deptDesc',
          'Control which departments are eligible for admissions per branch campus.'
        )}
        badgeValue={
          settings.department_admission_mode === 'BRANCH_SPECIFIC'
            ? t('policies.branchSpecificRules', 'Branch-Specific Rules')
            : t('policies.allDeptsOpen', 'All Departments Open')
        }
      >
        <div
          className={`grid gap-4 ${
            settings.department_admission_mode === 'BRANCH_SPECIFIC'
              ? 'grid-cols-1 @[580px]:grid-cols-3'
              : 'grid-cols-1 max-w-md'
          }`}
        >
          <CustomSelect
            label={t('policies.deptModeLabel', 'Department Admission Mode')}
            options={[
              { label: t('policies.allDeptsOpen', 'All Departments Open'), value: 'ALL' },
              { label: t('policies.branchSpecificRules', 'Branch-Specific Rules'), value: 'BRANCH_SPECIFIC' },
            ]}
            value={settings.department_admission_mode === 'ALL' ? 'ALL' : 'BRANCH_SPECIFIC'}
            onChange={(val: any) => handleSave({ department_admission_mode: val })}
          />

          {settings.department_admission_mode === 'BRANCH_SPECIFIC' && (
            <>
              <CustomSelect
                label={t('policies.selectBranch', 'Select Branch')}
                options={openBranchOptions}
                value={activeDeptBranchId}
                onChange={(val: any) => setSelectedDeptConfigBranchId(val)}
                disabled={openBranchOptions.length === 0}
              />
              <CustomSelect
                label={t('policies.branchAllowedDepts', 'Branch Allowed Departments')}
                multiple={true}
                options={branchDepartmentOptions}
                value={settings.branch_department_rules?.[activeDeptBranchId] || []}
                onChange={(val: any) =>
                  handleBranchRuleUpdate(
                    'branch_department_rules',
                    activeDeptBranchId,
                    Array.isArray(val) ? val : [val]
                  )
                }
                placeholder={t('policies.selectDeptsPlaceholder', 'Select departments...')}
                searchable={true}
                disabled={!activeDeptBranchId || openBranchOptions.length === 0}
              />
            </>
          )}
        </div>

        {settings.department_admission_mode === 'BRANCH_SPECIFIC' && openBranches.length > 0 && (
          <BranchSummaryGrid
            branches={openBranches}
            activeBranchId={activeDeptBranchId}
            onSelectBranch={(bId: any) => setSelectedDeptConfigBranchId(bId)}
            renderCardContent={(b: any) => {
              const count = (settings.branch_department_rules?.[b.id] || []).length;
              return {
                badgeText: count === 0 ? t('policies.allDeptsOpen', 'All Departments Open') : `${count}`,
                badgeVariant: count === 0 ? 'success' : 'accent',
              };
            }}
          />
        )}
      </PolicySectionCard>

      {/* Section 4: Open Classes */}
      <PolicySectionCard
        icon={AcademicCapIcon}
        title={t('policies.classTitle', 'Open Admission Classes')}
        description={t(
          'policies.classDesc',
          'Control which classes are open globally or per branch campus.'
        )}
        badgeValue={
          settings.class_admission_mode === 'BRANCH_SPECIFIC'
            ? t('policies.branchSpecificRules', 'Branch-Specific Rules')
            : t('policies.allClassesOpen', 'All Classes Open')
        }
      >
        <div
          className={`grid gap-4 ${
            settings.class_admission_mode === 'BRANCH_SPECIFIC'
              ? 'grid-cols-1 @[580px]:grid-cols-3'
              : 'grid-cols-1 max-w-md'
          }`}
        >
          <CustomSelect
            label={t('policies.classModeLabel', 'Class Admission Mode')}
            options={[
              { label: t('policies.allClassesOpen', 'All Classes Open'), value: 'ALL' },
              { label: t('policies.branchSpecificRules', 'Branch-Specific Rules'), value: 'BRANCH_SPECIFIC' },
            ]}
            value={settings.class_admission_mode === 'ALL' ? 'ALL' : 'BRANCH_SPECIFIC'}
            onChange={(val: any) => handleSave({ class_admission_mode: val })}
          />

          {settings.class_admission_mode === 'BRANCH_SPECIFIC' && (
            <>
              <CustomSelect
                label={t('policies.selectBranch', 'Select Branch')}
                options={openBranchOptions}
                value={activeClassBranchId}
                onChange={(val: any) => setSelectedClassConfigBranchId(val)}
                disabled={openBranchOptions.length === 0}
              />
              <CustomSelect
                label={t('policies.branchAllowedClasses', 'Branch Allowed Classes')}
                multiple={true}
                options={branchClassOptions}
                value={settings.branch_class_rules?.[activeClassBranchId] || []}
                onChange={(val: any) =>
                  handleBranchRuleUpdate(
                    'branch_class_rules',
                    activeClassBranchId,
                    Array.isArray(val) ? val : [val]
                  )
                }
                placeholder={t('policies.selectClassesPlaceholder', 'Select classes...')}
                searchable={true}
                disabled={!activeClassBranchId || openBranchOptions.length === 0}
              />
            </>
          )}
        </div>

        {settings.class_admission_mode === 'BRANCH_SPECIFIC' && openBranches.length > 0 && (
          <BranchSummaryGrid
            branches={openBranches}
            activeBranchId={activeClassBranchId}
            onSelectBranch={(bId: any) => setSelectedClassConfigBranchId(bId)}
            renderCardContent={(b: any) => {
              const count = (settings.branch_class_rules?.[b.id] || []).length;
              return {
                badgeText: count === 0 ? t('policies.allClassesOpen', 'All Classes Open') : `${count}`,
                badgeVariant: count === 0 ? 'success' : 'accent',
              };
            }}
          />
        )}
      </PolicySectionCard>

      {/* Section 5: Gender Policy */}
      <PolicySectionCard
        icon={UserCheckIcon}
        title={t('policies.genderTitle', 'Gender Lock & Campus Policy')}
        description={t(
          'policies.genderDesc',
          'Restrict admissions to specific genders globally or per branch.'
        )}
        badgeValue={
          settings.gender_policy === 'FEMALE_ONLY'
            ? t('policies.girlsOnly', 'Girls Only (Female)')
            : settings.gender_policy === 'MALE_ONLY'
            ? t('policies.boysOnly', 'Boys Only (Male)')
            : t('policies.branchSpecificRules', 'Branch-Specific Rules')
        }
      >
        <div
          className={`grid gap-4 ${
            settings.gender_policy === 'BRANCH_SPECIFIC' || !settings.gender_policy || settings.gender_policy === 'ALL'
              ? 'grid-cols-1 @[580px]:grid-cols-3'
              : 'grid-cols-1 max-w-md'
          }`}
        >
          <CustomSelect
            label={t('policies.defaultGenderPolicy', 'Default Institutional Policy')}
            options={[
              { label: t('policies.boysOnly', 'Boys Only (Male)'), value: 'MALE_ONLY' },
              { label: t('policies.girlsOnly', 'Girls Only (Female)'), value: 'FEMALE_ONLY' },
              { label: t('policies.branchSpecificRules', 'Branch-Specific Rules'), value: 'BRANCH_SPECIFIC' },
            ]}
            value={
              settings.gender_policy === 'ALL' || !settings.gender_policy
                ? 'BRANCH_SPECIFIC'
                : settings.gender_policy
            }
            onChange={(val: any) => handleSave({ gender_policy: val })}
          />

          {(settings.gender_policy === 'BRANCH_SPECIFIC' ||
            settings.gender_policy === 'ALL' ||
            !settings.gender_policy) && (
            <>
              <CustomSelect
                label={t('policies.selectBranch', 'Select Branch')}
                options={openBranchOptions}
                value={activeGenderBranchId}
                onChange={(val: any) => setSelectedGenderBranchId(val)}
                disabled={openBranchOptions.length === 0}
              />
              <CustomSelect
                label={t('policies.allowedGender', 'Allowed Gender')}
                options={branchGenderOptions}
                value={settings.branch_gender_rules?.[activeGenderBranchId] || 'MALE_ONLY'}
                onChange={(val: any) =>
                  handleBranchRuleUpdate('branch_gender_rules', activeGenderBranchId, val)
                }
                disabled={!activeGenderBranchId || openBranchOptions.length === 0}
              />
            </>
          )}
        </div>

        {settings.gender_policy === 'BRANCH_SPECIFIC' && openBranches.length > 0 && (
          <BranchSummaryGrid
            branches={openBranches}
            activeBranchId={activeGenderBranchId}
            onSelectBranch={(bId: any) => setSelectedGenderBranchId(bId)}
            renderCardContent={(b: any) => {
              const rule = settings.branch_gender_rules?.[b.id] || 'MALE_ONLY';
              return {
                badgeText:
                  rule === 'FEMALE_ONLY'
                    ? t('step1.genderFemale', 'Female')
                    : t('step1.genderMale', 'Male'),
                badgeVariant: rule === 'FEMALE_ONLY' ? 'warning' : 'accent',
              };
            }}
          />
        )}
      </PolicySectionCard>

      {/* Section 6: Mother Info & Emergency Contact Visibility */}
      <PolicySectionCard
        icon={EyeIcon}
        title={t('policies.motherTitle', 'Mother Information & Emergency Contacts')}
        description={t(
          'policies.motherDesc',
          'Enable or hide Mother Information and Emergency Contacts globally or per branch.'
        )}
        badgeValue={
          settings.mother_info_visibility === 'BRANCH_SPECIFIC'
            ? t('policies.branchSpecificRules', 'Branch-Specific Rules')
            : settings.mother_info_visibility === 'HIDDEN'
            ? t('policies.hiddenShort', 'Hidden')
            : t('policies.visibleShort', 'Visible')
        }
      >
        <div
          className={`grid gap-4 ${
            settings.mother_info_visibility === 'BRANCH_SPECIFIC'
              ? 'grid-cols-1 @[580px]:grid-cols-3'
              : 'grid-cols-1 max-w-md'
          }`}
        >
          <CustomSelect
            label={t('policies.defaultVisibility', 'Default Institutional Visibility')}
            options={[
              { label: t('policies.visibleAll', 'Visible (Enabled for All)'), value: 'VISIBLE' },
              { label: t('policies.hiddenAll', 'Hidden (Disabled for All)'), value: 'HIDDEN' },
              { label: t('policies.branchSpecificRules', 'Branch-Specific Rules'), value: 'BRANCH_SPECIFIC' },
            ]}
            value={settings.mother_info_visibility || 'VISIBLE'}
            onChange={(val: any) => handleSave({ mother_info_visibility: val })}
          />

          {settings.mother_info_visibility === 'BRANCH_SPECIFIC' && (
            <>
              <CustomSelect
                label={t('policies.selectBranch', 'Select Branch')}
                options={openBranchOptions}
                value={activeMotherBranchId}
                onChange={(val: any) => setSelectedMotherConfigBranchId(val)}
                disabled={openBranchOptions.length === 0}
              />
              <CustomSelect
                label={t('policies.motherStatusLabel', 'Mother Info Status')}
                options={motherVisibilityOptions}
                value={settings.branch_mother_info_rules?.[activeMotherBranchId] || 'VISIBLE'}
                onChange={(val: any) =>
                  handleBranchRuleUpdate('branch_mother_info_rules', activeMotherBranchId, val)
                }
                disabled={!activeMotherBranchId || openBranchOptions.length === 0}
              />
            </>
          )}
        </div>

        {settings.mother_info_visibility === 'BRANCH_SPECIFIC' && openBranches.length > 0 && (
          <BranchSummaryGrid
            branches={openBranches}
            activeBranchId={activeMotherBranchId}
            onSelectBranch={(bId: any) => setSelectedMotherConfigBranchId(bId)}
            renderCardContent={(b: any) => {
              const isVisible =
                (settings.branch_mother_info_rules?.[b.id] || 'VISIBLE') !== 'HIDDEN';
              return {
                badgeText: isVisible
                  ? t('policies.visibleShort', 'Visible')
                  : t('policies.hiddenShort', 'Hidden'),
                badgeVariant: isVisible ? 'success' : 'danger',
              };
            }}
          />
        )}
      </PolicySectionCard>

      {/* Section 7: Previous Classes Roster */}
      <PreviousClassesSection
        classesList={settings.previous_classes_list || DEFAULT_PREVIOUS_CLASSES}
        newClassInput={newPrevClassInput}
        onNewClassInputChange={setNewPrevClassInput}
        onAddClass={handleAddPreviousClass}
        onRemoveClass={handleRemovePreviousClass}
        onResetDefaults={handleResetPreviousClasses}
      />
    </div>
  );
};

export default AdmissionSettingsPanel;
