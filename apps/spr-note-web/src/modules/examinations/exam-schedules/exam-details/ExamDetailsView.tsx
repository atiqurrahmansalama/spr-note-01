import React, { useState, useMemo } from 'react';
import { PageContainer } from '../../../../components/layout';
import PageHeader from '../../../../components/ui/PageHeader';
import CustomButton from '../../../../components/ui/CustomButton';
import CustomSelect from '../../../../components/ui/CustomSelect';
import FilterBox, { FILTER_GRID_COMPACT_CLASS } from '../../../../components/ui/FilterBox';
import EmptyState from '../../../../components/ui/EmptyState';
import DeleteImpactModal from '../../../../components/common/DeleteImpactModal';
import ExamFormDrawer from './ExamFormDrawer';
import ExamSessionCard from './components/ExamSessionCard';
import {
  CalendarIcon,
  PlusIcon,
} from '../../../../components/ui/Icons';
import { useToast } from '../../../../context/ToastContext';
import { useRightSidebar, useDrawerRegistration } from '../../../../context/RightSidebarContext';
import { useTranslation } from '@/i18n';
import { getLocalizedValue } from '@/i18n/localizedEntity';
import { examStore } from '@/stores/examStore';
import useExamData from '../../hooks/useExamData';
import { useExamSchedulesTranslation } from '../../locales';
import { Exam, ExamDetailsViewProps, SelectOption } from './types';

/**
 * ExamDetailsView
 * Enterprise management workspace for examination sessions,
 * policy parameters, and multi-tier lifecycle statuses.
 * Directs detailed routine schedule operations to the Subject Routine Matrix workspace.
 */
export default function ExamDetailsView({
  isEmbedded = false,
  hideHeader = false,
  onNavigateToMatrix,
  onNavigateToMarkEntry,
  onNavigateToTabulation,
}: ExamDetailsViewProps) {
  const { language } = useTranslation();
  const { t } = useExamSchedulesTranslation();
  const { showToast } = useToast();
  const { openDrawer, closeDrawer } = useRightSidebar();
  const {
    tenantId,
    exams,
    gradingSystemOptions,
    examSubjects,
    academicYears,
    academicYearOptions,
    departmentOptions,
    classOptions,
    refreshExamData,
  } = useExamData();

  const statusOptions = useMemo<SelectOption[]>(
    () => [
      { value: 'ALL', label: t('allStatuses', 'All Statuses') },
      { value: 'DRAFT', label: t('statusDraft', 'Draft Setup') },
      { value: 'MARK_ENTRY', label: t('statusMarkEntry', 'Mark Entry Open') },
      { value: 'FIRST_PUBLISHED', label: t('statusFirstPublished', '1st Published (Review Window)') },
      { value: 'UNDER_REVIEW', label: t('statusUnderReview', 'Under Review') },
      { value: 'FINAL_PUBLISHED', label: t('statusFinalPublished', 'Final Published & Certified') },
    ],
    [t]
  );

  const getExamTitle = (name: any) => {
    if (!name) return 'Examination';
    if (typeof name === 'string') return name;
    return getLocalizedValue(name, language as any) || 'Examination';
  };

  // Filters State (Search bar intentionally removed — use Global Search Ctrl+K)
  const [selectedYearFilter, setSelectedYearFilter] = useState<string>('');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('ALL');

  // Delete Impact Modal States
  const [examToDelete, setExamToDelete] = useState<Exam | null>(null);

  // Global Drawer Registration
  useDrawerRegistration(
    'exam_session',
    (params) => {
      const mode = params.get('mode') || 'add';
      const examId = params.get('id');
      const foundExam = examId ? exams.find((e: Exam) => String(e.id) === String(examId)) : null;

      return {
        title: mode === 'edit' ? 'Edit Examination Session' : 'Create Examination Session',
        subtitle:
          mode === 'edit'
            ? `Update details for ${getExamTitle(foundExam?.name)}`
            : 'Configure institutional scope, grading scale, and CA weightage',
        category: 'Examination & Results',
        size: 'lg',
        width: 'lg',
        content: (
          <ExamFormDrawer
            key={`exam-session-drawer-${mode}-${examId || 'new'}`}
            exam={foundExam}
            tenantId={tenantId}
            academicYears={academicYears}
            academicYearOptions={academicYearOptions}
            departmentOptions={departmentOptions}
            gradingSystemOptions={gradingSystemOptions}
            classOptions={classOptions}
            onSaveSuccess={() => {
              refreshExamData();
              closeDrawer();
            }}
            onCancel={closeDrawer}
          />
        ),
      };
    },
    [
      exams,
      tenantId,
      academicYears,
      academicYearOptions,
      departmentOptions,
      gradingSystemOptions,
      classOptions,
      refreshExamData,
      closeDrawer,
    ]
  );

  // Filter Active Check
  const isFilterActive = Boolean(
    (selectedYearFilter && selectedYearFilter !== '') ||
    (selectedStatusFilter && selectedStatusFilter !== 'ALL')
  );

  const activeFilterCount = [
    Boolean(selectedYearFilter && selectedYearFilter !== ''),
    Boolean(selectedStatusFilter && selectedStatusFilter !== 'ALL'),
  ].filter(Boolean).length;

  const handleResetFilters = () => {
    setSelectedYearFilter('');
    setSelectedStatusFilter('ALL');
  };

  // Filtered Examinations
  const filteredExams = useMemo<Exam[]>(() => {
    return exams.filter((e: Exam) => {
      if (selectedYearFilter && String(e.academicYearId) !== String(selectedYearFilter)) return false;
      if (selectedStatusFilter && selectedStatusFilter !== 'ALL' && e.status !== selectedStatusFilter) return false;
      return true;
    });
  }, [exams, selectedYearFilter, selectedStatusFilter]);

  const handleOpenNewExam = () => {
    openDrawer('exam_session', { mode: 'add' });
  };

  const handleEditExam = (exam: Exam) => {
    openDrawer('exam_session', { mode: 'edit', id: exam.id });
  };

  const handleConfirmDeleteExam = () => {
    if (!examToDelete) return;
    examStore.deleteExam(tenantId, examToDelete.id);
    refreshExamData();
    showToast(`Examination session "${getExamTitle(examToDelete.name)}" deleted.`, 'success');
    setExamToDelete(null);
  };

  const handleStatusChange = (examId: string, newStatus: string) => {
    examStore.updateExamStatus(tenantId, examId, newStatus);
    refreshExamData();
    showToast(`Exam status updated to ${newStatus.replace(/_/g, ' ')}.`, 'success');
  };

  const handleNavigateToMatrixInternal = (examId: string) => {
    if (onNavigateToMatrix) {
      onNavigateToMatrix(examId);
    }
  };

  return (
    <PageContainer isEmbedded={isEmbedded} maxWidth="7xl">
      {/* 1. Optional Standard PageHeader (When viewed standalone) */}
      {!hideHeader && (
        <PageHeader
          title={t('tabDetails', 'Exam Details')}
          subtitle={t('hubSubtitle', 'Configure examination terms, link participating classes, define subject full marks, and manage result lifecycles.')}
          icon={CalendarIcon}
          actions={
            <CustomButton
              variant="primary"
              size="sm"
              icon={PlusIcon}
              onClick={handleOpenNewExam}
              className="border-0 ring-0"
            >
              {t('createExamination', 'Create Examination')}
            </CustomButton>
          }
        />
      )}

      {/* 2. Modern Borderless Soft-Surface FilterBox (No Search Bar) */}
      <FilterBox
        inlineActions={true}
        hasActiveFilters={isFilterActive}
        activeFilterCount={activeFilterCount}
        onResetFilters={handleResetFilters}
        resetLabel={t('reset', 'Reset')}
        primaryRow={
          <div className={FILTER_GRID_COMPACT_CLASS}>
            <CustomSelect
              label={t('academicYear', 'Academic Year')}
              options={[{ value: '', label: t('allAcademicYears', 'All Academic Years') }, ...academicYearOptions]}
              value={selectedYearFilter}
              onChange={(val: string) => setSelectedYearFilter(val || '')}
              size="md"
            />
            <CustomSelect
              label={t('lifecycleStatus', 'Lifecycle Status')}
              options={statusOptions}
              value={selectedStatusFilter}
              onChange={(val: string) => setSelectedStatusFilter(val || 'ALL')}
              size="md"
            />
          </div>
        }
      />

      {/* 3. Examination Cards List */}
      {filteredExams.length === 0 ? (
        <EmptyState
          icon={CalendarIcon}
          iconVariant="glow"
          size="lg"
          title={t('noExamsFoundTitle', 'No Examination Sessions Found')}
          description={
            isFilterActive
              ? t('noExamsFoundFiltered', 'No examination sessions match your active filters. Try resetting your filters.')
              : t('noExamsFoundInitial', 'Create your first term examination session to configure subjects and start recording marks.')
          }
          className="rounded-3xl"
          action={{
            label: isFilterActive
              ? t('resetActiveFilters', 'Reset Active Filters')
              : t('createFirstExam', 'Create First Examination'),
            icon: isFilterActive ? undefined : PlusIcon,
            onClick: isFilterActive ? handleResetFilters : handleOpenNewExam,
            variant: isFilterActive ? 'app' : 'primary',
            size: 'sm',
          }}
        />
      ) : (
        <div className="space-y-5">
          {filteredExams.map((exam: Exam) => {
            const currentSubjects = examSubjects.filter((s: any) => String(s.examId) === String(exam.id));

            return (
              <ExamSessionCard
                key={exam.id}
                exam={exam}
                currentSubjects={currentSubjects}
                getExamTitle={getExamTitle}
                onEdit={handleEditExam}
                onDelete={(e) => setExamToDelete(e)}
                onNavigateToMatrix={handleNavigateToMatrixInternal}
                onNavigateToMarkEntry={onNavigateToMarkEntry}
                onNavigateToTabulation={onNavigateToTabulation}
                onStatusChange={handleStatusChange}
              />
            );
          })}
        </div>
      )}

      {/* 4. Standard DeleteImpactModal for Examination Session Deletion */}
      <DeleteImpactModal
        isOpen={Boolean(examToDelete)}
        onClose={() => setExamToDelete(null)}
        onConfirm={handleConfirmDeleteExam}
        title={t('deleteExamTitle', 'Delete Examination Session?')}
        subtitle={getExamTitle(examToDelete?.name)}
        entityName={getExamTitle(examToDelete?.name)}
        entityType={t('tabDetails', 'Examination Session')}
        requireAck={false}
        requireNameMatch={false}
        confirmButtonText={t('deleteExamConfirm', 'Delete Examination')}
        warningMessage={t(
          'deleteExamWarning',
          'Permanently deleting this examination session will remove all associated subject routine schedules, invigilator assignments, recorded marks, and tabulation entries.'
        )}
      />
    </PageContainer>
  );
}

export { ExamDetailsView };
