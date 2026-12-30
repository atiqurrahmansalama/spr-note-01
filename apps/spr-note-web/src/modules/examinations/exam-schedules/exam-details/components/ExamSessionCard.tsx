import React from 'react';
import MetricsGrid from '../../../../../components/ui/MetricsGrid';
import ActionMenu from '../../../../../components/ui/ActionMenu';
import ExamLifecyclePipeline from './ExamLifecyclePipeline';
import {
  AcademicCapIcon,
  BookOpenIcon,
  ChartBarIcon,
  CheckCircleIcon,
  ClockIcon,
  CopyIcon,
  DepartmentIcon,
  EditIcon,
  EyeIcon,
  TrashIcon,
} from '../../../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../../../locales';
import { ExamSessionCardProps } from '../types';
import { buildExamCardMetrics, getExamResultPublishDate } from '../utils';

/**
 * ExamSessionCard
 * Streamlined borderless soft-surface examination card (Rule 14):
 * - Header & identity (clickable to open ExamDetailsDrawer)
 * - 4-tile KPI metrics grid (Department Windows intentionally moved to Details Drawer)
 * - Bottom 5-stage Lifecycle Pipeline footer (clickable to open ExamLifecycleDrawer)
 * - Complete upgraded 3-dot ActionMenu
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
  const publishDate = getExamResultPublishDate(exam);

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
          {/* Header Row: Identity, Code, Scope, Publish Date & ActionMenu */}
          <div className="flex items-start justify-between gap-3 sm:gap-4">
            <div className="flex items-start gap-3 sm:gap-3.5 min-w-0 flex-1">
              <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl theme-bg-accent-soft border-0 theme-accent flex items-center justify-center font-bold shrink-0 mt-0.5 shadow-2xs transition-transform duration-150 group-hover:scale-[1.03]">
                <AcademicCapIcon className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>

              <div className="space-y-1 min-w-0 flex-1">
                {/* 1st Line: Title, Code, Academic Year & Semester */}
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base sm:text-lg font-bold theme-text-primary group-hover:theme-accent transition-colors tracking-tight truncate">
                    {getExamTitle(exam.name)}
                  </h2>
                  {exam.code && (
                    <span className="text-xs font-mono font-medium theme-text-secondary opacity-75">
                      {exam.code}
                    </span>
                  )}
                  <span className="text-xs theme-text-secondary opacity-30">|</span>
                  <span className="text-xs font-semibold theme-text-secondary">
                    {exam.academicYearName}
                    {exam.semesterName ? ` · ${exam.semesterName}` : ''}
                  </span>
                </div>

                {/* 2nd Line: Scope, Exam Dates & Result Publish Date */}
                <div className="flex items-center gap-2.5 text-xs theme-text-secondary flex-wrap">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <DepartmentIcon className="w-3.5 h-3.5 opacity-70 shrink-0" />
                    <span>
                      {exam.isMultiDepartmentSchedule
                        ? t('multiDept', 'Multi-Dept')
                        : t('allDeptsScope', 'All Departments')}
                    </span>
                  </span>

                  {(exam.startDate || exam.endDate) && (
                    <span className="inline-flex items-center gap-1.5 font-mono font-medium theme-text-primary">
                      <ClockIcon className="w-3.5 h-3.5 theme-accent opacity-85 shrink-0" />
                      <span>
                        {exam.startDate} — {exam.endDate}
                      </span>
                    </span>
                  )}

                  {publishDate && (
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold px-2 py-0.5 rounded-full theme-bg-app theme-text-primary">
                      <span>{t('lifecycleResultPublishLabel', 'Result Publish Date')}:</span>
                      <span className="theme-accent">{publishDate}</span>
                    </span>
                  )}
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
                    subtitle: t('examLifecycleSub', 'Manage 5 stages & result publish date'),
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

        {/* 5-Stage Lifecycle Pipeline Footer — clicking opens Lifecycle Right Drawer */}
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
