import React, { useState } from 'react';
import CustomButton from '../../../../components/ui/CustomButton';
import Modal from '../../../../components/ui/Modal';
import { DrawerContainer, DrawerFooter } from '../../../../components/layout';
import Stepper from '../../../../components/ui/Stepper';
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  HistoryIcon,
  TrashIcon,
} from '../../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../../locales';
import useExamFormState from './hooks/useExamFormState';
import ExamGeneralScheduleSection from './components/ExamGeneralScheduleSection';
import ExamClassesSection from './components/ExamClassesSection';
import ExamEvaluationSection from './components/ExamEvaluationSection';
import { ExamFormDrawerProps } from './types';

/**
 * ExamFormDrawer
 * Complete enterprise wizard drawer for creating and editing examination sessions.
 * Includes live schedule intelligence, weekend-aware day mapping, proportional marks
 * scaling, CA + prior-exam weight balancing, full validation with auto-step navigation,
 * draft recovery, and complete 4-language (en, bn, ar, ur) RTL support.
 */
export default function ExamFormDrawer({
  exam = null,
  tenantId = 'default',
  academicYears = [],
  academicYearOptions = [],
  departmentOptions = [],
  gradingSystemOptions = [],
  classOptions = [],
  onSaveSuccess,
  onCancel,
}: ExamFormDrawerProps) {
  const { t } = useExamSchedulesTranslation();

  const form = useExamFormState({
    exam,
    tenantId,
    academicYears,
    academicYearOptions,
    departmentOptions,
    gradingSystemOptions,
    classOptions,
    onSaveSuccess,
  });

  const [isCancelConfirmOpen, setIsCancelConfirmOpen] = useState(false);

  const step1HasError = Boolean(
    form.validationErrors?.name ||
      form.validationErrors?.code ||
      form.validationErrors?.academicYearId ||
      form.validationErrors?.prepDate ||
      form.validationErrors?.startDate ||
      form.validationErrors?.shifts
  );
  const step2HasError = Boolean(
    form.validationErrors?.targetClassIds ||
      (form.validationErrors?.departmentScheduleErrors &&
        Object.keys(form.validationErrors.departmentScheduleErrors).length > 0)
  );
  const step3HasError = Boolean(
    form.validationErrors?.components ||
      form.validationErrors?.previousExams ||
      form.validationErrors?.weightage
  );

  const handleCancelClick = () => {
    if (form.hasUnsavedDraft) {
      setIsCancelConfirmOpen(true);
      return;
    }
    onCancel?.();
  };

  const steps = [
    {
      id: 1,
      label: t('examFormStepSchedule', 'Schedule'),
      description: t('examFormStepScheduleDesc', 'Session & Dates'),
      hasError: step1HasError,
    },
    {
      id: 2,
      label: t('examFormStepClasses', 'Classes'),
      description: t('examFormStepClassesDesc', 'Departments & Scope'),
      hasError: step2HasError,
    },
    {
      id: 3,
      label: t('examFormStepEvaluation', 'Evaluation'),
      description: t('examFormStepEvaluationDesc', 'Marks & Rules'),
      hasError: step3HasError,
    },
  ];

  return (
    <DrawerContainer padding="none" spacing="none">
      <form
        onSubmit={form.handleSubmit}
        className="@container flex flex-col gap-5 pt-1 pb-2 text-start"
      >
        {/* Top Stepper Progress Surface */}
        <div className="w-full rounded-3xl theme-bg-surface border-0 px-3 py-3 shadow-xs">
          <Stepper
            steps={steps}
            currentStep={form.step}
            onStepClick={(stepNum: number) => form.setStep(stepNum)}
            clickable={true}
            allowFutureClick={true}
            size="sm"
          />
        </div>

        {/* Live Draft Recovery Banner */}
        {form.isDraftRestored && (
          <div className="p-3.5 rounded-2xl bg-[var(--accent-main)]/12 dark:bg-[var(--accent-main)]/20 border-0 flex flex-wrap items-center justify-between gap-3 animate-fade-in">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <div className="w-8 h-8 rounded-xl theme-bg-surface flex items-center justify-center shrink-0">
                <HistoryIcon className="w-4 h-4 theme-accent" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold theme-text-primary">
                  {t('examFormDraftRestored', 'Unsaved draft restored')}
                </div>
                <p className="text-[11px] theme-text-secondary leading-snug">
                  {t(
                    'examFormDraftRestoredSub',
                    'Continue where you left off or discard to start fresh.'
                  )}
                </p>
              </div>
            </div>
            <CustomButton
              type="button"
              variant="surface"
              size="xs"
              icon={TrashIcon}
              onClick={form.handleDiscardDraft}
              className="border-0 ring-0 theme-bg-surface shrink-0"
            >
              {t('examFormDiscardDraft', 'Discard Draft')}
            </CustomButton>
          </div>
        )}

        {/* STEP 1: Examination Information & Schedule */}
        {form.step === 1 && (
          <ExamGeneralScheduleSection
            name={form.name}
            onNameChange={form.setName}
            code={form.code}
            onCodeChange={form.setCode}
            onAutoGenerateCode={form.handleAutoGenerateCode}
            academicYearOptions={academicYearOptions}
            academicYearId={form.academicYearId}
            onAcademicYearChange={form.setAcademicYearId}
            semesterOptions={form.semesterOptions}
            semesterId={form.semesterId}
            onSemesterChange={form.handleSemesterChange}
            gradingSystemOptions={gradingSystemOptions}
            gradingSystemId={form.gradingSystemId}
            onGradingSystemChange={form.setGradingSystemId}
            startDate={form.startDate}
            endDate={form.endDate}
            onExamDateRangeSelect={(start: string, end: string) => {
              form.setStartDate(start);
              form.setEndDate(end);
            }}
            prepStartDate={form.prepStartDate}
            prepEndDate={form.prepEndDate}
            onPrepDateRangeSelect={(start: string, end: string) => {
              form.setPrepStartDate(start);
              form.setPrepEndDate(end);
            }}
            weekendDayIndexes={form.weekendDayIndexes}
            shifts={form.shifts}
            onAddShift={form.handleAddShift}
            onRemoveShift={form.handleRemoveShift}
            onShiftChange={form.handleShiftChange}
            scheduleDays={form.scheduleDays}
            onScheduleDaysChange={form.setScheduleDays}
            description={form.description}
            onDescriptionChange={form.setDescription}
            errors={form.validationErrors}
          />
        )}

        {/* STEP 2: Target Faculty, Classes & Department Date Windows */}
        {form.step === 2 && (
          <ExamClassesSection
            departmentOptions={departmentOptions}
            departmentId={form.departmentId}
            onDepartmentChange={form.handleDepartmentChange}
            visibleClasses={form.visibleClasses}
            targetClassIds={form.targetClassIds}
            onClassToggle={form.handleClassToggle}
            onSelectAllClasses={form.handleSelectAllClasses}
            isMultiDepartmentSchedule={form.isMultiDepartmentSchedule}
            onMultiDepartmentScheduleToggle={form.setIsMultiDepartmentSchedule}
            departmentSchedules={form.departmentSchedules}
            onDepartmentScheduleToggleEnabled={form.handleToggleDepartmentScheduleEnabled}
            onDepartmentScheduleChange={form.handleUpdateDepartmentSchedule}
            onDepartmentAddShift={form.handleDepartmentAddShift}
            onDepartmentRemoveShift={form.handleDepartmentRemoveShift}
            onDepartmentShiftChange={form.handleDepartmentShiftChange}
            onDepartmentReset={form.handleResetDepartmentSchedule}
            weekendDayIndexes={form.weekendDayIndexes}
            globalStartDate={form.startDate}
            globalEndDate={form.endDate}
            globalPrepStartDate={form.prepStartDate}
            globalPrepEndDate={form.prepEndDate}
            globalShifts={form.shifts}
            errorMessage={form.validationErrors?.targetClassIds}
            departmentScheduleErrors={form.validationErrors?.departmentScheduleErrors}
          />
        )}

        {/* STEP 3: Evaluation Policy & Merit Rules */}
        {form.step === 3 && (
          <ExamEvaluationSection
            breakdownEnabled={form.breakdownEnabled}
            onBreakdownEnabledChange={form.setBreakdownEnabled}
            targetFullMarks={form.targetFullMarks}
            onTargetFullMarksChange={form.handleTargetFullMarksChange}
            components={form.defaultComponents}
            onAddComponent={form.handleAddComponent}
            onRemoveComponent={form.handleRemoveComponent}
            onUpdateComponent={form.handleUpdateComponent}
            onAutoScaleComponents={form.handleAutoScaleComponents}
            onApplyBreakdownPreset={form.handleApplyBreakdownPreset}
            caEnabled={form.caEnabled}
            onCaEnabledChange={form.setCaEnabled}
            dailyEnabled={form.dailyEnabled}
            onDailyEnabledChange={form.setDailyEnabled}
            attendanceEnabled={form.attendanceEnabled}
            onAttendanceEnabledChange={form.setAttendanceEnabled}
            examWeightageEnabled={form.examWeightageEnabled}
            onExamWeightageEnabledChange={form.setExamWeightageEnabled}
            dailyClassroomPct={form.dailyClassroomPct}
            attendancePct={form.attendancePct}
            examPct={form.examPct}
            onCaChange={form.handleCaChange}
            onAutoBalanceCa={form.handleAutoBalanceCa}
            previousExamsEnabled={form.previousExamsEnabled}
            onPreviousExamsEnabledChange={form.setPreviousExamsEnabled}
            previousExams={form.previousExams}
            onAddPreviousExam={form.handleAddPreviousExam}
            onRemovePreviousExam={form.handleRemovePreviousExam}
            onUpdatePreviousExam={form.handleUpdatePreviousExam}
            otherExamsOptions={form.otherExamsOptions}
            rankingScope={form.rankingScope}
            onRankingScopeChange={form.setRankingScope}
            failSubjectRule={form.failSubjectRule}
            onFailSubjectRuleChange={form.setFailSubjectRule}
            reviewSummary={form.reviewSummary}
            errors={form.validationErrors}
          />
        )}

        {/* Borderless Drawer Footer Actions with live Auto-Save indicator */}
        <DrawerFooter
          autoSaveStatus={form.autoSaveStatus}
          lastSavedAt={form.lastSavedAt}
          showAutoSave={form.autoSaveStatus !== 'idle'}
          className="!mt-2 !pt-4 border-t-0"
        >
          <div className="flex items-center justify-between gap-3 w-full">
            <div>
              {form.step > 1 ? (
                <CustomButton
                  type="button"
                  variant="card"
                  size="md"
                  onClick={() => form.setStep((s) => Math.max(1, s - 1))}
                  icon={ChevronLeftIcon}
                >
                  {t('examFormBack', 'Back')}
                </CustomButton>
              ) : (
                <CustomButton
                  type="button"
                  variant="card"
                  size="md"
                  onClick={handleCancelClick}
                >
                  {t('examFormCancel', 'Cancel')}
                </CustomButton>
              )}
            </div>

            <div className="flex items-center gap-2 ms-auto">
              {form.step < 3 ? (
                <CustomButton
                  type="button"
                  variant="primary"
                  size="md"
                  onClick={() => form.setStep((s) => Math.min(3, s + 1))}
                  iconRight={ChevronRightIcon}
                >
                  {t('examFormNext', 'Next')}
                </CustomButton>
              ) : (
                <CustomButton
                  type="submit"
                  variant="primary"
                  size="md"
                  loading={form.saving}
                  loadingText={t('examFormSaving', 'Saving...')}
                  icon={CheckIcon}
                >
                  {exam
                    ? t('examFormUpdateSubmit', 'Update Examination')
                    : t('examFormCreateSubmit', 'Create Examination')}
                </CustomButton>
              )}
            </div>
          </div>
        </DrawerFooter>
      </form>

      {/* Cancel with Unsaved Draft Confirmation */}
      <Modal
        isOpen={isCancelConfirmOpen}
        onClose={() => setIsCancelConfirmOpen(false)}
        title={t('examFormCancelDraftTitle', 'Unsaved Draft Changes')}
        subtitle={t(
          'examFormCancelDraftDesc',
          'You have unsaved changes saved locally as a draft. Would you like to keep the draft for later or discard it?'
        )}
        icon={HistoryIcon}
        size="sm"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <CustomButton
              type="button"
              variant="danger-soft"
              size="sm"
              icon={TrashIcon}
              onClick={() => {
                form.handleDiscardDraft();
                setIsCancelConfirmOpen(false);
                onCancel?.();
              }}
            >
              {t('examFormDiscardAndCloseBtn', 'Discard & Close')}
            </CustomButton>
            <CustomButton
              type="button"
              variant="primary"
              size="sm"
              icon={CheckIcon}
              onClick={() => {
                setIsCancelConfirmOpen(false);
                onCancel?.();
              }}
            >
              {t('examFormKeepDraftBtn', 'Keep Draft')}
            </CustomButton>
          </div>
        }
      >
        <p className="text-xs theme-text-secondary leading-relaxed">
          {t(
            'examFormCancelDraftDesc',
            'You have unsaved changes saved locally as a draft. Would you like to keep the draft for later or discard it?'
          )}
        </p>
      </Modal>
    </DrawerContainer>
  );
}
