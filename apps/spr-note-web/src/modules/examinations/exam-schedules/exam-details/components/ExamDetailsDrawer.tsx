import React, { useMemo } from 'react';
import CustomButton from '../../../../../components/ui/CustomButton';
import MetricsGrid from '../../../../../components/ui/MetricsGrid';
import {
  DrawerContainer,
  DrawerFooter,
  DrawerSection,
} from '../../../../../components/layout';
import {
  AcademicCapIcon,
  BookOpenIcon,
  CalendarIcon,
  ChartBarIcon,
  CheckCircleIcon,
  ClockIcon,
  DepartmentIcon,
  DocumentTextIcon,
  EditIcon,
  TrophyIcon,
} from '../../../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../../../locales';
import {
  countDateSpanDays,
  formatCleanRange,
  getShiftDurationMinutes,
} from '../../utils/examScheduleUtils';
import { Exam, SelectOption } from '../types';
import {
  EXAM_LIFECYCLE_STAGES,
  buildExamCardMetrics,
  getExamResultPublishDate,
  getLifecycleDateState,
  getNormalizedLifecycleDates,
  resolveEffectiveExamStatus,
} from '../utils';
import ExamLifecyclePipeline from './ExamLifecyclePipeline';

export interface ExamDetailsDrawerProps {
  exam: Exam;
  examTitle: string;
  subjectCount: number;
  classOptions?: SelectOption[];
  gradingSystemOptions?: SelectOption[];
  allExams?: Exam[];
  onEdit: (exam: Exam) => void;
  onOpenLifecycle: (exam: Exam) => void;
  onNavigateToMatrix: (examId: string) => void;
  onNavigateToMarkEntry?: (examId: string) => void;
  onNavigateToTabulation?: (examId: string) => void;
  onClose: () => void;
}

/**
 * ExamDetailsDrawer
 * Complete read-only inspection drawer displaying an examination session's
 * schedule, shifts, classes, department-specific windows, marks policy,
 * ranking rules, and 5-stage lifecycle timeline with effective dates.
 */
export default function ExamDetailsDrawer({
  exam,
  examTitle,
  subjectCount,
  classOptions = [],
  gradingSystemOptions = [],
  allExams = [],
  onEdit,
  onOpenLifecycle,
  onNavigateToMatrix,
  onNavigateToMarkEntry,
  onNavigateToTabulation,
  onClose,
}: ExamDetailsDrawerProps) {
  const { t, formatNumber } = useExamSchedulesTranslation();

  const effectiveStatus = useMemo(() => resolveEffectiveExamStatus(exam), [exam]);
  const effectiveStageDef =
    EXAM_LIFECYCLE_STAGES.find((s) => s.key === effectiveStatus) || EXAM_LIFECYCLE_STAGES[0];
  const lifecycleDates = useMemo(() => getNormalizedLifecycleDates(exam), [exam]);
  const publishDate = useMemo(() => getExamResultPublishDate(exam), [exam]);

  const totalDays = countDateSpanDays(exam.startDate, exam.endDate);
  const gapCount = Array.isArray(exam.scheduleDays)
    ? exam.scheduleDays.filter((d) => d.type === 'PREPARATION_GAP' || d.type === 'EXAM_BREAK')
        .length
    : 0;

  const classLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    classOptions.forEach((c) => map.set(String(c.value), c.label));
    return map;
  }, [classOptions]);

  const gradingLabel = useMemo(() => {
    const found = gradingSystemOptions.find(
      (g) => String(g.value) === String(exam.gradingSystemId)
    );
    return found?.label || exam.gradingSystemId || t('detailsNotSet', 'Not set');
  }, [gradingSystemOptions, exam.gradingSystemId, t]);

  const enabledDepartmentSchedules = useMemo(() => {
    if (!exam.isMultiDepartmentSchedule || !Array.isArray(exam.departmentSchedules)) return [];
    return exam.departmentSchedules.filter((ds) => ds.enabled !== false);
  }, [exam]);

  const formatDurationLabel = (mins: number) => {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h > 0 && m > 0) {
      return t('examFormShiftDurationHoursMins', '{h}h {m}m', {
        h: formatNumber(h, { useGrouping: false }),
        m: formatNumber(m, { useGrouping: false }),
      });
    }
    if (h > 0) {
      return t('examFormShiftDurationHours', '{h}h', {
        h: formatNumber(h, { useGrouping: false }),
      });
    }
    return t('examFormShiftDurationMins', '{m}m', {
      m: formatNumber(m, { useGrouping: false }),
    });
  };

  const components = Array.isArray(exam.defaultComponents) ? exam.defaultComponents : [];
  const fullMarks = Number(exam.defaultFullMarks || exam.targetFullMarks || 100);
  const priorExams = exam.previousExamsConfig?.enabled
    ? exam.previousExamsConfig.exams || []
    : [];

  return (
    <DrawerContainer padding="none" spacing="none">
      <div className="@container flex flex-col gap-5 pt-1 pb-2 text-start">
        {/* Hero Overview Surface */}
        <div className="p-4 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-3.5">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0">
              <AcademicCapIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-bold theme-text-primary tracking-tight">
                  {examTitle}
                </h3>
                {exam.code && (
                  <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-lg theme-bg-app theme-text-secondary">
                    {exam.code}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap text-xs theme-text-secondary">
                <span>
                  {exam.academicYearName}
                  {exam.semesterName ? ` · ${exam.semesterName}` : ''}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold theme-bg-accent-soft theme-accent">
                  {t(effectiveStageDef.titleKey, effectiveStageDef.defaultTitle)}
                </span>
                {publishDate && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold theme-bg-app theme-text-primary">
                    {t('lifecycleResultPublishLabel', 'Result Publish Date')}: {publishDate}
                  </span>
                )}
              </div>
            </div>
          </div>

          <ExamLifecyclePipeline exam={exam} />
        </div>

        {/* Quick Actions Strip */}
        <div className="space-y-2">
          <div className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary px-1">
            {t('detailsQuickActions', 'Quick Actions')}
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <CustomButton
              type="button"
              variant="card"
              size="xs"
              icon={EditIcon}
              onClick={() => onEdit(exam)}
            >
              {t('editExamination', 'Edit Examination')}
            </CustomButton>
            <CustomButton
              type="button"
              variant="card"
              size="xs"
              icon={CheckCircleIcon}
              onClick={() => onOpenLifecycle(exam)}
            >
              {t('examLifecycle', 'Exam Lifecycle')}
            </CustomButton>
            <CustomButton
              type="button"
              variant="card"
              size="xs"
              icon={BookOpenIcon}
              onClick={() => onNavigateToMatrix(exam.id)}
            >
              {t('subjectRoutineMatrix', 'Subject Routine Matrix')}
            </CustomButton>
            {onNavigateToMarkEntry && (
              <CustomButton
                type="button"
                variant="card"
                size="xs"
                icon={EditIcon}
                onClick={() => onNavigateToMarkEntry(exam.id)}
              >
                {t('markEntry', 'Mark Entry')}
              </CustomButton>
            )}
            {onNavigateToTabulation && (
              <CustomButton
                type="button"
                variant="card"
                size="xs"
                icon={ChartBarIcon}
                onClick={() => onNavigateToTabulation(exam.id)}
              >
                {t('tabulationLedger', 'Tabulation Ledger')}
              </CustomButton>
            )}
          </div>
        </div>

        {/* 4-Tile KPI Metrics */}
        <MetricsGrid
          cols={4}
          variant="surface"
          density="compact"
          items={buildExamCardMetrics(exam, subjectCount)}
        />

        {/* Section 1: Schedule & Shifts */}
        <DrawerSection
          icon={CalendarIcon}
          title={t('detailsScheduleSection', 'Schedule & Shifts')}
          className="!pt-0"
        >
          <div className="space-y-3">
            <div className="grid grid-cols-1 @[460px]:grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-2xl theme-bg-surface shadow-2xs">
                <div className="text-[10px] font-bold uppercase theme-text-secondary">
                  {t('detailsExamDates', 'Exam Date Range')}
                </div>
                <div className="font-mono font-bold theme-text-primary mt-0.5">
                  {exam.startDate || '-'} — {exam.endDate || '-'}
                </div>
                {totalDays > 0 && (
                  <div className="text-[10px] theme-accent font-semibold mt-0.5">
                    {t('examFormDurationDays', '{days} days', {
                      days: formatNumber(totalDays, { useGrouping: false }),
                    })}
                    {gapCount > 0
                      ? ` · ${formatNumber(gapCount, { useGrouping: false })} ${t(
                          'detailsStudyGaps',
                          'Study Gaps'
                        )}`
                      : ''}
                  </div>
                )}
              </div>
              <div className="p-3 rounded-2xl theme-bg-surface shadow-2xs">
                <div className="text-[10px] font-bold uppercase theme-text-secondary">
                  {t('detailsPrepDates', 'Preparation Range')}
                </div>
                <div className="font-mono font-bold theme-text-primary mt-0.5">
                  {exam.prepStartDate && exam.prepEndDate
                    ? `${exam.prepStartDate} — ${exam.prepEndDate}`
                    : t('detailsNotSet', 'Not set')}
                </div>
              </div>
            </div>

            {/* Shifts */}
            <div className="p-3.5 rounded-2xl theme-bg-surface shadow-2xs space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary flex items-center gap-1.5">
                <ClockIcon className="w-3.5 h-3.5 theme-accent" />
                <span>{t('detailsShiftsTitle', 'Configured Shifts')}</span>
              </div>
              {Array.isArray(exam.shifts) && exam.shifts.length > 0 ? (
                <div className="space-y-1.5">
                  {exam.shifts.map((shift, idx) => {
                    const dur = getShiftDurationMinutes(shift.startTime, shift.endTime);
                    return (
                      <div
                        key={shift.id || idx}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl theme-bg-app text-xs"
                      >
                        <span className="font-bold theme-text-primary truncate">
                          {shift.name ||
                            t('examFormShiftFallback', 'Shift {index}', { index: idx + 1 })}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono text-[11px] font-semibold theme-text-secondary">
                            {formatCleanRange(shift.startTime, shift.endTime)}
                          </span>
                          {dur !== null && dur > 0 && (
                            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md theme-bg-surface theme-accent">
                              {formatDurationLabel(dur)}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs theme-text-secondary">
                  {t('detailsNoShifts', 'No shifts configured.')}
                </p>
              )}
            </div>

            {exam.description && (
              <div className="p-3.5 rounded-2xl theme-bg-surface shadow-2xs space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary flex items-center gap-1.5">
                  <DocumentTextIcon className="w-3.5 h-3.5 theme-accent" />
                  <span>{t('detailsDescription', 'Instructions & Remarks')}</span>
                </div>
                <p className="text-xs theme-text-secondary leading-relaxed whitespace-pre-wrap">
                  {exam.description}
                </p>
              </div>
            )}
          </div>
        </DrawerSection>

        {/* Section 2: Departments & Participating Classes */}
        <DrawerSection
          icon={DepartmentIcon}
          title={t('detailsScopeSection', 'Departments & Participating Classes')}
        >
          <div className="space-y-3">
            <div className="p-3.5 rounded-2xl theme-bg-surface shadow-2xs space-y-2.5">
              <div className="text-xs font-bold theme-text-primary">
                {exam.departmentName || t('allDeptsScope', 'All Departments')}
              </div>
              {Array.isArray(exam.targetClassIds) && exam.targetClassIds.length > 0 ? (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {exam.targetClassIds.map((clsId) => (
                    <span
                      key={clsId}
                      className="px-2.5 py-1 rounded-xl theme-bg-app text-[11px] font-semibold theme-text-primary"
                    >
                      {classLabelMap.get(String(clsId)) || clsId}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs theme-text-secondary">
                  {t('detailsNoClasses', 'No classes assigned.')}
                </p>
              )}
            </div>

            {enabledDepartmentSchedules.length > 0 && (
              <div className="space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary px-1">
                  {t('detailsDeptWindowsTitle', 'Department-Specific Windows')}
                </div>
                {enabledDepartmentSchedules.map((ds) => (
                  <div
                    key={ds.departmentId}
                    className="p-3.5 rounded-2xl theme-bg-surface shadow-2xs space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-bold theme-text-primary">{ds.departmentName}</span>
                      <span className="font-mono text-[11px] font-semibold theme-accent">
                        {ds.startDate || exam.startDate} — {ds.endDate || exam.endDate}
                      </span>
                    </div>
                    {ds.prepStartDate && ds.prepEndDate && (
                      <div className="text-[11px] theme-text-secondary font-mono">
                        {t('detailsPrepDates', 'Preparation Range')}: {ds.prepStartDate} —{' '}
                        {ds.prepEndDate}
                      </div>
                    )}
                    {Array.isArray(ds.shifts) && ds.shifts.length > 0 && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {ds.shifts.map((s, sIdx) => (
                          <span
                            key={s.id || sIdx}
                            className="px-2 py-0.5 rounded-lg theme-bg-app text-[10px] font-mono theme-text-secondary"
                          >
                            {s.name}: {formatCleanRange(s.startTime, s.endTime)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </DrawerSection>

        {/* Section 3: Evaluation Policy & Ranking */}
        <DrawerSection
          icon={TrophyIcon}
          title={t('detailsEvaluationSection', 'Evaluation Policy & Ranking')}
        >
          <div className="space-y-3">
            {/* Marks Breakdown */}
            <div className="p-3.5 rounded-2xl theme-bg-surface shadow-2xs space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary">
                  {t('detailsMarksBreakdown', 'Marks Breakdown')}
                </span>
                <span className="font-mono font-bold theme-accent">
                  {formatNumber(fullMarks, { useGrouping: false })}{' '}
                  {t('examFormPtsSuffix', 'pts')}
                </span>
              </div>
              {components.length > 0 && (
                <div className="space-y-1.5">
                  {components.map((c, idx) => (
                    <div
                      key={c.id || idx}
                      className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl theme-bg-app"
                    >
                      <span className="font-semibold theme-text-primary">{c.name}</span>
                      <span className="font-mono font-bold theme-text-secondary">
                        {formatNumber(Number(c.maxMarks) || 0, { useGrouping: false })}{' '}
                        {t('examFormPtsSuffix', 'pts')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <div className="pt-1 flex items-center justify-between text-[11px] theme-text-secondary">
                <span>{t('detailsGradingPolicy', 'Grading Policy')}</span>
                <span className="font-bold theme-text-primary">{gradingLabel}</span>
              </div>
            </div>

            {/* Weightage Split */}
            <div className="p-3.5 rounded-2xl theme-bg-surface shadow-2xs space-y-2 text-xs">
              <div className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary">
                {t('detailsWeightageSplit', 'Weightage Split')}
              </div>
              <div className="grid grid-cols-2 @[460px]:grid-cols-4 gap-2">
                <div className="p-2 rounded-xl theme-bg-app">
                  <div className="text-[10px] theme-text-secondary">
                    {t('detailsDailyCa', 'Daily Classroom')}
                  </div>
                  <div className="font-mono font-bold theme-text-primary">
                    {formatNumber(
                      exam.caWeightage?.enabled && exam.caWeightage?.dailyEnabled
                        ? exam.caWeightage.dailyClassroomPct
                        : 0,
                      { useGrouping: false }
                    )}
                    %
                  </div>
                </div>
                <div className="p-2 rounded-xl theme-bg-app">
                  <div className="text-[10px] theme-text-secondary">
                    {t('detailsAttendance', 'Attendance')}
                  </div>
                  <div className="font-mono font-bold theme-text-primary">
                    {formatNumber(
                      exam.caWeightage?.enabled && exam.caWeightage?.attendanceEnabled
                        ? exam.caWeightage.attendancePct
                        : 0,
                      { useGrouping: false }
                    )}
                    %
                  </div>
                </div>
                <div className="p-2 rounded-xl theme-bg-app">
                  <div className="text-[10px] theme-text-secondary">
                    {t('detailsPriorExams', 'Previous Exams')}
                  </div>
                  <div className="font-mono font-bold theme-text-primary">
                    {formatNumber(
                      priorExams.reduce((acc, p) => acc + (Number(p.weightagePct) || 0), 0),
                      { useGrouping: false }
                    )}
                    %
                  </div>
                </div>
                <div className="p-2 rounded-xl theme-bg-app">
                  <div className="text-[10px] theme-text-secondary">
                    {t('detailsCurrentExam', 'Current Exam')}
                  </div>
                  <div className="font-mono font-bold theme-accent">
                    {formatNumber(
                      exam.caWeightage?.enabled || priorExams.length > 0
                        ? exam.caWeightage?.examPct ?? 100
                        : 100,
                      { useGrouping: false }
                    )}
                    %
                  </div>
                </div>
              </div>
              {priorExams.length > 0 && (
                <div className="space-y-1 pt-1">
                  {priorExams.map((pe, idx) => {
                    const matched = allExams.find((e) => String(e.id) === String(pe.examId));
                    const title =
                      typeof matched?.name === 'string'
                        ? matched.name
                        : matched?.name?.en || pe.examId;
                    return (
                      <div
                        key={pe.id || idx}
                        className="flex items-center justify-between text-[11px] px-2 py-1 rounded-lg theme-bg-app"
                      >
                        <span className="truncate theme-text-primary">{title}</span>
                        <span className="font-mono font-bold theme-accent shrink-0">
                          {formatNumber(Number(pe.weightagePct) || 0, { useGrouping: false })}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Ranking Rules */}
            <div className="grid grid-cols-1 @[460px]:grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-2xl theme-bg-surface shadow-2xs">
                <div className="text-[10px] font-bold uppercase theme-text-secondary">
                  {t('examFormRankingScopeLabel', 'Ranking Scope')}
                </div>
                <div className="font-semibold theme-text-primary mt-0.5">
                  {exam.rankingConfig?.scope === 'CLASS_ONLY'
                    ? t('examFormRankingClassOnly', 'Class Overall Position Only')
                    : t('examFormRankingClassSection', 'Class & Section Positions')}
                </div>
              </div>
              <div className="p-3 rounded-2xl theme-bg-surface shadow-2xs">
                <div className="text-[10px] font-bold uppercase theme-text-secondary">
                  {t('examFormFailRuleLabel', 'Failed Subject Rule')}
                </div>
                <div className="font-semibold theme-text-primary mt-0.5">
                  {exam.rankingConfig?.failSubjectRule === 'NORMAL'
                    ? t('examFormFailNormal', 'Rank by Total Marks Regardless of Fails')
                    : t('examFormFailExclude', 'Exclude Failed Students from Merit List')}
                </div>
              </div>
            </div>
          </div>
        </DrawerSection>

        {/* Section 4: 5-Stage Lifecycle Timeline */}
        <DrawerSection
          icon={CheckCircleIcon}
          title={t('detailsLifecycleSection', 'Lifecycle Timeline & Dates')}
          headerRight={
            <CustomButton
              type="button"
              variant="ghost"
              size="xs"
              icon={EditIcon}
              onClick={() => onOpenLifecycle(exam)}
              className="theme-accent"
            >
              {t('detailsManageLifecycle', 'Manage Lifecycle')}
            </CustomButton>
          }
        >
          <div className="space-y-2">
            {EXAM_LIFECYCLE_STAGES.map((stage) => {
              const Icon = stage.icon;
              const dt = lifecycleDates[stage.key] || '';
              const dateState = getLifecycleDateState(stage.key, effectiveStatus, dt);
              const isActive = stage.key === effectiveStatus;

              return (
                <div
                  key={stage.key}
                  className={`p-3 rounded-2xl flex items-center justify-between gap-3 text-xs ${
                    isActive
                      ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25'
                      : 'theme-bg-surface shadow-2xs'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                        isActive
                          ? 'theme-bg-surface theme-accent'
                          : 'theme-bg-app theme-text-secondary'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold theme-text-primary truncate">
                        {t(stage.titleKey, stage.defaultTitle)}
                      </div>
                      <div className="text-[10px] theme-text-secondary truncate">
                        {t(stage.dateLabelKey, stage.defaultDateLabel)}
                      </div>
                    </div>
                  </div>
                  <div className="text-end shrink-0">
                    <div className="font-mono text-[11px] font-bold theme-text-primary">
                      {dt || t('detailsNotSet', 'Not set')}
                    </div>
                    {dateState !== 'none' && (
                      <div
                        className={`text-[10px] font-bold ${
                          dateState === 'active'
                            ? 'theme-accent'
                            : dateState === 'scheduled'
                            ? 'theme-warning'
                            : 'theme-text-secondary'
                        }`}
                      >
                        {dateState === 'active'
                          ? t('lifecycleDateStateActive', 'Active')
                          : dateState === 'scheduled'
                          ? t('lifecycleDateStateScheduled', 'Scheduled')
                          : t('lifecycleDateStatePassed', 'Reached')}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </DrawerSection>

        <DrawerFooter className="!mt-2 !pt-4 border-t-0" showAutoSave={false}>
          <div className="flex items-center justify-between gap-3 w-full">
            <CustomButton type="button" variant="card" size="md" onClick={onClose}>
              {t('examFormCancel', 'Cancel')}
            </CustomButton>
            <CustomButton
              type="button"
              variant="primary"
              size="md"
              icon={EditIcon}
              onClick={() => onEdit(exam)}
            >
              {t('editExamination', 'Edit Examination')}
            </CustomButton>
          </div>
        </DrawerFooter>
      </div>
    </DrawerContainer>
  );
}
