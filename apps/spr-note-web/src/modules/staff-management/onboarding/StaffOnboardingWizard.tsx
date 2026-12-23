import React, { useEffect } from 'react';
import Stepper from '@/components/ui/Stepper';
import CustomButton from '@/components/ui/CustomButton';
import AutoSaveBadge from '@/components/ui/AutoSaveBadge';
import { CheckCircleIcon } from '@/components/ui/Icons';
import { useStaffTranslation } from '../locales';
import { useStaffOnboardingForm } from './hooks/useStaffOnboardingForm';
import {
  StaffOnboardingStepProfile,
  StaffOnboardingStepRole,
  StaffOnboardingStepAddress,
  StaffOnboardingStepPayroll,
  StaffOnboardingStepReview,
} from './components';
import type { StaffOnboardingPayload } from '../types';

interface StaffOnboardingWizardProps {
  initialData?: Partial<StaffOnboardingPayload> | Record<string, any>;
  tokenMeta?: any;
  isPublic?: boolean;
  onCompleted?: (result: any) => void;
  onCancel?: () => void;
  onFormDataChange?: (data: StaffOnboardingPayload) => void;
}

export function StaffOnboardingWizard({
  initialData = {},
  tokenMeta = null,
  isPublic = false,
  onCompleted,
  onCancel,
  onFormDataChange,
}: StaffOnboardingWizardProps) {
  const { t, isRTL } = useStaffTranslation();

  const {
    wizardSteps,
    currentStep,
    setCurrentStep,
    ranksList,
    departmentsList,
    formData,
    errors,
    isSubmitting,
    isEditing,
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
    handleNextStep,
    handlePrevStep,
    handleSubmit,
    showPayroll,
    validationIssues,
    submitAttempted,
    focusFieldKey,
    setFocusFieldKey,
    focusIssueField,
    autoSaveStatus,
    lastSavedAt,
  } = useStaffOnboardingForm({
    initialData,
    tokenMeta,
    isPublic,
    onCompleted,
    onFormDataChange,
  });

  // Scroll & focus the exact offending input whenever user clicks Fix from Review step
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
  }, [currentStep, focusFieldKey, setFocusFieldKey]);

  const idLabel = formData.edit_application_id
    ? t('applicationRef', 'Application Ref')
    : t('employeeIdLabel', 'Employee ID');

  const submitLabel = isEditing
    ? t('updateOnboardingSubmit', 'Save & Update Profile')
    : t('submitOnboarding', 'Complete Onboarding');

  return (
    <div dir={isRTL ? 'rtl' : 'ltr'} className="@container w-full select-none space-y-5">
      {/* Top Progress Header Card */}
      <div className="theme-bg-surface rounded-3xl p-4 @[560px]:px-6 @[560px]:py-5 shadow-xs border-0 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          {employeeIdDisplay && !isPublic ? (
            <span className="inline-flex items-center gap-2 text-xs font-bold">
              <span className="theme-text-secondary uppercase tracking-wider text-[11px]">
                {idLabel}:
              </span>
              <span className="font-mono theme-accent">{employeeIdDisplay}</span>
            </span>
          ) : (
            <div />
          )}

          {!isPublic && (
            <div className="ms-auto">
              <AutoSaveBadge
                status={autoSaveStatus}
                lastSavedAt={lastSavedAt}
                size="sm"
                variant="badge"
              />
            </div>
          )}
        </div>

        <Stepper
          steps={wizardSteps}
          currentStep={currentStep}
          onStepClick={(step: number) => setCurrentStep(step)}
          clickable={true}
          allowFutureClick={true}
          showStepNumbers={true}
          size="md"
        />
      </div>

      {/* Active Step Body (Clean 5-Step Separation; 4 Steps when payroll hidden) */}
      <div className="w-full">
        {currentStep === 1 && (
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

        {currentStep === 2 && (
          <StaffOnboardingStepRole
            formData={formData}
            ranksList={ranksList}
            departmentsList={departmentsList}
            errors={errors}
            onChange={handleChange}
            tokenMeta={tokenMeta}
          />
        )}

        {currentStep === 3 && (
          <StaffOnboardingStepAddress
            formData={formData}
            sameAsPresent={sameAsPresent}
            errors={errors}
            onSameAsPresentChange={setSameAsPresent}
            onChange={handleChange}
          />
        )}

        {showPayroll && currentStep === 4 && (
          <StaffOnboardingStepPayroll
            formData={formData}
            isPublic={isPublic}
            errors={errors}
            onChange={handleChange}
          />
        )}

        {currentStep === (showPayroll ? 5 : 4) && (
          <StaffOnboardingStepReview
            formData={formData}
            departmentsList={departmentsList}
            sameAsPresent={sameAsPresent}
            showPayroll={showPayroll}
            isPublic={isPublic}
            employeeIdDisplay={employeeIdDisplay}
            validationIssues={validationIssues}
            submitAttempted={submitAttempted}
            onChange={handleChange}
            onJumpToStep={(step) => setCurrentStep(step)}
            onFixIssue={focusIssueField}
          />
        )}
      </div>

      {/* Bottom Wizard Footer Actions (Clean unboxed layout without background card) */}
      <div className="pt-1 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          {currentStep > 1 ? (
            <CustomButton
              type="button"
              variant="secondary"
              onClick={handlePrevStep}
              disabled={isSubmitting}
            >
              {t('previous', 'Previous')}
            </CustomButton>
          ) : onCancel ? (
            <CustomButton
              type="button"
              variant="secondary"
              onClick={onCancel}
              disabled={isSubmitting}
            >
              {t('cancel', 'Cancel')}
            </CustomButton>
          ) : null}
        </div>

        <div className="flex items-center gap-2.5 ms-auto">
          {currentStep < wizardSteps.length ? (
            <CustomButton type="button" variant="primary" onClick={handleNextStep}>
              {t('next', 'Next')}
            </CustomButton>
          ) : (
            <CustomButton
              type="button"
              variant="primary"
              icon={CheckCircleIcon}
              loading={isSubmitting}
              onClick={handleSubmit}
            >
              {submitLabel}
            </CustomButton>
          )}
        </div>
      </div>
    </div>
  );
}

export default StaffOnboardingWizard;
