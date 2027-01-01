import React, { useMemo, useState, useEffect } from 'react';
import DataTable, { Column } from '../../../../../components/ui/DataTable';
import ActionMenu from '../../../../../components/ui/ActionMenu';
import {
  AcademicCapIcon,
  BookOpenIcon,
  CalendarIcon,
  ChartBarIcon,
  CheckCircleIcon,
  CopyIcon,
  EditIcon,
  EyeIcon,
  TrashIcon,
} from '../../../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../../../locales';
import { Exam } from '../types';
import { getExamAssessmentSummary, getExamBreakdownSummary } from '../utils';
import ExamLifecyclePipeline from './ExamLifecyclePipeline';

interface AcademicYearExamGroup {
  groupId: string;
  academicYearId: string;
  academicYearName: string;
  isCurrent?: boolean;
  exams: Exam[];
  termsLabel: string;
  dateSpanLabel: string;
}

export interface ExamSessionsTableProps {
  exams: Exam[];
  examSubjects: any[];
  academicYears?: any[];
  getExamTitle: (name: any) => string;
  onViewDetails: (exam: Exam) => void;
  onEdit: (exam: Exam) => void;
  onOpenLifecycle: (exam: Exam) => void;
  onDuplicate: (exam: Exam) => void;
  onDelete: (exam: Exam) => void;
  onNavigateToMatrix: (examId: string) => void;
  onNavigateToMarkEntry?: (examId: string) => void;
  onNavigateToTabulation?: (examId: string) => void;
}

/**
 * ExamSessionsTable
 * Reuses the project's canonical parent/child/footer DataTable pattern:
 * - Parent row: Academic Year + summary metadata (sessions count, terms, date span)
 * - Child rows: Examination sessions under that academic year
 * - Child row footer: 6-stage ExamLifecyclePipeline (clickable to open Lifecycle drawer)
 */
export default function ExamSessionsTable({
  exams,
  examSubjects,
  academicYears = [],
  getExamTitle,
  onViewDetails,
  onEdit,
  onOpenLifecycle,
  onDuplicate,
  onDelete,
  onNavigateToMatrix,
  onNavigateToMarkEntry,
  onNavigateToTabulation,
}: ExamSessionsTableProps) {
  const { t, formatNumber } = useExamSchedulesTranslation();

  // Group exams by Academic Year
  const yearGroups = useMemo<AcademicYearExamGroup[]>(() => {
    const map = new Map<string, AcademicYearExamGroup>();
    const activeYearIds = new Set(
      (academicYears || [])
        .filter((y: any) => y?.isCurrent || y?.is_active)
        .map((y: any) => String(y.id || y.academic_year || y.year_code))
    );

    exams.forEach((exam) => {
      const yId = String(exam.academicYearId || exam.academicYearName || 'default');
      if (!map.has(yId)) {
        map.set(yId, {
          groupId: `year_${yId}`,
          academicYearId: yId,
          academicYearName:
            exam.academicYearName || t('academicYear', 'Academic Year'),
          isCurrent: activeYearIds.has(yId),
          exams: [],
          termsLabel: '',
          dateSpanLabel: '',
        });
      }
      map.get(yId)!.exams.push(exam);
    });

    return Array.from(map.values()).map((grp) => {
      const uniqueTerms = Array.from(
        new Set(grp.exams.map((e) => e.semesterName).filter(Boolean))
      );
      const starts = grp.exams.map((e) => e.startDate).filter(Boolean).sort();
      const ends = grp.exams.map((e) => e.endDate).filter(Boolean).sort();
      return {
        ...grp,
        termsLabel: uniqueTerms.join(', ') || '-',
        dateSpanLabel:
          starts.length > 0 && ends.length > 0
            ? `${starts[0]} — ${ends[ends.length - 1]}`
            : '-',
      };
    });
  }, [exams, academicYears, t]);

  // Expand the current or first Academic Year by default
  const [expandedYearIds, setExpandedYearIds] = useState<Set<string | number>>(new Set());

  useEffect(() => {
    if (yearGroups.length === 0) return;
    setExpandedYearIds((prev) => {
      const validPrev = new Set(
        Array.from(prev).filter((id) => yearGroups.some((g) => g.groupId === id))
      );
      if (validPrev.size > 0) return validPrev;
      const preferred = yearGroups.find((g) => g.isCurrent) || yearGroups[0];
      return new Set([preferred.groupId]);
    });
  }, [yearGroups]);

  const handleToggleYear = (rowKey: string | number) => {
    setExpandedYearIds((prev) => {
      const next = new Set(prev);
      if (next.has(rowKey)) {
        next.delete(rowKey);
      } else {
        next.add(rowKey);
      }
      return next;
    });
  };

  const subjectCountMap = useMemo(() => {
    const map = new Map<string, number>();
    (examSubjects || []).forEach((s: any) => {
      const key = String(s.examId || '');
      if (key) map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }, [examSubjects]);

  // Parent columns (Academic Year)
  const parentColumns = useMemo<Column<AcademicYearExamGroup>[]>(
    () => [
      {
        key: 'academicYear',
        title: t('academicYear', 'Academic Year'),
        headerClassName: 'min-w-[220px]',
        render: (grp) => (
          <div className="flex items-center gap-3 py-1">
            <div className="w-9 h-9 rounded-2xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0">
              <CalendarIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold theme-text-primary truncate">
                  {grp.academicYearName}
                </span>
                {grp.isCurrent && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full theme-bg-accent-soft theme-accent">
                    {t('lifecycleDateStateActive', 'Active')}
                  </span>
                )}
              </div>
              <div className="text-[11px] theme-text-secondary truncate">
                {grp.termsLabel}
              </div>
            </div>
          </div>
        ),
      },
      {
        key: 'sessionsCount',
        title: t('tabDetails', 'Exam Sessions'),
        align: 'center',
        headerClassName: 'w-36 text-center',
        className: 'w-36 text-center align-middle',
        render: (grp) => (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full theme-bg-app font-mono text-xs font-bold theme-text-primary">
            {formatNumber(grp.exams.length, { useGrouping: false })}
          </span>
        ),
      },
      {
        key: 'dateSpan',
        title: t('examFormReviewDates', 'Schedule'),
        align: 'right',
        headerClassName: 'min-w-[180px] text-end',
        className: 'min-w-[180px] text-end align-middle',
        render: (grp) => (
          <span className="font-mono text-xs font-medium theme-text-secondary">
            {grp.dateSpanLabel}
          </span>
        ),
      },
    ],
    [t, formatNumber]
  );

  // Child columns (Examinations under each Academic Year)
  const childColumns = useMemo<Column<Exam>[]>(
    () => [
      {
        key: 'examName',
        title: t('examFormReviewExam', 'Exam'),
        headerClassName: 'min-w-[230px]',
        className: 'min-w-[230px] align-middle ps-6 sm:ps-8',
        render: (exam) => (
          <div className="flex items-center gap-2.5 py-1 min-w-0">
            <div className="w-8 h-8 rounded-xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0">
              <AcademicCapIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold theme-text-primary truncate">
                {getExamTitle(exam.name)}
              </div>
              {exam.semesterName && (
                <div className="text-[11px] font-medium theme-text-secondary truncate">
                  {exam.semesterName}
                </div>
              )}
            </div>
          </div>
        ),
      },
      {
        key: 'routineCoverage',
        title: t('routineReadinessCoverage', 'Coverage'),
        align: 'center',
        headerClassName: 'w-32 text-center',
        className: 'w-32 text-center align-middle',
        render: (exam) => {
          const count = subjectCountMap.get(String(exam.id)) || 0;
          return (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full theme-bg-app font-mono text-[11px] font-bold theme-text-primary">
              <BookOpenIcon className="w-3 h-3 theme-accent shrink-0" />
              <span>{formatNumber(count, { useGrouping: false })}</span>
            </span>
          );
        },
      },
      {
        key: 'marksAndBreakdown',
        title: t('examFormReviewMarks', 'Marks & Scale'),
        align: 'center',
        headerClassName: 'min-w-[150px] text-center',
        className: 'min-w-[150px] text-center align-middle',
        render: (exam) => (
          <div className="space-y-0.5 py-0.5">
            <div className="font-mono text-xs font-bold theme-text-primary">
              {formatNumber(Number(exam.defaultFullMarks || exam.targetFullMarks || 100), {
                useGrouping: false,
              })}{' '}
              {t('examFormPtsSuffix', 'pts')}
            </div>
            <div className="text-[10px] font-medium theme-text-secondary truncate">
              {getExamBreakdownSummary(exam)}
            </div>
          </div>
        ),
      },
      {
        key: 'assessmentPolicy',
        title: t('examFormEvalSummaryTitle', 'Assessment Policy'),
        align: 'center',
        headerClassName: 'min-w-[140px] text-center',
        className: 'min-w-[140px] text-center align-middle',
        render: (exam) => (
          <span className="text-[11px] font-mono font-semibold px-2.5 py-1 rounded-full theme-bg-app theme-text-secondary whitespace-nowrap">
            {getExamAssessmentSummary(exam)}
          </span>
        ),
      },
      {
        key: 'actions',
        title: t('colActions', 'Actions'),
        sticky: false,
        align: 'center',
        headerClassName: 'w-14 text-center !bg-transparent',
        className: 'w-14 text-center align-middle !bg-transparent',
        render: (exam) => (
          <div
            className="flex justify-center"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <ActionMenu
              variant="ghost"
              size="sm"
              align="right"
              ariaLabel={`Actions for ${getExamTitle(exam.name)}`}
              actions={[
                {
                  label: t('viewDetails', 'View Details'),
                  icon: EyeIcon,
                  onClick: () => onViewDetails(exam),
                },
                {
                  label: t('editExamination', 'Edit Examination'),
                  icon: EditIcon,
                  onClick: () => onEdit(exam),
                },
                {
                  label: t('examLifecycle', 'Exam Lifecycle'),
                  icon: CheckCircleIcon,
                  onClick: () => onOpenLifecycle(exam),
                },
                { divider: true },
                {
                  label: t('subjectRoutineMatrix', 'Subject Routine'),
                  icon: BookOpenIcon,
                  onClick: () => onNavigateToMatrix(exam.id),
                },
                ...(onNavigateToMarkEntry
                  ? [
                      {
                        label: t('markEntry', 'Mark Entry'),
                        icon: EditIcon,
                        onClick: () => onNavigateToMarkEntry(exam.id),
                      },
                    ]
                  : []),
                ...(onNavigateToTabulation
                  ? [
                      {
                        label: t('tabulationLedger', 'Tabulation Ledger'),
                        icon: ChartBarIcon,
                        onClick: () => onNavigateToTabulation(exam.id),
                      },
                    ]
                  : []),
                {
                  label: t('duplicateExamination', 'Duplicate Session'),
                  icon: CopyIcon,
                  onClick: () => onDuplicate(exam),
                },
                { divider: true },
                {
                  label: t('deleteExamination', 'Delete Examination'),
                  icon: TrashIcon,
                  variant: 'danger',
                  danger: true,
                  onClick: () => onDelete(exam),
                },
              ]}
            />
          </div>
        ),
      },
    ],
    [
      t,
      formatNumber,
      getExamTitle,
      subjectCountMap,
      onViewDetails,
      onEdit,
      onOpenLifecycle,
      onNavigateToMatrix,
      onNavigateToMarkEntry,
      onNavigateToTabulation,
      onDuplicate,
      onDelete,
    ]
  );

  return (
    <div className="rounded-3xl theme-bg-surface border-0 shadow-xs overflow-hidden">
      <DataTable
        columns={parentColumns}
        data={yearGroups}
        keyExtractor={(grp) => grp.groupId}
        idField="groupId"
        expandOnRowClick={true}
        expandedRowIds={expandedYearIds}
        onToggleExpand={handleToggleYear}
        expandedDividerClassName="hidden"
        rowClassName={(grp, idx) => {
          const isSelfExpanded = expandedYearIds.has(grp.groupId);
          const prev = idx > 0 ? yearGroups[idx - 1] : null;
          const isAfterExpanded = Boolean(prev && expandedYearIds.has(prev.groupId));
          if (isSelfExpanded || isAfterExpanded) {
            return '[&>td]:!shadow-[inset_0_1.5px_0_0_var(--accent-main)]';
          }
          return '';
        }}
        renderExpandedRow={(grp) => {
          const childExpandedIds = new Set(grp.exams.map((e) => String(e.id)));
          return (
            <DataTable
              nested={true}
              hideHeader={false}
              compact={false}
              transparent={true}
              sortable={false}
              columns={childColumns}
              data={grp.exams}
              keyExtractor={(exam) => String(exam.id)}
              idField="id"
              expandedRowIds={childExpandedIds}
              expandedDividerClassName="hidden"
              expandedFooterClassName="px-6 sm:px-8 pt-1.5 pb-3.5 border-b theme-border"
              expandedFooterRowClassName="theme-bg-app/35 hover:theme-bg-app/55 transition-colors"
              onRowClick={(exam) => onViewDetails(exam)}
              renderExpandedFooter={(exam) => (
                <ExamLifecyclePipeline
                  key={`${exam.id}-${exam.status || ''}-${exam.updatedAt || ''}-${exam.publishDate || ''}`}
                  exam={exam}
                  showLabel={true}
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenLifecycle(exam);
                  }}
                />
              )}
            />
          );
        }}
        compact={false}
        sortable={false}
        emptyTitle={t('noExamsFoundTitle', 'No Examination Sessions Found')}
      />
    </div>
  );
}
