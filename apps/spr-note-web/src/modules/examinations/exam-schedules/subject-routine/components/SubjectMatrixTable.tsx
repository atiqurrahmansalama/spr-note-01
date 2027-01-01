import React, { useMemo } from 'react';
import DataTable, { Column } from '../../../../../components/ui/DataTable';
import ActionMenu, { ActionMenuItem } from '../../../../../components/ui/ActionMenu';
import { formatShortDateLabel } from '../../utils/examScheduleUtils';
import {
  AlertCircleIcon,
  CalendarIcon,
  ClockIcon,
  BookOpenIcon,
  CopyIcon,
  SparklesIcon,
  HistoryIcon,
  EditIcon,
  TrashIcon,
  UserCheckIcon,
} from '../../../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../../../locales';
import { SubjectRoutineItem, SubjectMatrixTableProps } from '../types';

/**
 * SubjectMatrixTable
 * High-performance, aesthetic read-only DataTable for Subject Exam Routines.
 * Shared across Exam Schedules (`ExamSchedulesView`) and Subject Routine Matrix (`SubjectRoutineMatrixView`).
 * Follows SPR Note Enterprise Engineering Guidelines:
 * - 100% Theme Tokens & Zero Hardcoded Colors
 * - Separate Invigilator and Examiner / Paper Setter columns
 * - Conditional Visibility for Breakdown & Previous Exams columns
 * - Generous row padding for enterprise data density
 */
export default function SubjectMatrixTable({
  activeExam = null,
  filteredRows = [],
  showActions = true,
  selectable = false,
  selectedIds,
  onSelectRow,
  onSelectAll,
  conflictMap,
  onEditRow,
  onOpenComponentModal,
  onDuplicateRow,
  onDeleteRow,
}: SubjectMatrixTableProps) {
  const { t } = useExamSchedulesTranslation();
  const isBreakdownEnabled = activeExam ? activeExam.breakdownEnabled !== false : true;

  const isPreviousExamsEnabled = useMemo(() => {
    if (!activeExam) return false;
    return Boolean(
      activeExam.previousExamsConfig?.enabled ??
      activeExam.previousExamsEnabled ??
      (Array.isArray(activeExam.previousExams) && activeExam.previousExams.length > 0) ??
      (Array.isArray(activeExam.previousExamsConfig?.exams) && activeExam.previousExamsConfig.exams.length > 0)
    );
  }, [activeExam]);

  const columns = useMemo(() => {
    const list: Column<SubjectRoutineItem>[] = [
      // ─── 1. Class & Scope ────────────────────────────────────────────────
      {
        key: 'classScope',
        title: t('colClassScope', 'Class & Scope'),
        sortValue: (row: SubjectRoutineItem) => `${row.className || ''} ${row.sectionName || ''} ${row.departmentName || ''}`,
        headerClassName: 'w-[20%] min-w-[130px]',
        className: 'w-[20%] min-w-[130px] align-middle',
        render: (row: SubjectRoutineItem) => (
          <div className="space-y-1 py-1">
            <div className="font-bold text-xs sm:text-sm theme-text-primary truncate">
              {row.className || 'General Class'}
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] theme-text-secondary font-medium truncate opacity-90">
                {row.departmentName || 'General Dept'}
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full theme-bg-app border-0 font-mono theme-text-secondary font-semibold">
                {row.sectionName || 'All Sections'}
              </span>
            </div>
          </div>
        ),
      },

      // ─── 2. Curriculum Book & Subject Title ──────────────────────────────
      {
        key: 'curriculumBook',
        title: t('colCurriculumSubject', 'Curriculum Book & Subject'),
        sortValue: (row: SubjectRoutineItem) => row.curriculumBookName || row.subjectName || '',
        headerClassName: 'w-[26%] min-w-[160px]',
        className: 'w-[26%] min-w-[160px] align-middle',
        render: (row: SubjectRoutineItem) => (
          <div className="space-y-1 py-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <BookOpenIcon className="w-4 h-4 theme-accent shrink-0 opacity-90" />
              <span className="font-bold text-xs sm:text-sm theme-text-primary truncate">
                {row.curriculumBookName || row.subjectName || 'Curriculum Book'}
              </span>
              {row.subjectCode && (
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full theme-bg-accent-soft theme-accent border-0 shrink-0">
                  {row.subjectCode}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 text-[11px] theme-text-secondary truncate ps-5">
              <span className="truncate opacity-85 font-medium">
                {row.subjectName || 'Core Subject'}
              </span>
            </div>
          </div>
        ),
      },

      // ─── 3. Date & Timing (Clean Minimal Schedule) ──────────────────────
      {
        key: 'scheduleTiming',
        title: t('colDateTiming', 'Date & Timing'),
        sortValue: (row: SubjectRoutineItem) => `${row.examDate || ''} ${row.startTime || ''}`,
        headerClassName: 'w-[18%] min-w-[130px]',
        className: 'w-[18%] min-w-[130px] align-middle',
        render: (row: SubjectRoutineItem) => {
          const rowConflicts = conflictMap?.get(String(row.id)) || [];
          const hasDanger = rowConflicts.some((c: any) => c.severity === 'danger');

          return (
            <div className="space-y-1 py-1">
              <div className="flex items-center gap-1.5">
                <CalendarIcon className="w-3.5 h-3.5 theme-accent shrink-0 opacity-85" />
                <span className="font-bold text-xs theme-text-primary font-mono whitespace-nowrap">
                  {formatShortDateLabel(row.examDate)}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] theme-text-secondary font-mono">
                <ClockIcon className="w-3 h-3 theme-text-secondary shrink-0 opacity-60" />
                <span className="font-medium whitespace-nowrap">
                  {row.startTime || '09:00 AM'} - {row.endTime || '11:00 AM'}
                </span>
              </div>
              {rowConflicts.length > 0 && (
                <div
                  title={rowConflicts[0]?.message}
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                    hasDanger
                      ? 'theme-bg-danger-soft theme-danger'
                      : 'theme-bg-warning-soft theme-warning'
                  }`}
                >
                  <AlertCircleIcon className="w-3 h-3 shrink-0" />
                  <span className="truncate max-w-[140px]">
                    {rowConflicts[0]?.title || t('routineReadinessConflicts', 'Conflict')}
                  </span>
                </div>
              )}
            </div>
          );
        },
      },

      // ─── 4. Paper Setter & Examiner ───────────────────────────────────────
      {
        key: 'examiner',
        title: t('colExaminer', 'Examiner'),
        sortValue: (row: SubjectRoutineItem) => row.examinerName || row.evaluatorName || '',
        headerClassName: 'w-[18%] min-w-[130px]',
        className: 'w-[18%] min-w-[130px] align-middle',
        render: (row: SubjectRoutineItem) => {
          const exName = row.examinerName || row.evaluatorName;
          const exId = row.examinerId || row.evaluatorId;
          if (!exName && !exId) {
            return (
              <span className="text-[11px] px-2.5 py-0.5 rounded-full theme-bg-app theme-text-secondary border-0 opacity-75 italic">
                {t('unassigned', 'Unassigned')}
              </span>
            );
          }

          return (
            <div className="flex items-center gap-1.5 min-w-0 py-1" title={`${exName || `#${exId}`}`}>
              <div className="w-6 h-6 rounded-full theme-bg-accent-soft theme-accent flex items-center justify-center text-xs font-bold shrink-0 border-0">
                <UserCheckIcon className="w-3 h-3" />
              </div>
              <span className="text-xs font-semibold theme-text-primary truncate">
                {exName || `Examiner #${exId}`}
              </span>
            </div>
          );
        },
      },

      // ─── 5. Full Marks & Breakdown (Merged) ───────────────────────────────
      {
        key: 'marks',
        title: isBreakdownEnabled
          ? `${t('colFullMarks', 'Full Marks')} & ${t('colBreakdown', 'Breakdown')}`
          : t('colFullMarks', 'Full Marks'),
        align: 'center',
        sortValue: (row: SubjectRoutineItem) => Number(row.fullMarks) || 100,
        headerClassName: 'min-w-[130px] text-center',
        className: 'min-w-[130px] text-center align-middle',
        render: (row: SubjectRoutineItem) => {
          const count = row.components?.length || 0;
          const markLabels =
            row.components && row.components.length > 0
              ? row.components.map((c) => c.maxMarks).join('/')
              : `${row.fullMarks || 100}`;

          return (
            <div className="flex flex-col items-center justify-center gap-1 py-1">
              {/* Line 1: Full Marks */}
              <div
                className="inline-flex items-center justify-center gap-1 font-mono text-xs whitespace-nowrap"
                title={
                  row.passMarks
                    ? `Full Marks: ${row.fullMarks ?? 100} pts (Pass Mark: ${row.passMarks} pts)`
                    : `Full Marks: ${row.fullMarks ?? 100} pts`
                }
              >
                <span className="theme-text-primary font-bold text-xs">
                  {row.fullMarks ?? 100}
                </span>
                <span className="text-[11px] theme-text-secondary opacity-70">pts</span>
              </div>

              {/* Line 2: Breakdown */}
              {isBreakdownEnabled && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenComponentModal ? onOpenComponentModal(row) : onEditRow?.(row)
                  }
                  className="px-2 py-0.5 rounded-lg text-[10px] font-bold theme-bg-app hover:theme-bg-elevated/70 border-0 transition-all cursor-pointer truncate max-w-[125px] inline-flex items-center gap-1 shadow-2xs group whitespace-nowrap"
                >
                  <SparklesIcon className="w-3 h-3 theme-accent shrink-0 group-hover:rotate-12 transition-transform" />
                  <span className="truncate">
                    {count > 0 ? `${count}P (${markLabels})` : t('defaultLabel', 'Default')}
                  </span>
                </button>
              )}
            </div>
          );
        },
      },
    ];

    // ─── 6. Previous Exam Data (Conditionally shown before Breakdown) ─────
    if (isPreviousExamsEnabled) {
      list.push({
        key: 'previousExams',
        title: t('colPreviousExams', 'Previous Exams'),
        align: 'center',
        headerClassName: 'w-32 min-w-[110px] text-center',
        className: 'w-32 min-w-[110px] text-center align-middle',
        render: (row: SubjectRoutineItem) => {
          const rowPrevEnabled = row.previousExamsEnabled !== false;
          if (!rowPrevEnabled) {
            return (
              <div className="flex items-center justify-center py-1">
                <span className="text-[11px] px-2.5 py-0.5 rounded-full theme-bg-app theme-text-secondary border-0 opacity-75 italic">
                  {t('excluded', 'Excluded')}
                </span>
              </div>
            );
          }

          const prevExamsList = Array.isArray(row.previousExams) && row.previousExams.length > 0
            ? row.previousExams
            : activeExam?.previousExamsConfig?.exams || activeExam?.previousExams || [];
          
          const totalWeightPct = prevExamsList.reduce((acc: number, e: any) => acc + (Number(e.weightagePct) || 0), 0);
          const count = prevExamsList.length;

          return (
            <div className="flex items-center justify-center py-1">
              <button
                type="button"
                onClick={() => onEditRow?.(row)}
                className="px-2.5 py-1 rounded-xl text-xs font-bold theme-bg-app hover:theme-bg-elevated/70 border-0 transition-all cursor-pointer truncate max-w-[130px] inline-flex items-center gap-1.5 shadow-2xs group whitespace-nowrap"
              >
                <HistoryIcon className="w-3.5 h-3.5 theme-accent shrink-0 group-hover:rotate-45 transition-transform" />
                <span className="truncate">{count > 0 ? `${count} Terms (${totalWeightPct}%)` : t('defaultLabel', 'Default')}</span>
              </button>
            </div>
          );
        },
      });
    }

    // ─── 7. Actions (Matching background color, borderless) ─────────────────
    if (showActions) {
      list.push({
        key: 'actions',
        title: t('colActions', 'Actions'),
        sticky: false,
        align: 'center',
        headerClassName: 'w-12 min-w-[48px] text-center !bg-transparent',
        className: 'w-12 min-w-[48px] text-center align-middle !bg-transparent',
        render: (row: SubjectRoutineItem, idx?: number) => {
          const actions: ActionMenuItem[] = [];
          if (onEditRow) {
            actions.push({
              label: t('editRoutineRow', 'Edit Subject Routine'),
              icon: EditIcon,
              onClick: () => onEditRow(row),
            });
          }
          if (onDuplicateRow) {
            actions.push({
              label: t('duplicateRoutineRow', 'Duplicate Routine Row'),
              icon: CopyIcon,
              onClick: () => onDuplicateRow(row),
            });
          }
          if (onDeleteRow) {
            actions.push({
              label: t('deleteRoutineRow', 'Delete Routine Row'),
              icon: TrashIcon,
              danger: true,
              onClick: () => onDeleteRow(row.id),
            });
          }

          if (actions.length === 0) return null;

          return (
            <div
              className="flex items-center justify-center py-1"
              onClick={(e) => e.stopPropagation()}
            >
              <ActionMenu
                variant="ghost"
                buttonClassName="p-1.5 rounded-lg border-0 shadow-none hover:theme-bg-sub theme-text-secondary hover:theme-text-primary"
                actions={actions}
                align="right"
                ariaLabel={`Actions for row ${(idx ?? 0) + 1}`}
              />
            </div>
          );
        },
      });
    }

    return list;
  }, [isPreviousExamsEnabled, isBreakdownEnabled, activeExam, showActions, conflictMap, onEditRow, onOpenComponentModal, onDuplicateRow, onDeleteRow, t]);

  return (
    <DataTable
      columns={columns as any}
      data={filteredRows}
      keyExtractor={(item: SubjectRoutineItem) => item.id}
      showIndex={true}
      showSerial={true}
      selectable={selectable}
      selectedIds={selectedIds ? Array.from(selectedIds) : []}
      onSelectRow={onSelectRow}
      onSelectAll={onSelectAll}
      onRowClick={onEditRow ? (row: SubjectRoutineItem) => onEditRow(row) : undefined}
      emptyTitle={t('noRoutinesTitle', 'No Subject Routines Found')}
      emptySubMessage={t('noRoutinesSub', "Click 'Add Subject Routine' or 'Auto-Populate' to configure subject schedules.")}
      emptyIcon={BookOpenIcon}
      compact={false}
      headerPaddingClass="py-3.5 px-4 sm:px-5"
      cellPaddingClass="py-4 px-4 sm:px-5"
    />
  );
}
