import React from 'react';
import MetricsGrid from '../../../../../components/ui/MetricsGrid';
import ActionMenu from '../../../../../components/ui/ActionMenu';
import ExamLifecyclePipeline from './ExamLifecyclePipeline';
import {
  AcademicCapIcon,
  BookOpenIcon,
  ChartBarIcon,
  CheckCircleIcon,
  CopyIcon,
  EditIcon,
  EyeIcon,
  TrashIcon,
} from '../../../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../../../locales';
import { ExamSessionCardProps } from '../types';
import { buildExamCardMetrics } from '../utils';

/**
 * ExamSessionCard
 * Minimal borderless soft-surface examination card (Rule 14):
 * - Header: Exam Name (line 1) + Academic Year & Term Name (line 2) only
 * - 4-tile KPI metrics grid
 * - Bottom 6-stage Lifecycle Pipeline footer (clickable to open ExamLifecycleDrawer)
 * - Complete 3-dot ActionMenu
 */
export default function ExamSessionCard({
  exam,
  currentSubjects,
  getExamTitle,
  onViewDetails,
  onEdit,
  onOpenLifecycle,
  onDuplicate,
  onDelete,
  onNavigateToMatrix,
  onNavigateToMarkEntry,
  onNavigateToTabulation,
}: ExamSessionCardProps) {
  const { t } = useExamSchedulesTranslation();

  return (
    <div className="@container space-y-3 text-start animate-fade-in">
      <div className="rounded-3xl border-0 ring-0 theme-bg-surface shadow-xs transition-all duration-200 hover:shadow-md overflow-hidden">
        {/* Card Main Body — clicking opens Exam Details Drawer */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => onViewDetails(exam)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onViewDetails(exam);
            }
          }}
          className="p-4 @[580px]:p-6 space-y-5 cursor-pointer group focus:outline-none"
        >
          {/* Header Row: Exam Name + Academic Year & Term Name only */}
          <div className="flex items-start justify-between gap-3 sm:gap-4">
            <div className="flex items-center gap-3 sm:gap-3.5 min-w-0 flex-1">
              <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl theme-bg-accent-soft border-0 theme-accent flex items-center justify-center font-bold shrink-0 shadow-2xs transition-transform duration-150 group-hover:scale-[1.03]">
                <AcademicCapIcon className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>

              <div className="space-y-0.5 min-w-0 flex-1">
                {/* Line 1: Exam Name only */}
                <h2 className="text-base sm:text-lg font-bold theme-text-primary group-hover:theme-accent transition-colors tracking-tight truncate">
                  {getExamTitle(exam.name)}
                </h2>

                {/* Line 2: Academic Year and Term Name only */}
                <div className="text-xs font-semibold theme-text-secondary truncate">
                  {exam.academicYearName}
                  {exam.semesterName ? ` · ${exam.semesterName}` : ''}
                </div>
              </div>
            </div>

            {/* Top Right 3-Dot ActionMenu (stopPropagation so card click isn't triggered) */}
            <div
              className="shrink-0 flex items-center self-start mt-0.5"
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
            >
              <ActionMenu
                variant="ghost"
                actions={[
                  {
                    label: t('viewDetails', 'View Details'),
                    subtitle: t('viewDetailsSub', 'Inspect full configuration, shifts & policy'),
                    icon: EyeIcon,
                    onClick: () => onViewDetails(exam),
                  },
                  {
                    label: t('editExamination', 'Edit Examination'),
                    subtitle: t('editExaminationSub', 'Update schedule, classes & marks'),
                    icon: EditIcon,
                    onClick: () => onEdit(exam),
                  },
                  {
                    label: t('examLifecycle', 'Exam Lifecycle'),
                    subtitle: t('examLifecycleSub', 'Manage 6 stages & result publish date'),
                    icon: CheckCircleIcon,
                    onClick: () => onOpenLifecycle(exam),
                  },
                  { divider: true },
                  {
                    label: t('subjectRoutineMatrix', 'Subject Routine Matrix'),
                    subtitle: t('subjectRoutineMatrixSub', 'Assign subjects, dates & rooms'),
                    icon: BookOpenIcon,
                    onClick: () => onNavigateToMatrix(exam.id),
                  },
                  ...(onNavigateToMarkEntry
                    ? [
                        {
                          label: t('markEntry', 'Mark Entry'),
                          subtitle: t('markEntrySub', 'Enter & verify student marks'),
                          icon: EditIcon,
                          onClick: () => onNavigateToMarkEntry(exam.id),
                        },
                      ]
                    : []),
                  ...(onNavigateToTabulation
                    ? [
                        {
                          label: t('tabulationLedger', 'Tabulation Ledger'),
                          subtitle: t('tabulationLedgerSub', 'View merit list & results'),
                          icon: ChartBarIcon,
                          onClick: () => onNavigateToTabulation(exam.id),
                        },
                      ]
                    : []),
                  {
                    label: t('duplicateExamination', 'Duplicate Session'),
                    subtitle: t('duplicateExaminationSub', 'Clone setup as a new draft'),
                    icon: CopyIcon,
                    onClick: () => onDuplicate(exam),
                  },
                  { divider: true },
                  {
                    label: t('deleteExamination', 'Delete Examination'),
                    subtitle: t('deleteExaminationSub', 'Remove exam, routines & marks'),
                    icon: TrashIcon,
                    variant: 'danger',
                    danger: true,
                    onClick: () => onDelete(exam),
                  },
                ]}
                align="right"
                ariaLabel={`Actions for ${getExamTitle(exam.name)}`}
              />
            </div>
          </div>

          {/* Policy & Key Specifications 4-Tile Borderless KPI Grid */}
          <MetricsGrid
            cols={4}
            variant="sub"
            density="compact"
            items={buildExamCardMetrics(exam, currentSubjects.length)}
          />
        </div>

        {/* 6-Stage Lifecycle Pipeline Footer — clicking opens Lifecycle Right Drawer */}
        <div
          className="px-4 @[580px]:px-6 py-3 theme-bg-app/55 hover:theme-bg-app border-0 flex items-center justify-between gap-3 text-xs transition-colors"
        >
          <ExamLifecyclePipeline
            exam={exam}
            showLabel={true}
            onClick={(e) => {
              e.stopPropagation();
              onOpenLifecycle(exam);
            }}
          />
        </div>
      </div>
    </div>
  );
}
