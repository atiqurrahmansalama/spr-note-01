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
import { BranchRulePolicySection } from './components/BranchRulePolicySection';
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
  const { t, formatNumber, isRTL } = useStudentAdmissionTranslation();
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

  const isGenderBranchSpecific =
    settings.gender_policy === 'BRANCH_SPECIFIC' ||
    settings.gender_policy === 'ALL' ||
    !settings.gender_policy;

  return (
    <div dir={isRTL ? 'rtl' : 'ltr'} className="@container w-full space-y-6 animate-fade-in">
      {/* Header Banner */}
      <div className="p-5 @[560px]:p-6 rounded-3xl border-0 theme-bg-surface shadow-xs flex flex-col @[560px]:flex-row items-start @[560px]:items-center justify-between gap-4">
        <div className="flex items-start @[560px]:items-center gap-3.5 min-w-0 flex-1">
          <div className="w-11 h-11 rounded-2xl bg-[var(--accent-main)]/15 theme-accent shrink-0 flex items-center justify-center border-0">
            <SparklesIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base @[560px]:text-lg font-bold theme-text-primary tracking-tight">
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
            ? formatNumber(selectedYearIds.length)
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
            ? formatNumber((settings.allowed_admission_branches || []).length)
            : t('policies.allBranchesOpen', 'All Branches Open')
        }
      >
        <div className="grid grid-cols-1 @[580px]:grid-cols-2 gap-4 max-w-3xl">
          <CustomSelect
            label={t('policies.branchModeLabel', 'Branch Admission Mode')}
            options={[
              { label: t('policies.allBranchesOpen', 'All Branches Open'), value: 'ALL' },
              {
                label: t('policies.specificBranchesOnly', 'Specific Branches Only'),
                value: 'SPECIFIC',
              },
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
              searchable={false}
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
                badgeText: isAllowed
                  ? t('host.activeBadge', 'Active')
                  : t('host.pausedBadge', 'Paused'),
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
      <BranchRulePolicySection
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
        modeLabel={t('policies.deptModeLabel', 'Department Admission Mode')}
        modeOptions={[
          { label: t('policies.allDeptsOpen', 'All Departments Open'), value: 'ALL' },
          {
            label: t('policies.branchSpecificRules', 'Branch-Specific Rules'),
            value: 'BRANCH_SPECIFIC',
          },
        ]}
        modeValue={settings.department_admission_mode === 'ALL' ? 'ALL' : 'BRANCH_SPECIFIC'}
        onModeChange={(val) => handleSave({ department_admission_mode: val })}
        isBranchSpecific={settings.department_admission_mode === 'BRANCH_SPECIFIC'}
        branchSelectLabel={t('policies.selectBranch', 'Select Branch')}
        branchOptions={openBranchOptions}
        activeBranchId={activeDeptBranchId}
        onBranchChange={setSelectedDeptConfigBranchId}
        ruleLabel={t('policies.branchAllowedDepts', 'Branch Allowed Departments')}
        ruleOptions={branchDepartmentOptions}
        ruleValue={settings.branch_department_rules?.[activeDeptBranchId] || []}
        onRuleChange={(val: any) =>
          handleBranchRuleUpdate(
            'branch_department_rules',
            activeDeptBranchId,
            Array.isArray(val) ? val : [val]
          )
        }
        ruleMultiple={true}
        rulePlaceholder={t('policies.selectDeptsPlaceholder', 'Select departments...')}
        rulesearchable={false}
        branches={openBranches}
        renderBranchCardContent={(b: any) => {
          const count = (settings.branch_department_rules?.[b.id] || []).length;
          return {
            badgeText:
              count === 0
                ? t('policies.allDeptsOpen', 'All Departments Open')
                : formatNumber(count),
            badgeVariant: count === 0 ? 'success' : 'accent',
          };
        }}
      />

      {/* Section 4: Open Classes */}
      <BranchRulePolicySection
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
        modeLabel={t('policies.classModeLabel', 'Class Admission Mode')}
        modeOptions={[
          { label: t('policies.allClassesOpen', 'All Classes Open'), value: 'ALL' },
          {
            label: t('policies.branchSpecificRules', 'Branch-Specific Rules'),
            value: 'BRANCH_SPECIFIC',
          },
        ]}
        modeValue={settings.class_admission_mode === 'ALL' ? 'ALL' : 'BRANCH_SPECIFIC'}
        onModeChange={(val) => handleSave({ class_admission_mode: val })}
        isBranchSpecific={settings.class_admission_mode === 'BRANCH_SPECIFIC'}
        branchSelectLabel={t('policies.selectBranch', 'Select Branch')}
        branchOptions={openBranchOptions}
        activeBranchId={activeClassBranchId}
        onBranchChange={setSelectedClassConfigBranchId}
        ruleLabel={t('policies.branchAllowedClasses', 'Branch Allowed Classes')}
        ruleOptions={branchClassOptions}
        ruleValue={settings.branch_class_rules?.[activeClassBranchId] || []}
        onRuleChange={(val: any) =>
          handleBranchRuleUpdate(
            'branch_class_rules',
            activeClassBranchId,
            Array.isArray(val) ? val : [val]
          )
        }
        ruleMultiple={true}
        rulePlaceholder={t('policies.selectClassesPlaceholder', 'Select classes...')}
        rulesearchable={false}
        branches={openBranches}
        renderBranchCardContent={(b: any) => {
          const count = (settings.branch_class_rules?.[b.id] || []).length;
          return {
            badgeText:
              count === 0
                ? t('policies.allClassesOpen', 'All Classes Open')
                : formatNumber(count),
            badgeVariant: count === 0 ? 'success' : 'accent',
          };
        }}
      />

      {/* Section 5: Gender Policy */}
      <BranchRulePolicySection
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
        modeLabel={t('policies.defaultGenderPolicy', 'Default Institutional Policy')}
        modeOptions={[
          { label: t('policies.boysOnly', 'Boys Only (Male)'), value: 'MALE_ONLY' },
          { label: t('policies.girlsOnly', 'Girls Only (Female)'), value: 'FEMALE_ONLY' },
          {
            label: t('policies.branchSpecificRules', 'Branch-Specific Rules'),
            value: 'BRANCH_SPECIFIC',
          },
        ]}
        modeValue={
          settings.gender_policy === 'ALL' || !settings.gender_policy
            ? 'BRANCH_SPECIFIC'
            : settings.gender_policy
        }
        onModeChange={(val) => handleSave({ gender_policy: val })}
        isBranchSpecific={isGenderBranchSpecific}
        branchSelectLabel={t('policies.selectBranch', 'Select Branch')}
        branchOptions={openBranchOptions}
        activeBranchId={activeGenderBranchId}
        onBranchChange={setSelectedGenderBranchId}
        ruleLabel={t('policies.allowedGender', 'Allowed Gender')}
        ruleOptions={branchGenderOptions}
        ruleValue={settings.branch_gender_rules?.[activeGenderBranchId] || 'MALE_ONLY'}
        onRuleChange={(val: any) =>
          handleBranchRuleUpdate('branch_gender_rules', activeGenderBranchId, val)
        }
        branches={settings.gender_policy === 'BRANCH_SPECIFIC' ? openBranches : []}
        renderBranchCardContent={(b: any) => {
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

      {/* Section 6: Mother Info & Emergency Contact Visibility */}
      <BranchRulePolicySection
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
        modeLabel={t('policies.defaultVisibility', 'Default Institutional Visibility')}
        modeOptions={[
          { label: t('policies.visibleAll', 'Visible (Enabled for All)'), value: 'VISIBLE' },
          { label: t('policies.hiddenAll', 'Hidden (Disabled for All)'), value: 'HIDDEN' },
          {
            label: t('policies.branchSpecificRules', 'Branch-Specific Rules'),
            value: 'BRANCH_SPECIFIC',
          },
        ]}
        modeValue={settings.mother_info_visibility || 'VISIBLE'}
        onModeChange={(val) => handleSave({ mother_info_visibility: val })}
        isBranchSpecific={settings.mother_info_visibility === 'BRANCH_SPECIFIC'}
        branchSelectLabel={t('policies.selectBranch', 'Select Branch')}
        branchOptions={openBranchOptions}
        activeBranchId={activeMotherBranchId}
        onBranchChange={setSelectedMotherConfigBranchId}
        ruleLabel={t('policies.motherStatusLabel', 'Mother Info Status')}
        ruleOptions={motherVisibilityOptions}
        ruleValue={settings.branch_mother_info_rules?.[activeMotherBranchId] || 'VISIBLE'}
        onRuleChange={(val: any) =>
          handleBranchRuleUpdate('branch_mother_info_rules', activeMotherBranchId, val)
        }
        branches={openBranches}
        renderBranchCardContent={(b: any) => {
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
