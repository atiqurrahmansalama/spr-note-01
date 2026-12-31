import React, { useState, useMemo } from 'react';
import { PageContainer } from '../../../../components/layout';
import PageHeader from '../../../../components/ui/PageHeader';
import CustomButton from '../../../../components/ui/CustomButton';
import CustomSelect from '../../../../components/ui/CustomSelect';
import FilterBox, { FILTER_GRID_COMPACT_CLASS } from '../../../../components/ui/FilterBox';
import ViewModeToggle from '../../../../components/ui/ViewModeToggle';
import EmptyState from '../../../../components/ui/EmptyState';
import DeleteImpactModal from '../../../../components/common/DeleteImpactModal';
import ExamFormDrawer from './ExamFormDrawer';
import ExamSessionCard from './components/ExamSessionCard';
import ExamSessionsTable from './components/ExamSessionsTable';
import ExamDetailsDrawer from './components/ExamDetailsDrawer';
import ExamLifecycleDrawer from './components/ExamLifecycleDrawer';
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
import {
  Exam,
  ExamDetailsViewProps,
  ExamLifecycleUpdatePayload,
  SelectOption,
} from './types';
import { EXAM_LIFECYCLE_STAGES, resolveEffectiveExamStatus } from './utils';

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
      ...EXAM_LIFECYCLE_STAGES.map((stage) => ({
        value: stage.key,
        label: t(stage.titleKey, stage.defaultTitle),
      })),
    ],
    [t]
  );

  const getExamTitle = (name: any) => {
    if (!name) return 'Examination';
    if (typeof name === 'string') return name;
    return getLocalizedValue(name, language as any) || 'Examination';
  };

  // Filters & View Mode State (Search bar intentionally removed — use Global Search Ctrl+K)
  const [selectedYearFilter, setSelectedYearFilter] = useState<string>('');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');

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
        title:
          mode === 'edit'
            ? t('examFormEditTitle', 'Edit Examination Session')
            : t('examFormCreateTitle', 'Create Examination Session'),
        subtitle:
          mode === 'edit'
            ? t('examFormEditSubtitle', 'Update details for {name}', {
                name: getExamTitle(foundExam?.name),
              })
            : t(
                'examFormCreateSubtitle',
                'Configure schedule, classes, grading scale, and evaluation policy'
              ),
        category: t('examFormCategory', 'Examination & Results'),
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
      t,
    ]
  );

  const handleSaveLifecycle = (examId: string, payload: ExamLifecycleUpdatePayload) => {
    examStore.updateExamLifecycle(tenantId, examId, payload);
    refreshExamData();
    showToast(
      t('lifecycleSavedToast', 'Lifecycle stage and effective dates updated.'),
      'success'
    );
    closeDrawer();
  };

  // Global Drawer Registration: Examination Details (Read-only overview)
  useDrawerRegistration(
    'exam_details',
    (params) => {
      const examId = params.get('id');
      const foundExam = examId ? exams.find((e: Exam) => String(e.id) === String(examId)) : null;
      const subjectCount = foundExam
        ? examSubjects.filter((s: any) => String(s.examId) === String(foundExam.id)).length
        : 0;

      return {
        title: t('detailsDrawerTitle', 'Examination Session Details'),
        subtitle: foundExam
          ? t('detailsDrawerSubtitle', 'Complete overview of {name}', {
              name: getExamTitle(foundExam.name),
            })
          : undefined,
        category: t('examFormCategory', 'Examination & Results'),
        size: 'lg',
        width: 'lg',
        content: foundExam ? (
          <ExamDetailsDrawer
            key={`exam-details-drawer-${foundExam.id}`}
            exam={foundExam}
            examTitle={getExamTitle(foundExam.name)}
            subjectCount={subjectCount}
            classOptions={classOptions}
            gradingSystemOptions={gradingSystemOptions}
            allExams={exams}
            onEdit={(target) => openDrawer('exam_session', { mode: 'edit', id: target.id })}
            onOpenLifecycle={(target) => openDrawer('exam_lifecycle', { id: target.id })}
            onNavigateToMatrix={(id) => {
              closeDrawer();
              onNavigateToMatrix?.(id);
            }}
            onNavigateToMarkEntry={
              onNavigateToMarkEntry
                ? (id) => {
                    closeDrawer();
                    onNavigateToMarkEntry(id);
                  }
                : undefined
            }
            onNavigateToTabulation={
              onNavigateToTabulation
                ? (id) => {
                    closeDrawer();
                    onNavigateToTabulation(id);
                  }
                : undefined
            }
            onClose={closeDrawer}
          />
        ) : null,
      };
    },
    [
      exams,
      examSubjects,
      classOptions,
      gradingSystemOptions,
      openDrawer,
      closeDrawer,
      onNavigateToMatrix,
      onNavigateToMarkEntry,
      onNavigateToTabulation,
      t,
      language,
    ]
  );

  // Global Drawer Registration: Examination Lifecycle & Scheduled Dates
  useDrawerRegistration(
    'exam_lifecycle',
    (params) => {
      const examId = params.get('id');
      const foundExam = examId ? exams.find((e: Exam) => String(e.id) === String(examId)) : null;

      return {
        title: t('lifecycleDrawerTitle', 'Examination Lifecycle & Dates'),
        subtitle: foundExam
          ? t(
              'lifecycleDrawerSubtitle',
              'Manage 6 lifecycle stages and automatic effective dates for {name}',
              { name: getExamTitle(foundExam.name) }
            )
          : undefined,
        category: t('examFormCategory', 'Examination & Results'),
        size: 'lg',
        width: 'lg',
        content: foundExam ? (
          <ExamLifecycleDrawer
            key={`exam-lifecycle-drawer-${foundExam.id}`}
            exam={foundExam}
            examTitle={getExamTitle(foundExam.name)}
            onSave={handleSaveLifecycle}
            onCancel={closeDrawer}
          />
        ) : null,
      };
    },
    [exams, tenantId, refreshExamData, closeDrawer, t, language]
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

  // Filtered Examinations (uses canonical effective lifecycle resolver)
  const filteredExams = useMemo<Exam[]>(() => {
    return exams.filter((e: Exam) => {
      if (selectedYearFilter && String(e.academicYearId) !== String(selectedYearFilter)) return false;
      if (selectedStatusFilter && selectedStatusFilter !== 'ALL') {
        if (resolveEffectiveExamStatus(e) !== selectedStatusFilter) return false;
      }
      return true;
    });
  }, [exams, selectedYearFilter, selectedStatusFilter]);

  const handleOpenNewExam = () => {
    openDrawer('exam_session', { mode: 'add' });
  };

  const handleViewDetails = (exam: Exam) => {
    openDrawer('exam_details', { id: exam.id });
  };

  const handleEditExam = (exam: Exam) => {
    openDrawer('exam_session', { mode: 'edit', id: exam.id });
  };

  const handleOpenLifecycle = (exam: Exam) => {
    openDrawer('exam_lifecycle', { id: exam.id });
  };

  const handleDuplicateExam = (exam: Exam) => {
    const duplicated = examStore.duplicateExam(tenantId, exam);
    if (duplicated) {
      refreshExamData();
      showToast(
        t('duplicatedToast', 'Examination session duplicated as a draft.'),
        'success'
      );
    }
  };

  const handleConfirmDeleteExam = () => {
    if (!examToDelete) return;
    examStore.deleteExam(tenantId, examToDelete.id);
    refreshExamData();
    showToast(`Examination session "${getExamTitle(examToDelete.name)}" deleted.`, 'success');
    setExamToDelete(null);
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

      {/* 2. Modern Borderless Soft-Surface FilterBox (No Search Bar) with Table / Card View Toggle */}
      <FilterBox
        inlineActions={true}
        hasActiveFilters={isFilterActive}
        activeFilterCount={activeFilterCount}
        onResetFilters={handleResetFilters}
        resetLabel={t('reset', 'Reset')}
        footerActions={
          <ViewModeToggle
            viewMode={viewMode}
            onChange={setViewMode}
          />
        }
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

      {/* 3. Examination Sessions: Parent/Child Table View (default) or Card Grid View */}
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
      ) : viewMode === 'table' ? (
        <ExamSessionsTable
          exams={filteredExams}
          examSubjects={examSubjects}
          academicYears={academicYears}
          getExamTitle={getExamTitle}
          onViewDetails={handleViewDetails}
          onEdit={handleEditExam}
          onOpenLifecycle={handleOpenLifecycle}
          onDuplicate={handleDuplicateExam}
          onDelete={(e) => setExamToDelete(e)}
          onNavigateToMatrix={handleNavigateToMatrixInternal}
          onNavigateToMarkEntry={onNavigateToMarkEntry}
          onNavigateToTabulation={onNavigateToTabulation}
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
                onViewDetails={handleViewDetails}
                onEdit={handleEditExam}
                onOpenLifecycle={handleOpenLifecycle}
                onDuplicate={handleDuplicateExam}
                onDelete={(e) => setExamToDelete(e)}
                onNavigateToMatrix={handleNavigateToMatrixInternal}
                onNavigateToMarkEntry={onNavigateToMarkEntry}
                onNavigateToTabulation={onNavigateToTabulation}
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
