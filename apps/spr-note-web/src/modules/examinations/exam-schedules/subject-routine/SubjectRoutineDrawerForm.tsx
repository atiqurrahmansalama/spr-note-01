import React from 'react';
import CustomButton from '../../../../components/ui/CustomButton';
import { DrawerContainer, DrawerFooter } from '../../../../components/layout';
import { AcademicCapIcon, CheckIcon } from '../../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../../locales';
import useSubjectRoutineForm from './hooks/useSubjectRoutineForm';
import { SubjectRoutineDrawerFormProps } from './types';

import SubjectAcademicScopeSection from './components/SubjectAcademicScopeSection';
import SubjectCurriculumSection from './components/SubjectCurriculumSection';
import SubjectScheduleTimingSection from './components/SubjectScheduleTimingSection';
import SubjectEvaluationSection from './components/SubjectEvaluationSection';

/**
 * SubjectRoutineDrawerForm
 * Borderless soft-surface Right Sidebar Drawer Form for Creating and Editing Exam Subject Routines.
 * Follows Rules 5, 14, and 17: zero double-padding, @container grids, DrawerSection reuse,
 * live auto-save badge, and theme-token surface layering.
 */
export default function SubjectRoutineDrawerForm({
  mode = 'add',
  initialData = null,
  activeExam = null,
  allAvailableClasses = [],
  availableCurriculumBooks = [],
  examShifts = [],
  designatedExamDays = [],
  onSave,
  onCancel,
}: SubjectRoutineDrawerFormProps) {
  const { t } = useExamSchedulesTranslation();

  const {
    isEditMode,
    isBreakdownEnabledOnExam,
    isPreviousExamsEnabledOnExam,
    defaultPreviousExamsList,
    breakdownEnabled,
    formData,
    setFormData,
    autoSaveStatus,
    lastSavedAt,
    classMatchingBooks,
    bookOptions,
    departmentSchedule,
    dateOptions,
    shiftOptions,
    componentsTotalMarks,
    isMarksSumBalanced,
    handleDepartmentChange,
    handleClassChange,
    handleSectionChange,
    handleBookChange,
    handleShiftChange,
    handleToggleBreakdown,
    handleAddComponent,
    handleRemoveComponent,
    handleUpdateComponent,
    handleAutoBalance,
    handleTogglePreviousExams,
    handleUpdatePreviousExamWeight,
    handleSubmit,
  } = useSubjectRoutineForm({
    mode,
    initialData,
    activeExam,
    allAvailableClasses,
    availableCurriculumBooks,
    examShifts,
    designatedExamDays,
    onSave,
  });

  const examNameLabel =
    typeof activeExam?.name === 'string'
      ? activeExam.name
      : activeExam?.name?.en || '';

  return (
    <DrawerContainer padding="none" spacing="none">
      <form onSubmit={handleSubmit} className="@container space-y-6 pt-1 pb-2 text-start">
        {/* Borderless Context Header Card */}
        <div className="p-4 rounded-3xl theme-bg-surface border-0 shadow-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-2xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0">
              <AcademicCapIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold theme-text-primary truncate">
                {isEditMode
                  ? formData.subjectName || t('editRoutineRow', 'Edit Subject Routine')
                  : t('addSubjectRoutine', 'Add Subject Routine')}
              </div>
              <div className="text-[11px] theme-text-secondary truncate">
                {examNameLabel
                  ? `${examNameLabel}${activeExam?.academicYearName ? ` · ${activeExam.academicYearName}` : ''}`
                  : t('tabRoutine', 'Subject Routine')}
              </div>
            </div>
          </div>

          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold theme-bg-accent-soft theme-accent shrink-0">
            {isEditMode ? t('editExamination', 'Edit') : t('routineUnscheduledScheduleBtn', 'New')}
          </span>
        </div>

        {/* Section 1: Academic Scope, Hall & Invigilation */}
        <SubjectAcademicScopeSection
          formData={formData}
          setFormData={setFormData}
          allAvailableClasses={allAvailableClasses}
          handleDepartmentChange={handleDepartmentChange}
          handleClassChange={handleClassChange}
          handleSectionChange={handleSectionChange}
        />

        {/* Section 2: Subject & Curriculum Book */}
        <SubjectCurriculumSection
          formData={formData}
          setFormData={setFormData}
          bookOptions={bookOptions}
          classMatchingBooks={classMatchingBooks}
          handleBookChange={handleBookChange}
        />

        {/* Section 3: Schedule & Shift Timing */}
        <SubjectScheduleTimingSection
          formData={formData}
          setFormData={setFormData}
          departmentSchedule={departmentSchedule}
          dateOptions={dateOptions}
          shiftOptions={shiftOptions}
          handleShiftChange={handleShiftChange}
        />

        {/* Section 4: Marks Breakdown & Previous Exams Merger */}
        <SubjectEvaluationSection
          formData={formData}
          setFormData={setFormData}
          isBreakdownEnabledOnExam={isBreakdownEnabledOnExam}
          isPreviousExamsEnabledOnExam={isPreviousExamsEnabledOnExam}
          breakdownEnabled={breakdownEnabled}
          componentsTotalMarks={componentsTotalMarks}
          isMarksSumBalanced={isMarksSumBalanced}
          defaultPreviousExamsList={defaultPreviousExamsList}
          handleToggleBreakdown={handleToggleBreakdown}
          handleAddComponent={handleAddComponent}
          handleRemoveComponent={handleRemoveComponent}
          handleUpdateComponent={handleUpdateComponent}
          handleAutoBalance={handleAutoBalance}
          handleTogglePreviousExams={handleTogglePreviousExams}
          handleUpdatePreviousExamWeight={handleUpdatePreviousExamWeight}
        />

        {/* Borderless Drawer Footer */}
        <DrawerFooter
          autoSaveStatus={autoSaveStatus}
          lastSavedAt={lastSavedAt}
          showAutoSave={Boolean(lastSavedAt)}
          className="!mt-2 !pt-4 border-t-0"
        >
          <div className="flex items-center justify-between gap-3 w-full">
            <CustomButton type="button" variant="card" size="md" onClick={onCancel}>
              {t('examFormCancel', 'Cancel')}
            </CustomButton>
            <CustomButton
              type="submit"
              variant="primary"
              size="md"
              icon={CheckIcon}
              disabled={isBreakdownEnabledOnExam && breakdownEnabled && !isMarksSumBalanced}
            >
              {isEditMode
                ? t('editRoutineRow', 'Update Subject Routine')
                : t('addSubjectRoutine', 'Create Subject Routine')}
            </CustomButton>
          </div>
        </DrawerFooter>
      </form>
    </DrawerContainer>
  );
}
