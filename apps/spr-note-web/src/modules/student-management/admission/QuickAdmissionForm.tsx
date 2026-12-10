import React from 'react';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomButton from '@/components/ui/CustomButton';
import ReusableCalendar from '@/components/common/ReusableCalendar';
import AutoSaveBadge from '@/components/ui/AutoSaveBadge';
import { CheckCircleIcon } from '@/components/ui/Icons';
import type { LocalizedValue } from '@/i18n/localizedEntity';
import { useStudentAdmissionTranslation } from './locales';
import { useQuickAdmission } from './quick-admission/useQuickAdmission';

export interface QuickAdmissionFormProps {
  onCancel?: () => void;
  onSuccess?: (student: any) => void;
  initialValues?: {
    name?: string | LocalizedValue;
    department?: string;
    student_class?: string;
    student_section?: string;
    guardian_phone?: string;
    email?: string;
    admission_date?: string;
  };
  sharedData?: any;
  setSharedData?: React.Dispatch<React.SetStateAction<any>>;
  editingStudent?: any;
}

export default function QuickAdmissionForm(props: QuickAdmissionFormProps) {
  const { t, isRTL } = useStudentAdmissionTranslation();
  const {
    formData,
    isEditing,
    isSubmitting,
    autoSaveStatus,
    lastSavedAt,
    departmentOptions,
    classOptions,
    sectionOptions,
    handleFieldChange,
    handleBack,
    handleSubmit,
    navigate,
  } = useQuickAdmission(props);

  return (
    <div dir={isRTL ? 'rtl' : 'ltr'} className="@container w-full max-w-4xl mx-auto animate-fade-in">
      <form
        onSubmit={handleSubmit}
        className="theme-bg-surface rounded-3xl p-6 sm:p-8 border-0 shadow-xs space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-2">
          <div>
            <h2 className="text-base sm:text-lg font-bold theme-text-primary tracking-tight">
              {isEditing
                ? t('quick.editTitle', 'Edit Student Profile')
                : t('quick.title', 'Quick Admission')}
            </h2>
            <p className="text-xs theme-text-secondary mt-0.5">
              {isEditing
                ? t('quick.editSubtitle', 'Update student academic and contact details')
                : t('quick.subtitle', 'Fast-track student enrollment with auto-saved drafts')}
            </p>
          </div>
          {!isEditing && <AutoSaveBadge status={autoSaveStatus} lastSavedAt={lastSavedAt} />}
        </div>

        <div className="grid grid-cols-1 @[480px]:grid-cols-2 @[760px]:grid-cols-3 gap-5">
          <div className="@[480px]:col-span-2 @[760px]:col-span-1">
            <CustomInput
              id="quick_adm_name"
              name="name"
              label={t('quick.studentName', 'Student Name')}
              required={true}
              multiLanguage={true}
              placeholder={t('quick.studentNamePlaceholder', 'e.g. Abdullah Ibn Omar')}
              value={formData.name}
              onChange={(val: any) => handleFieldChange('name', val)}
              autoFocus={true}
            />
          </div>

          <CustomInput
            id="quick_adm_email"
            name="email"
            type="email"
            label={t('quick.studentEmail', 'Student Email')}
            placeholder={t('step1.studentEmailPlaceholder', 'student@example.com')}
            value={formData.email || ''}
            onChange={(val: any) => handleFieldChange('email', val)}
          />

          <CustomInput
            id="quick_adm_phone"
            name="guardian_phone"
            label={t('quick.guardianPhone', 'Emergency Number')}
            type="phone"
            placeholder="01XXXXXXXXX"
            value={formData.guardian_phone}
            onChange={(val: any) => handleFieldChange('guardian_phone', val)}
          />

          <ReusableCalendar
            id="quick_adm_date"
            name="admission_date"
            label={t('quick.admissionDate', 'Admission Date')}
            required={true}
            selectedDate={formData.admission_date}
            onSelectDate={(dateStr: string) => handleFieldChange('admission_date', dateStr)}
            size="md"
          />

          {departmentOptions.length > 0 && (
            <CustomSelect
              label={t('quick.department', 'Department')}
              placeholder={t('quick.departmentPlaceholder', 'Select Department...')}
              options={departmentOptions}
              value={formData.department}
              onChange={(val: any) => handleFieldChange('department', val)}
            />
          )}

          <CustomSelect
            label={t('quick.classLabel', 'Class')}
            placeholder={t('quick.classPlaceholder', 'Select Class...')}
            options={classOptions}
            value={formData.student_class}
            onChange={(val: any) => handleFieldChange('student_class', val)}
          />

          <CustomSelect
            label={t('quick.sectionLabel', 'Section')}
            placeholder={t('quick.sectionPlaceholder', 'Select Section...')}
            options={sectionOptions}
            value={formData.student_section}
            onChange={(val: any) => handleFieldChange('student_section', val)}
            actionLabel={t('quick.addSection', '+ Add Section')}
            onActionClick={() =>
              navigate('/academy/classes-sections?tab=sections&drawer=section&mode=add')
            }
          />
        </div>

        <div className="flex items-center justify-between gap-3 pt-4">
          <CustomButton type="button" variant="secondary" onClick={handleBack}>
            {t('common.cancel', 'Cancel')}
          </CustomButton>
          <CustomButton
            type="submit"
            variant="primary"
            loading={isSubmitting}
            loadingText={
              isEditing
                ? t('quick.updatingProfile', 'Updating Profile...')
                : t('quick.completingAdmission', 'Completing Admission...')
            }
            icon={CheckCircleIcon}
          >
            {isEditing
              ? t('quick.updateProfile', 'Update Profile')
              : t('quick.saveAndReturn', 'Save & Return to Classroom')}
          </CustomButton>
        </div>
      </form>
    </div>
  );
}
