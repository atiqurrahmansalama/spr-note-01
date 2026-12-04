import React, { useMemo } from 'react';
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
    handlePhotoSelect,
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
    autoSaveStatus,
    lastSavedAt,
    computedAge,
  } = useFullAdmissionForm(props);

  const steps = useMemo(
    () => [
      { id: 1, label: t('steps.profilePhoto', 'Profile & Photo') },
      { id: 2, label: t('steps.academic', 'Academic') },
      { id: 3, label: t('steps.guardianAddress', 'Guardian & Address') },
      { id: 4, label: t('steps.vaultReview', 'Vault & Review') },
    ],
    [t]
  );

  return (
    <div dir={isRTL ? 'rtl' : 'ltr'} className="@container w-full select-none space-y-6">
      {/* Modern Minimal Stepper Progress Bar */}
      <div className="pb-1">
        <Stepper
          steps={steps}
          currentStep={currentStep}
          onStepClick={(stepNum: number) => {
            if (stepNum < currentStep) {
              setCurrentStep(stepNum);
            }
          }}
          clickable={true}
          size="md"
        />
      </div>

      {/* Step Body */}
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
            onPhotoSelect={handlePhotoSelect}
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
          <Step4VaultReview
            sharedData={sharedData}
            branchOptions={branchOptions}
            identityDocType={identityDocType}
            studentDocuments={studentDocuments}
            onDocumentsChange={setStudentDocuments}
            sameAddress={sameAddress}
            onJumpToStep={(step) => setCurrentStep(step)}
          />
        )}
      </div>

      {/* Navigation Wizard Actions Footer */}
      <div className="flex items-center justify-between pt-4 gap-3 flex-wrap">
        <div className="flex items-center gap-3">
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
          ) : (
            <div />
          )}

          <AutoSaveBadge
            status={autoSaveStatus}
            lastSavedAt={lastSavedAt}
            size="sm"
            variant="badge"
          />
        </div>

        <div>
          {currentStep < 4 ? (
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
