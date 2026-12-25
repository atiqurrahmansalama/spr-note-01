import React, { useState } from 'react';
import MetricsGrid from '../../../../../components/ui/MetricsGrid';
import ActionMenu from '../../../../../components/ui/ActionMenu';
import ExamLifecycleModal from './ExamLifecycleModal';
import ExamLifecyclePipeline from './ExamLifecyclePipeline';
import {
  CalendarIcon,
  EditIcon,
  TrashIcon,
  BookOpenIcon,
  ClockIcon,
  ChartBarIcon,
  AcademicCapIcon,
  DepartmentIcon,
  CheckCircleIcon,
} from '../../../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../../../locales';
import { Exam } from '../types';
import {
  buildExamCardMetrics,
  getGroupedDepartmentSchedules,
} from '../utils';

export interface ExamSessionCardProps {
  exam: Exam;
  currentSubjects: any[];
  getExamTitle: (name: any) => string;
  onEdit: (exam: Exam) => void;
  onDelete: (exam: Exam) => void;
  onNavigateToMatrix: (examId: string) => void;
  onNavigateToMarkEntry?: (examId: string) => void;
  onNavigateToTabulation?: (examId: string) => void;
  onStatusChange: (examId: string, newStatus: string) => void;
}

/**
 * ExamSessionCard
 * Borderless soft-surface card displaying an examination session (Rule 14).
 */
export default function ExamSessionCard({
  exam,
  currentSubjects,
  getExamTitle,
  onEdit,
  onDelete,
  onNavigateToMatrix,
  onNavigateToMarkEntry,
  onNavigateToTabulation,
  onStatusChange,
}: ExamSessionCardProps) {
  const { t } = useExamSchedulesTranslation();
  const [isLifecycleModalOpen, setIsLifecycleModalOpen] = useState(false);
  const groupedDepartmentSchedules = getGroupedDepartmentSchedules(exam);

  return (
    <div className="@container space-y-3 text-start animate-fade-in">
      <div className="rounded-3xl border-0 ring-0 theme-bg-surface shadow-xs transition-shadow duration-200 hover:shadow-md overflow-hidden">
        {/* Card Main Body */}
        <div className="p-4 @[580px]:p-6 space-y-5">
          {/* Header Row: Identity, Code, Status & Top Actions */}
          <div className="flex items-start justify-between gap-3 sm:gap-4">
            <div className="flex items-start gap-3 sm:gap-3.5 min-w-0 flex-1">
              <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl theme-bg-accent-soft border-0 theme-accent flex items-center justify-center font-bold shrink-0 mt-0.5 shadow-2xs">
                <AcademicCapIcon className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>

              <div className="space-y-1 min-w-0 flex-1">
                {/* 1st Line: Title, Code, Academic Year & Semester */}
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base sm:text-lg font-bold theme-text-primary tracking-tight truncate">
                    {getExamTitle(exam.name)}
                  </h2>
                  <span className="text-xs font-mono font-medium theme-text-secondary opacity-75">
                    {exam.code}
                  </span>
                  <span className="text-xs theme-text-secondary opacity-30">|</span>
                  <span className="text-xs font-semibold theme-text-secondary">
                    {exam.academicYearName}
                    {exam.semesterName ? ` · ${exam.semesterName}` : ''}
                  </span>
                </div>

                {/* 2nd Line: Scope & Schedule Dates */}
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
                </div>
              </div>
            </div>

            {/* Top Right ActionMenu */}
            <div className="shrink-0 flex items-center self-start mt-0.5">
              <ActionMenu
                variant="ghost"
                actions={[
                  {
                    label: t('editExamination', 'Edit Examination'),
                    icon: EditIcon,
                    onClick: () => onEdit(exam),
                  },
                  {
                    label: t('subjectRoutineMatrix', 'Subject Routine Matrix'),
                    icon: BookOpenIcon,
                    onClick: () => onNavigateToMatrix(exam.id),
                  },
                  {
                    label: t('examLifecycle', 'Exam Lifecycle'),
                    icon: CheckCircleIcon,
                    onClick: () => setIsLifecycleModalOpen(true),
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
                  { divider: true },
                  {
                    label: t('deleteExamination', 'Delete Examination'),
                    icon: TrashIcon,
                    danger: true,
                    onClick: () => onDelete(exam),
                  },
                ]}
                align="right"
                ariaLabel={`Actions for ${getExamTitle(exam.name)}`}
              />
            </div>
          </div>

          {/* Policy & Key Specifications 4-Tile Borderless Grid */}
          <MetricsGrid
            cols={4}
            variant="sub"
            density="compact"
            items={buildExamCardMetrics(exam, currentSubjects.length)}
          />

          {/* Department Specific Date Windows Row (Borderless Soft Surface) */}
          {exam.isMultiDepartmentSchedule && groupedDepartmentSchedules.length > 0 && (
            <div className="p-3.5 rounded-2xl theme-bg-app border-0 space-y-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider theme-text-secondary">
                <DepartmentIcon className="w-3.5 h-3.5 theme-accent opacity-85 shrink-0" />
                <span>{t('departmentWindows', 'Department Windows')}</span>
              </div>
              <div className="grid grid-cols-1 @[560px]:grid-cols-2 gap-x-8 gap-y-3">
                {groupedDepartmentSchedules.map((group, gIdx) => (
                  <div
                    key={`${group.startDate}_${group.endDate}_${gIdx}`}
                    className="space-y-1 text-xs"
                  >
                    <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold theme-text-primary">
                      <CalendarIcon className="w-3.5 h-3.5 theme-accent opacity-85 shrink-0" />
                      <span>
                        {group.startDate} — {group.endDate}
                      </span>
                    </div>
                    <div className="space-y-0.5 ps-5">
                      {group.departments.map((deptName, dIdx) => (
                        <div
                          key={dIdx}
                          className="flex items-center gap-1.5 font-medium theme-text-secondary"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-main)] opacity-70 shrink-0" />
                          <span className="truncate">{deptName}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Lifecycle Management Stepper Footer (Borderless Soft Tint) */}
        <div className="px-4 @[580px]:px-6 py-3 theme-bg-app/55 border-0 flex items-center justify-between gap-3 text-xs">
          <ExamLifecyclePipeline status={exam.status} showLabel={true} />
        </div>
      </div>

      {/* Examination Lifecycle Management Modal */}
      <ExamLifecycleModal
        isOpen={isLifecycleModalOpen}
        onClose={() => setIsLifecycleModalOpen(false)}
        exam={exam}
        examTitle={getExamTitle(exam.name)}
        onStatusChange={onStatusChange}
      />
    </div>
  );
}


