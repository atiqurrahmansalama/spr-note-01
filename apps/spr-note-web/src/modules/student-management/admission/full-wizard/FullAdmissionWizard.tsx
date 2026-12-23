import React, { useEffect, useMemo } from 'react';
import Stepper from '@/components/ui/Stepper';
import CustomButton from '@/components/ui/CustomButton';
import AutoSaveBadge from '@/components/ui/AutoSaveBadge';
import { CheckCircleIcon } from '@/components/ui/Icons';
import { useStudentAdmissionTranslation } from '../locales';
import { useFullAdmissionForm } from './hooks/useFullAdmissionForm';
import {
  Step1ProfileIdentity,
  Step2AcademicBackground,
  Step3GuardianAddress,
  Step4FeePlan,
  Step4VaultReview,
} from './components';
import type { FullAdmissionWizardProps } from './types';

export default function FullAdmissionWizard(props: FullAdmissionWizardProps) {
  const { onCancel } = props;
  const { t, isRTL } = useStudentAdmissionTranslation();

  const {
    currentStep,
    setCurrentStep,
    loading,
    sharedData,
    setSharedData,
    isEditing,
    studentType,
    handleStudentTypeChange,
    existingStudentQuery,
    setExistingStudentQuery,
    existingStudentResults,
    isSearchingExisting,
    selectedExistingStudent,
    handleSelectExistingStudent,
    handleClearExistingStudent,
    branchOptions,
    allowedDepartments,
    registrationNumberDisplay,
    setClasses,
    sessionOptions,
    academicYears,
    ongoingAdmissionYear,
    selectedAcademicYear,
    configuredPreviousClasses,
    effectivePolicy,
    identityDocType,
    handleIdentityTypeSwitch,
    handleIdentityNumberChange,
    photoInputRef,
    photoPreview,
    photoFileName,
    handlePhotoSelect,
    handlePhotoCropped,
    handleRemovePhoto,
    studentDocuments,
    setStudentDocuments,
    sameAddress,
    handleAddressClone,
    lookupLoading,
    lookupResults,
    handleAutoFillGuardian,
    handleChange,
    handleLocalizedChange,
    nextStep,
    prevStep,
    handleSubmit,
    validationIssues,
    submitAttempted,
    focusFieldKey,
    setFocusFieldKey,
    focusIssueField,
    autoSaveStatus,
    lastSavedAt,
    computedAge,
  } = useFullAdmissionForm(props);

  // Scroll & focus the exact offending field whenever user clicks Fix from Review step
  useEffect(() => {
    if (!focusFieldKey) return;
    const timer = window.setTimeout(() => {
      const enInput = document.getElementById(`adm-field-${focusFieldKey}-en`);
      const directEl = document.getElementById(`adm-field-${focusFieldKey}`);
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

  const steps = useMemo(
    () => [
      { id: 1, label: t('steps.profilePhoto', 'Identity & Campus') },
      { id: 2, label: t('steps.academic', 'Academic') },
      { id: 3, label: t('steps.guardianAddress', 'Guardian & Address') },
      { id: 4, label: t('steps.feePlan', 'Fee Plan & Billing') },
      { id: 5, label: t('steps.vaultReview', 'Vault & Review') },
    ],
    [t]
  );

  return (
    <div dir={isRTL ? 'rtl' : 'ltr'} className="@container w-full select-none space-y-5">
      {/* Top Progress Header Card */}
      <div className="theme-bg-surface rounded-3xl p-4 @[560px]:px-6 @[560px]:py-5 shadow-xs border-0 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          {registrationNumberDisplay ? (
            <span className="inline-flex items-center gap-2 text-xs font-bold">
              <span className="theme-text-secondary uppercase tracking-wider text-[11px]">
                {t('step2.registrationNumberLabel', 'Registration Number')}:
              </span>
              <span className="font-mono theme-accent">{registrationNumberDisplay}</span>
            </span>
          ) : (
            <div />
          )}

          <div className="ms-auto">
            <AutoSaveBadge
              status={autoSaveStatus}
              lastSavedAt={lastSavedAt}
              size="sm"
              variant="badge"
            />
          </div>
        </div>

        <Stepper
          steps={steps}
          currentStep={currentStep}
          onStepClick={(stepNum: number) => setCurrentStep(stepNum)}
          clickable={true}
          allowFutureClick={true}
          showStepNumbers={true}
          size="md"
        />
      </div>

      {/* Active Step Body */}
      <div className="w-full">
        {currentStep === 1 && (
          <Step1ProfileIdentity
            sharedData={sharedData}
            isEditing={isEditing}
            studentType={studentType}
            onStudentTypeChange={handleStudentTypeChange}
            existingStudentQuery={existingStudentQuery}
            onExistingQueryChange={setExistingStudentQuery}
            existingStudentResults={existingStudentResults}
            isSearchingExisting={isSearchingExisting}
            selectedExistingStudent={selectedExistingStudent}
            onSelectExistingStudent={handleSelectExistingStudent}
            onClearExistingStudent={handleClearExistingStudent}
            effectivePolicy={effectivePolicy}
            branchOptions={branchOptions}
            identityDocType={identityDocType}
            onIdentityTypeSwitch={handleIdentityTypeSwitch}
            onIdentityNumberChange={handleIdentityNumberChange}
            photoInputRef={photoInputRef}
            photoPreview={photoPreview}
            photoFileName={photoFileName}
            onPhotoSelect={handlePhotoSelect}
            onPhotoCropped={handlePhotoCropped}
            onRemovePhoto={handleRemovePhoto}
            computedAge={computedAge}
            onChange={handleChange}
            onLocalizedChange={handleLocalizedChange}
          />
        )}

        {currentStep === 2 && (
          <Step2AcademicBackground
            sharedData={sharedData}
            setSharedData={setSharedData}
            studentType={studentType}
            sessionOptions={sessionOptions}
            academicYears={academicYears}
            ongoingAdmissionYear={ongoingAdmissionYear}
            selectedAcademicYear={selectedAcademicYear}
            configuredPreviousClasses={configuredPreviousClasses}
            allowedDepartments={allowedDepartments}
            onClassesLoaded={(loaded) => setClasses(loaded)}
            onChange={handleChange}
            onLocalizedChange={handleLocalizedChange}
          />
        )}

        {currentStep === 3 && (
          <Step3GuardianAddress
            sharedData={sharedData}
            setSharedData={setSharedData}
            effectivePolicy={effectivePolicy}
            lookupLoading={lookupLoading}
            lookupResults={lookupResults}
            onAutoFillGuardian={handleAutoFillGuardian}
            sameAddress={sameAddress}
            onAddressClone={handleAddressClone}
            onChange={handleChange}
            onLocalizedChange={handleLocalizedChange}
          />
        )}

        {currentStep === 4 && (
          <Step4FeePlan
            sharedData={sharedData}
            setSharedData={setSharedData}
            isPublicOnlineMode={props.isPublicOnlineMode}
          />
        )}

        {currentStep === 5 && (
          <Step4VaultReview
            sharedData={sharedData}
            branchOptions={branchOptions}
            identityDocType={identityDocType}
            studentDocuments={studentDocuments}
            onDocumentsChange={setStudentDocuments}
            sameAddress={sameAddress}
            photoPreview={photoPreview}
            registrationNumberDisplay={registrationNumberDisplay}
            validationIssues={validationIssues}
            submitAttempted={submitAttempted}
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
              onClick={prevStep}
              disabled={loading}
            >
              {t('common.back', 'Back')}
            </CustomButton>
          ) : onCancel ? (
            <CustomButton
              type="button"
              variant="secondary"
              onClick={onCancel}
              disabled={loading}
            >
              {t('common.cancel', 'Cancel')}
            </CustomButton>
          ) : null}
        </div>

        <div className="ms-auto">
          {currentStep < 5 ? (
            <CustomButton type="button" variant="primary" onClick={nextStep}>
              {t('common.next', 'Next')}
            </CustomButton>
          ) : (
            <CustomButton
              type="button"
              variant="primary"
              onClick={handleSubmit}
              loading={loading}
              loadingText={
                isEditing
                  ? t('actions.updatingProfile', 'Updating Profile...')
                  : t('actions.enrollingStudent', 'Enrolling Student...')
              }
              icon={CheckCircleIcon}
            >
              {isEditing
                ? t('actions.saveChanges', 'Save Changes & Update Profile')
                : t('actions.confirmAdmission', 'Confirm & Complete Admission')}
            </CustomButton>
          )}
        </div>
      </div>
    </div>
  );
}
