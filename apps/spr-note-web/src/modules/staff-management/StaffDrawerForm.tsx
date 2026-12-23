import React, { useEffect, useMemo, useState } from 'react';
import { DrawerContainer, DrawerSection } from '@/components/layout';
import CustomButton from '@/components/ui/CustomButton';
import CustomCheckbox from '@/components/ui/CustomCheckbox';
import TabSwitcher from '@/components/ui/TabSwitcher';
import {
  BankIcon,
  CheckCircleIcon,
  FileTextIcon,
  ShieldCheckIcon,
  TeacherIcon,
  UsersIcon,
} from '@/components/ui/Icons';
import { useStaffTranslation } from './locales';
import { useStaffOnboardingForm } from './onboarding/hooks/useStaffOnboardingForm';
import {
  StaffOnboardingStepAddress,
  StaffOnboardingStepDocs,
  StaffOnboardingStepPayroll,
  StaffOnboardingStepProfile,
  StaffOnboardingStepRole,
} from './onboarding/components';
import type { StaffMember } from '@/types/staff';

export interface StaffDrawerFormProps {
  staffData?: StaffMember | null;
  onSaved?: () => void;
  onCancel?: () => void;
}

type EditSectionTab = 'profile' | 'role' | 'payroll' | 'docs';

/**
 * Modern Enterprise Edit / Manage Staff Profile Drawer
 * Reuses the modular onboarding steps, container-responsive layouts, MultiLang inputs,
 * dynamic institutional ranks/categories, and 4-language localization inside DrawerContainer.
 */
export const StaffDrawerForm: React.FC<StaffDrawerFormProps> = ({
  staffData,
  onSaved,
  onCancel,
}) => {
  const { t, isRTL } = useStaffTranslation();
  const [activeTab, setActiveTab] = useState<EditSectionTab>('profile');

  const seededInitialData = useMemo(() => {
    if (!staffData) return {};
    const anyStaff = staffData as Record<string, any>;
    return {
      ...anyStaff,
      edit_staff_id: staffData.id,
      user_id: staffData.user || anyStaff.user_id || '',
      employee_id: staffData.employee_id || '',
      name: staffData.user_name || staffData.name_en || staffData.name || '',
      name_en: staffData.name_en || staffData.user_name || staffData.name || '',
      bangla_name: staffData.bangla_name || anyStaff.user_name_bn || '',
      name_i18n: anyStaff.name_i18n || {
        en: staffData.user_name || staffData.name_en || staffData.name || '',
        bn: staffData.bangla_name || anyStaff.user_name_bn || '',
      },
      phone_number: staffData.user_phone || staffData.phone_number || '',
      email: staffData.user_email || staffData.email || '',
      photo_url: staffData.avatar || staffData.user_avatar || staffData.avatar_url || anyStaff.photo || '',
      department: staffData.department ? String(staffData.department) : '',
      is_active: staffData.is_active ?? true,
    };
  }, [staffData]);

  const {
    ranksList,
    departmentsList,
    formData,
    errors,
    isSubmitting,
    employeeIdDisplay,
    computedAge,
    sameAsPresent,
    setSameAsPresent,
    photoInputRef,
    photoFileName,
    handleChange,
    handlePhotoSelect,
    handlePhotoChange,
    handlePhotoCropped,
    handleRemovePhoto,
    handleSubmit,
    validationIssues,
    focusFieldKey,
    setFocusFieldKey,
  } = useStaffOnboardingForm({
    initialData: seededInitialData,
    onCompleted: () => {
      onSaved?.();
    },
  });

  // Jump cleanly to offending tab + input whenever Save hits a validation issue
  useEffect(() => {
    if (!focusFieldKey) return;
    const timer = window.setTimeout(() => {
      const enInput = document.getElementById(`staff-field-${focusFieldKey}-en`);
      const directEl = document.getElementById(`staff-field-${focusFieldKey}`);
      const containerEl = document.querySelector(
        `[data-field-id="${focusFieldKey}"]`
      ) as HTMLElement | null;

      const focusTarget =
        (enInput as HTMLElement | null) ||
        (directEl as HTMLElement | null) ||
        (containerEl?.querySelector(
          'input:not([type="hidden"]), textarea, select, button'
        ) as HTMLElement | null) ||
        containerEl;

      if (focusTarget) {
        (containerEl || focusTarget).scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (typeof (focusTarget as any).focus === 'function') {
          (focusTarget as any).focus({ preventScroll: true });
        }
      }
      setFocusFieldKey(null);
    }, 90);
    return () => window.clearTimeout(timer);
  }, [activeTab, focusFieldKey, setFocusFieldKey]);

  const stepCounts = useMemo(() => {
    const counts = { 1: 0, 2: 0, 3: 0, 4: 0 } as Record<number, number>;
    validationIssues.forEach((iss) => {
      counts[iss.step] = (counts[iss.step] || 0) + 1;
    });
    return counts;
  }, [validationIssues]);

  const tabs = useMemo(
    () => [
      {
        id: 'profile',
        label: t('stepPersonal', 'Identity & Bio'),
        icon: UsersIcon,
        badge: stepCounts[1] || undefined,
      },
      {
        id: 'role',
        label: t('stepRoleQualifications', 'Role & Qualifications'),
        icon: TeacherIcon,
        badge: stepCounts[2] || undefined,
      },
      {
        id: 'payroll',
        label: t('stepPayroll', 'Address & Payroll'),
        icon: BankIcon,
        badge: stepCounts[3] || undefined,
      },
      {
        id: 'docs',
        label: t('documentsTabLabel', 'Documents & Status'),
        icon: FileTextIcon,
      },
    ],
    [stepCounts, t]
  );

  const handleSaveClick = async () => {
    if (validationIssues.length > 0) {
      const firstIssue = validationIssues[0];
      const stepToTab: Record<number, EditSectionTab> = {
        1: 'profile',
        2: 'role',
        3: 'payroll',
        4: 'docs',
      };
      setActiveTab(stepToTab[firstIssue.step] || 'profile');
      setFocusFieldKey(firstIssue.fieldKey);
    }
    await handleSubmit();
  };

  const isActive = Boolean((formData as Record<string, any>).is_active ?? true);

  return (
    <DrawerContainer
      padding="none"
      footer={
        <div className="flex flex-row items-center justify-between gap-2.5 w-full">
          {onCancel ? (
            <CustomButton
              type="button"
              variant="sub"
              size="sm"
              onClick={onCancel}
              disabled={isSubmitting}
              className="shrink-0"
            >
              {t('cancel', 'Cancel')}
            </CustomButton>
          ) : (
            <div />
          )}

          <CustomButton
            type="button"
            variant="primary"
            size="sm"
            icon={CheckCircleIcon}
            loading={isSubmitting}
            loadingText={t('saving', 'Saving...')}
            onClick={handleSaveClick}
            className="shrink-0 whitespace-nowrap"
          >
            {t('updateOnboardingSubmit', 'Save & Update Profile')}
          </CustomButton>
        </div>
      }
    >
      <div dir={isRTL ? 'rtl' : 'ltr'} className="@container space-y-5 pt-2">
        {/* Clean Identity Reference Strip & Section Switcher */}
        <div className="space-y-3">
          {employeeIdDisplay && (
            <div className="flex items-center justify-between gap-2 px-1 text-xs">
              <span className="font-bold uppercase tracking-wider text-[11px] theme-text-secondary">
                {t('employeeIdLabel', 'Employee ID')}
              </span>
              <span className="font-mono font-bold theme-accent">{employeeIdDisplay}</span>
            </div>
          )}

          <TabSwitcher
            tabs={tabs}
            activeTab={activeTab}
            onChange={(next: string) => setActiveTab(next as EditSectionTab)}
          />
        </div>

        {/* Section Body */}
        {activeTab === 'profile' && (
          <StaffOnboardingStepProfile
            formData={formData}
            errors={errors}
            photoInputRef={photoInputRef}
            photoFileName={photoFileName}
            computedAge={computedAge}
            onChange={handleChange}
            onPhotoSelect={handlePhotoSelect}
            onPhotoChange={handlePhotoChange}
            onPhotoCropped={handlePhotoCropped}
            onRemovePhoto={handleRemovePhoto}
          />
        )}

        {activeTab === 'role' && (
          <div className="space-y-6">
            <StaffOnboardingStepRole
              formData={formData}
              ranksList={ranksList}
              departmentsList={departmentsList}
              errors={errors}
              onChange={handleChange}
            />

            <DrawerSection
              title={t('accountStatusHeading', 'Directory & Access Status')}
              icon={ShieldCheckIcon}
              variant="streamlined"
            >
              <div className="p-3.5 rounded-2xl theme-bg-app border-0">
                <CustomCheckbox
                  checked={isActive}
                  onChange={(checked: boolean) =>
                    handleChange('is_active' as any, checked)
                  }
                  label={t('activeStaffAccountLabel', 'Active institutional staff profile')}
                  description={t(
                    'activeStaffAccountDesc',
                    'Active staff appear in directories, class routines, payroll, and QR attendance terminals'
                  )}
                />
              </div>
            </DrawerSection>
          </div>
        )}

        {activeTab === 'payroll' && (
          <div className="space-y-5">
            <StaffOnboardingStepAddress
              formData={formData}
              sameAsPresent={sameAsPresent}
              errors={errors}
              onSameAsPresentChange={setSameAsPresent}
              onChange={handleChange}
            />
            <StaffOnboardingStepPayroll
              formData={formData}
              isPublic={false}
              errors={errors}
              onChange={handleChange}
            />
          </div>
        )}

        {activeTab === 'docs' && (
          <StaffOnboardingStepDocs
            formData={formData}
            onChange={handleChange}
          />
        )}
      </div>
    </DrawerContainer>
  );
};

export default StaffDrawerForm;
