import React, { useState, useEffect, useMemo } from 'react';
import UniversalManagementView from '@/components/common/UniversalManagementView';
import Pagination from '@/components/ui/Pagination';
import ActionMenu from '@/components/ui/ActionMenu';
import DailyClassroomFilterControls from '@/modules/learning/daily-classroom/components/DailyClassroomFilterControls';
import DeleteImpactModal from '@/components/common/DeleteImpactModal';
import {
  renderAssessmentCurriculumLessonCell,
  renderMistakesStucksCell,
  renderAssessmentScoresCell,
  formatRangeText,
} from '@/modules/learning/daily-classroom/utils/dailyClassroomTableHelpers';
import {
  ChecklistIcon,
  EditIcon,
  DeleteIcon,
} from '@/components/ui/Icons';
import { learningStore } from '@/stores';
import { deleteLessonEvaluation as deleteEvaluationAPI } from '@/api/learning';
import { useToast } from '@/context/ToastContext';
import { useLessonManagementTranslation } from '../locales';
import type { LessonAssessmentsViewProps, AssessmentRowItem } from './types';

/**
 * LessonAssessmentsView
 * Main management view for student daily evaluations, mistake/stuck tracking,
 * recitation & homework scores, and teacher remarks.
 */
export default function LessonAssessmentsView({
  hideFilters = false,
  viewMode: controlledViewMode,
  onViewModeChange: controlledOnViewModeChange,
  filterProps = null,
  assessmentRows = [],
  assessmentMetrics = [],
  getSlotAssessmentCount,
  onOpenAssessmentDrawer,
  tenantId = 'default',
  loadData,
  ...restFilterProps
}: LessonAssessmentsViewProps) {
  const { showToast } = useToast();
  const { t } = useLessonManagementTranslation();
  const [deletingEvaluation, setDeletingEvaluation] = useState<AssessmentRowItem | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(12);

  useEffect(() => {
    setCurrentPage(1);
  }, [assessmentRows.length]);

  const paginatedAssessmentRows = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return assessmentRows.slice(start, start + pageSize);
  }, [assessmentRows, currentPage, pageSize]);

  const handleConfirmDeleteEvaluation = async () => {
    if (!deletingEvaluation) return;
    setIsDeleting(true);
    try {
      if (deletingEvaluation.id) {
        learningStore.deleteEvaluation(tenantId, String(deletingEvaluation.id));
        const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(deletingEvaluation.id));
        if (isUUID) {
          try {
            await deleteEvaluationAPI(deletingEvaluation.id);
          } catch (apiErr) {
            console.warn('Backend evaluation delete error:', apiErr);
          }
        }
      }
      showToast(t('assessments.deleteSuccess', 'Assessment evaluation record deleted.'), 'success');
      setDeletingEvaluation(null);
      loadData?.();
    } catch (err) {
      showToast(t('assessments.deleteError', 'Failed to delete assessment.'), 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  // Clean Columns for Daily Student Assessment (Unified 3-line Curriculum & Lesson column)
  const assessmentColumns = [
    {
      header: t('assessments.columns.studentName', 'Student Name'),
      headerClassName: 'w-[20%] min-w-[170px]',
      cellClassName: 'w-[20%] min-w-[170px]',
      render: (row: AssessmentRowItem) => (
        <div className="cursor-pointer group text-left rtl:text-right min-w-0">
          <span className="font-bold theme-text-primary group-hover:theme-text-accent transition-colors block truncate">
            {row.student_name}
          </span>
          <span className="text-xs theme-text-secondary block truncate">{row.student_uniq_id}</span>
        </div>
      ),
    },
    {
      header: t('assessments.columns.bookLesson', 'Book & Lesson'),
      headerClassName: 'w-[28%] min-w-[220px]',
      cellClassName: 'w-[28%] min-w-[220px]',
      render: renderAssessmentCurriculumLessonCell,
    },
    {
      header: t('assessments.columns.mistakeStuck', 'Mistake & Stuck'),
      align: 'center' as const,
      headerClassName: 'w-[130px] min-w-[130px] text-center',
      cellClassName: 'w-[130px] min-w-[130px] text-center',
      render: renderMistakesStucksCell,
    },
    {
      header: t('assessments.columns.lessonHomework', 'Lesson & Homework'),
      align: 'center' as const,
      headerClassName: 'w-[150px] min-w-[150px] text-center',
      cellClassName: 'w-[150px] min-w-[150px] text-center',
      render: renderAssessmentScoresCell,
    },
    {
      header: t('assessments.columns.teacherRemarks', 'Teacher Remarks'),
      headerClassName: 'min-w-[160px]',
      cellClassName: 'min-w-[160px]',
      render: (row: AssessmentRowItem) => (
        <span className="text-xs theme-text-secondary line-clamp-2 text-left rtl:text-right block">
          {row.teacher_remarks !== '—' && row.teacher_remarks ? row.teacher_remarks : <span className="opacity-40">—</span>}
        </span>
      ),
    },
    {
      header: t('assessments.columns.actions', 'Actions'),
      align: 'right' as const,
      headerClassName: 'w-[64px] min-w-[64px] text-right',
      cellClassName: 'w-[64px] min-w-[64px] text-right',
      render: (row: AssessmentRowItem) => {
        const actionItems: Array<{
          label: string;
          icon: React.ComponentType<{ className?: string }>;
          variant?: 'danger' | 'default';
          danger?: boolean;
          onClick: () => void;
        }> = [
          {
            label: row.is_evaluated
              ? t('assessments.editAssessment', 'Edit Assessment')
              : t('assessments.evaluateStudent', 'Evaluate Student'),
            icon: EditIcon,
            onClick: () => onOpenAssessmentDrawer?.(row.student, row),
          },
        ];

        if (row.is_evaluated) {
          actionItems.push({
            label: t('assessments.deleteAssessment', 'Delete Assessment'),
            icon: DeleteIcon,
            variant: 'danger',
            danger: true,
            onClick: () => setDeletingEvaluation(row),
          });
        }

        return <ActionMenu items={actionItems} align="right" />;
      },
    },
  ];

  // Cards for Assessment Grid View (Borderless Soft-Surface + @container responsive)
  const renderAssessmentCard = (row: AssessmentRowItem) => (
    <div
      key={row.id}
      onClick={() => onOpenAssessmentDrawer?.(row.student, row)}
      className="@container p-4 sm:p-5 theme-radius-card border-0 ring-0 theme-bg-surface shadow-xs hover:shadow-md transition-all flex flex-col justify-between space-y-3 cursor-pointer group text-left"
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h4 className="text-sm font-bold theme-text-primary group-hover:theme-accent transition-colors truncate">
              {row.student_name}
            </h4>
            <span className="text-xs theme-text-secondary block truncate">{row.student_uniq_id}</span>
          </div>
          <span
            className={`text-[10.5px] font-bold px-2.5 py-0.5 rounded-full border-0 shrink-0 ${
              row.is_evaluated
                ? 'bg-[var(--accent-main)]/12 theme-accent'
                : 'theme-bg-app theme-text-secondary'
            }`}
          >
            {row.evaluation_status?.replace(/_/g, ' ')}
          </span>
        </div>

        {(row.curriculum_book_name || row.lesson_title || row.lesson_covered) && (
          <div className="mt-3 p-3 rounded-2xl theme-bg-app border-0 text-xs space-y-1">
            {row.curriculum_book_name && (
              <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-lg bg-[var(--accent-main)]/12 theme-accent inline-block border-0">
                {row.curriculum_book_name}
              </span>
            )}
            <span className="font-bold theme-text-primary block text-xs">
              {row.lesson_title || row.lesson_covered || 'Daily Sabaq'}
            </span>
            {formatRangeText(row.start_unit, row.end_unit) && (
              <span className="text-xs font-semibold theme-accent block">
                {formatRangeText(row.start_unit, row.end_unit)}
              </span>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 @[340px]:grid-cols-4 gap-2 mt-3 text-center">
          <div className="p-2 rounded-xl theme-bg-app border-0">
            <span className="text-[10px] theme-text-secondary block">Mistakes</span>
            <span className="text-xs font-bold theme-text-primary">{row.is_evaluated ? row.total_mistakes : '—'}</span>
          </div>
          <div className="p-2 rounded-xl theme-bg-app border-0">
            <span className="text-[10px] theme-text-secondary block">Stucks</span>
            <span className="text-xs font-bold theme-text-primary">{row.is_evaluated ? row.total_stucks : '—'}</span>
          </div>
          <div className="p-2 rounded-xl theme-bg-app border-0">
            <span className="text-[10px] theme-text-secondary block">Lesson</span>
            <span className="text-xs font-bold theme-accent">
              {row.is_evaluated ? `${row.recitation_score ?? row.score ?? 0}/10` : '—'}
            </span>
          </div>
          <div className="p-2 rounded-xl theme-bg-app border-0">
            <span className="text-[10px] theme-text-secondary block">Homework</span>
            <span className="text-xs font-bold theme-text-primary">
              {row.is_evaluated ? `${row.homework_score ?? row.score ?? 0}/10` : '—'}
            </span>
          </div>
        </div>
      </div>

      <div className="pt-1 flex items-center justify-between text-xs theme-text-secondary gap-2">
        <span className="truncate max-w-[200px]">
          {row.teacher_remarks !== '—' && row.teacher_remarks ? row.teacher_remarks : 'No remarks yet'}
        </span>
        <span className="font-semibold theme-accent shrink-0 px-2.5 py-1 rounded-xl bg-[var(--accent-main)]/12">
          {row.is_evaluated ? 'Edit' : 'Evaluate'}
        </span>
      </div>
    </div>
  );

  return (
    <div className="animate-fade-in space-y-4">
      <UniversalManagementView
        title={t('assessments.title', 'Lesson Assessments')}
        subtitle={t('assessments.subtitle', 'Manage and evaluate daily student performances, mistakes, stucks, and scores')}
        icon={ChecklistIcon}
        hideHeader={true}
        hideMetrics={true}
        hideToolbar={hideFilters}
        isEmbedded={true}
        storageKey="spr_daily_assessment_view"
        defaultViewMode="table"
        viewMode={controlledViewMode ?? null}
        onViewModeChange={controlledOnViewModeChange ?? null}
        stackedSwitcher={true}
        metrics={[]}
        filterGridClassName="grid-cols-1"
        filters={
          hideFilters ? null : (
            <DailyClassroomFilterControls
              showCardWrapper={false}
              layoutMode="unified_top"
              dateLabel="Evaluation Date"
              filterProps={filterProps}
              hasTeachers={false}
              getSlotCount={getSlotAssessmentCount || filterProps?.getSlotCount}
              {...restFilterProps}
            />
          )
        }
        data={paginatedAssessmentRows}
        columns={assessmentColumns}
        renderCard={renderAssessmentCard}
        onRowClick={(row) => onOpenAssessmentDrawer?.(row.student || row.id, row)}
        showSerial={true}
        startIndex={(currentPage - 1) * pageSize + 1}
        hideFooter={true}
        totalCount={assessmentRows.length}
        emptyIcon={ChecklistIcon}
        emptyTitle={t('assessments.emptyTitle', 'No students found')}
        emptySubMessage={t('assessments.emptySubtitle', 'Select a class and section to evaluate student daily learning and performance.')}
      />

      {assessmentRows.length > 0 && (
        <Pagination
          currentPage={currentPage}
          totalItems={assessmentRows.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setCurrentPage(1);
          }}
          pageSizeOptions={[12, 24, 48, 100]}
          itemLabel={t('assessments.itemLabel', 'students')}
        />
      )}

      {/* Delete Impact Confirmation Modal */}
      {deletingEvaluation && (
        <DeleteImpactModal
          isOpen={Boolean(deletingEvaluation)}
          onClose={() => setDeletingEvaluation(null)}
          onConfirm={handleConfirmDeleteEvaluation}
          title={t('assessments.deleteTitle', 'Delete Assessment Evaluation')}
          subtitle={t('assessments.deleteSubtitle', 'You are about to delete the evaluation record for {{name}}.', { name: deletingEvaluation?.student_name || '' })}
          entityName={deletingEvaluation?.student_name || 'Student Evaluation'}
          entityType="Assessment Record"
          requireAck={false}
          requireNameMatch={false}
          isDeleting={isDeleting}
          confirmButtonText="Delete Evaluation"
          warningMessage="Deleting this student assessment will remove the scores, mistakes, and recitation remarks from their academic diary."
        />
      )}
    </div>
  );
}

// Named alias exports for legacy compatibility
export { LessonAssessmentsView as StudentAssessmentManagementView };
