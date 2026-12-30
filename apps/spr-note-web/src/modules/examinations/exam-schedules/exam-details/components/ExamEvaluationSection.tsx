import React, { useMemo } from 'react';
import CustomInput from '../../../../../components/ui/custom-input';
import CustomSelect from '../../../../../components/ui/CustomSelect';
import CustomButton from '../../../../../components/ui/CustomButton';
import EmptyState from '../../../../../components/ui/EmptyState';
import { DrawerSection } from '../../../../../components/layout';
import {
  AlertCircleIcon,
  BookOpenIcon,
  CheckCircleIcon,
  HistoryIcon,
  PlusIcon,
  RefreshIcon,
  SparklesIcon,
  TrashIcon,
  TrophyIcon,
} from '../../../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../../../locales';
import { ExamEvaluationSectionProps, RankingScope, FailSubjectRule } from '../types';
import {
  ExamFormToggleCard,
  ExamToggleSwitch,
} from './ExamFormToggleCard';

/**
 * ExamEvaluationSection
 * Step 3: Live Weightage Split, Marks Breakdown Presets & Auto-Scale,
 * Continuous Assessment (CA), Previous Exam Merger (with independent Term Exam weight),
 * Merit Ranking Rules, and Final Session Ready Summary.
 */
export default function ExamEvaluationSection({
  breakdownEnabled = true,
  onBreakdownEnabledChange,
  targetFullMarks = 100,
  onTargetFullMarksChange,
  components = [],
  onAddComponent,
  onRemoveComponent,
  onUpdateComponent,
  onAutoScaleComponents,
  onApplyBreakdownPreset,

  caEnabled = false,
  onCaEnabledChange,
  dailyEnabled = true,
  onDailyEnabledChange,
  attendanceEnabled = true,
  onAttendanceEnabledChange,
  examWeightageEnabled = true,
  onExamWeightageEnabledChange,
  dailyClassroomPct = 10,
  attendancePct = 10,
  examPct = 80,
  onCaChange,
  onAutoBalanceCa,

  previousExamsEnabled = false,
  onPreviousExamsEnabledChange,
  previousExams = [],
  onAddPreviousExam,
  onRemovePreviousExam,
  onUpdatePreviousExam,
  otherExamsOptions = [],

  rankingScope = 'CLASS_AND_SECTION',
  onRankingScopeChange,
  failSubjectRule = 'EXCLUDE_FROM_MERIT',
  onFailSubjectRuleChange,
  reviewSummary,
  errors,
}: ExamEvaluationSectionProps) {
  const { t, formatNumber } = useExamSchedulesTranslation();

  const rankingScopeOptions = useMemo(
    () => [
      {
        value: 'CLASS_AND_SECTION',
        label: t('examFormRankingClassSection', 'Class & Section Positions'),
      },
      {
        value: 'CLASS_ONLY',
        label: t('examFormRankingClassOnly', 'Class Overall Position Only'),
      },
    ],
    [t]
  );

  const failedSubjectRuleOptions = useMemo(
    () => [
      {
        value: 'EXCLUDE_FROM_MERIT',
        label: t('examFormFailExclude', 'Exclude Failed Students from Merit List'),
      },
      {
        value: 'NORMAL',
        label: t('examFormFailNormal', 'Rank by Total Marks Regardless of Fails'),
      },
    ],
    [t]
  );

  const componentsTotalMarks = useMemo(
    () => components.reduce((acc, c) => acc + (Number(c.maxMarks) || 0), 0),
    [components]
  );

  const parsedTargetMarks = Number(targetFullMarks) || 0;
  const isBalanced = Number(componentsTotalMarks) === parsedTargetMarks;

  const hasWeightedMode = caEnabled || previousExamsEnabled;
  const activeDailyPct = caEnabled && dailyEnabled ? Number(dailyClassroomPct) || 0 : 0;
  const activeAttendancePct = caEnabled && attendanceEnabled ? Number(attendancePct) || 0 : 0;
  const previousExamsTotalPct = useMemo(() => {
    if (!previousExamsEnabled || !Array.isArray(previousExams)) return 0;
    return previousExams.reduce((sum, e) => sum + (Number(e.weightagePct) || 0), 0);
  }, [previousExamsEnabled, previousExams]);

  const activeExamPct = hasWeightedMode
    ? examWeightageEnabled
      ? Number(examPct) || 0
      : 0
    : 100;

  const totalWeightage =
    activeDailyPct + activeAttendancePct + previousExamsTotalPct + activeExamPct;
  const isWeightageBalanced = totalWeightage === 100;
  const ptsSuffix = t('examFormPtsSuffix', 'pts');

  const handleAutoBalance = () => {
    if (onAutoBalanceCa) {
      onAutoBalanceCa();
    } else {
      const remainder = Math.max(
        0,
        100 - activeDailyPct - activeAttendancePct - previousExamsTotalPct
      );
      onCaChange('exam', remainder);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Live Final Result Weightage Distribution Summary */}
      <div className="p-4 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
            {t('examFormEvalSummaryTitle', 'Final Result Weightage Split')}
          </span>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold border-0 ${
              isWeightageBalanced
                ? 'theme-bg-accent-soft theme-accent'
                : 'theme-bg-danger-soft theme-danger'
            }`}
          >
            {isWeightageBalanced
              ? t('examFormEvalBalanced', 'Balanced 100%')
              : t('examFormEvalUnbalanced', '{total}% / 100%', {
                  total: formatNumber(totalWeightage, { useGrouping: false }),
                })}
          </span>
        </div>

        {/* Multi-segment soft progress bar */}
        <div className="w-full h-2.5 rounded-full theme-bg-app overflow-hidden flex gap-0.5">
          {activeDailyPct > 0 && (
            <div
              className="h-full bg-emerald-500 transition-all duration-300 first:rounded-s-full last:rounded-e-full"
              style={{ width: `${Math.min(100, activeDailyPct)}%` }}
            />
          )}
          {activeAttendancePct > 0 && (
            <div
              className="h-full bg-sky-500 transition-all duration-300 first:rounded-s-full last:rounded-e-full"
              style={{ width: `${Math.min(100, activeAttendancePct)}%` }}
            />
          )}
          {previousExamsTotalPct > 0 && (
            <div
              className="h-full bg-amber-500 transition-all duration-300 first:rounded-s-full last:rounded-e-full"
              style={{ width: `${Math.min(100, previousExamsTotalPct)}%` }}
            />
          )}
          {activeExamPct > 0 && (
            <div
              className="h-full theme-bg-accent transition-all duration-300 first:rounded-s-full last:rounded-e-full"
              style={{ width: `${Math.min(100, activeExamPct)}%` }}
            />
          )}
        </div>

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-3 flex-wrap text-[11px] font-medium theme-text-secondary">
            {activeDailyPct > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                {t('examFormEvalDailyShort', 'Daily')}:{' '}
                <strong className="theme-text-primary font-mono">
                  {formatNumber(activeDailyPct, { useGrouping: false })}%
                </strong>
              </span>
            )}
            {activeAttendancePct > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-sky-500 shrink-0" />
                {t('examFormEvalAttendanceShort', 'Attendance')}:{' '}
                <strong className="theme-text-primary font-mono">
                  {formatNumber(activeAttendancePct, { useGrouping: false })}%
                </strong>
              </span>
            )}
            {previousExamsTotalPct > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                {t('examFormEvalPreviousShort', 'Prior Exams')}:{' '}
                <strong className="theme-text-primary font-mono">
                  {formatNumber(previousExamsTotalPct, { useGrouping: false })}%
                </strong>
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full theme-bg-accent shrink-0" />
              {t('examFormEvalTermShort', 'Term Exam')}:{' '}
              <strong className="theme-text-primary font-mono">
                {formatNumber(activeExamPct, { useGrouping: false })}%
              </strong>
            </span>
          </div>

          {hasWeightedMode && !isWeightageBalanced && (
            <CustomButton
              type="button"
              variant="ghost"
              size="xs"
              icon={RefreshIcon}
              onClick={handleAutoBalance}
              className="theme-accent shrink-0"
            >
              {t('examFormAutoBalance', 'Auto-Balance to 100%')}
            </CustomButton>
          )}
        </div>
      </div>

      {/* Sub-Section 1: Marks Breakdown Template */}
      <DrawerSection
        icon={BookOpenIcon}
        title={t('examFormBreakdownTitle', 'Marks Breakdown Template')}
        badge={
          hasWeightedMode
            ? t('examFormSyncedWithCa', 'Synced ({pct}% Final Weight)', {
                pct: formatNumber(activeExamPct, { useGrouping: false }),
              })
            : null
        }
        className="!pt-0"
      >

        {/* Full Marks Baseline Row */}
        <div className="p-4 rounded-2xl theme-bg-surface border-0 space-y-3 shadow-xs">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <span className="text-xs font-bold theme-text-primary block">
                {t('examFormFullMarksLabel', 'Full Marks Scale')}
              </span>
              <span className="text-[11px] theme-text-secondary block mt-0.5">
                {t(
                  'examFormFullMarksDesc',
                  'Default maximum marks per subject for this examination.'
                )}
              </span>
            </div>
            <div className="w-32 shrink-0">
              <CustomInput
                type="number"
                min={1}
                max={1000}
                allowDecimals={false}
                suffix={ptsSuffix}
                value={targetFullMarks}
                onChange={onTargetFullMarksChange}
                required
              />
            </div>
          </div>

          {/* Quick Breakdown Presets */}
          {onApplyBreakdownPreset && (
            <div className="flex items-center gap-1.5 flex-wrap pt-1">
              {(
                [
                  ['written_oral', t('examFormPresetWrittenOral', 'Written + Oral (70/30)')],
                  ['written_mcq', t('examFormPresetWrittenMcq', 'Written + MCQ (80/20)')],
                  [
                    'written_mcq_practical',
                    t('examFormPresetWrittenMcqPrac', 'Written + MCQ + Practical'),
                  ],
                  ['single', t('examFormPresetSingleTotal', 'Single Total (100%)')],
                ] as const
              ).map(([presetKey, presetLabel]) => (
                <button
                  key={presetKey}
                  type="button"
                  onClick={() => onApplyBreakdownPreset(presetKey)}
                  className="px-2.5 py-1 rounded-xl text-[10.5px] font-semibold theme-bg-app hover:bg-[var(--accent-main)]/15 theme-text-secondary hover:theme-accent transition-colors border-0 cursor-pointer"
                >
                  {presetLabel}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Enable Assessment Components Breakdown */}
        <ExamFormToggleCard
          title={t('examFormBreakdownToggleTitle', 'Enable Assessment Components')}
          description={t(
            'examFormBreakdownToggleDesc',
            'Split full marks into Written, Oral, MCQ, or Practical components.'
          )}
          checked={breakdownEnabled}
          onChange={onBreakdownEnabledChange}
          action={
            breakdownEnabled ? (
              <CustomButton
                type="button"
                variant="surface"
                size="xs"
                icon={PlusIcon}
                onClick={onAddComponent}
                className="border-0 ring-0 theme-bg-surface shrink-0"
              >
                {t('examFormAddComponent', 'Add Component')}
              </CustomButton>
            ) : undefined
          }
        />

        {errors?.components && (
          <div className="p-3 rounded-2xl theme-bg-danger-soft theme-danger text-xs font-medium flex items-center gap-2">
            <AlertCircleIcon className="w-4 h-4 shrink-0" />
            <span>{errors.components}</span>
          </div>
        )}

        {breakdownEnabled && (
          <div className="space-y-2.5 animate-fade-in">
            {components.map((comp, idx) => {
              const compMarks = Number(comp.maxMarks) || 0;
              const effectivePct =
                hasWeightedMode && parsedTargetMarks > 0
                  ? ((compMarks / parsedTargetMarks) * activeExamPct).toFixed(1)
                  : null;

              return (
                <div
                  key={comp.id || `comp-${idx}`}
                  className="p-4 rounded-2xl theme-bg-surface border-0 space-y-3 shadow-xs animate-fade-in"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 flex-wrap">
                      <span className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold theme-bg-accent-soft theme-accent shrink-0">
                        {formatNumber(idx + 1, { useGrouping: false })}
                      </span>
                      <span className="text-xs font-bold theme-text-primary">
                        {t('examFormComponentLabel', 'Component {index}', {
                          index: formatNumber(idx + 1, { useGrouping: false }),
                        })}
                      </span>
                      {effectivePct !== null && (
                        <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full theme-bg-app theme-accent">
                          {t('examFormEffectiveWeight', 'Effective: {pct}%', {
                            pct: effectivePct,
                          })}
                        </span>
                      )}
                    </div>

                    {components.length > 1 && (
                      <CustomButton
                        type="button"
                        variant="ghost"
                        size="xs"
                        icon={TrashIcon}
                        onClick={() => onRemoveComponent(idx)}
                        className="hover:theme-danger shrink-0"
                      >
                        {t('examFormRemove', 'Remove')}
                      </CustomButton>
                    )}
                  </div>

                  <div className="grid grid-cols-1 @[480px]:grid-cols-3 gap-3">
                    <div className="@[480px]:col-span-2">
                      <CustomInput
                        label={t('examFormComponentTitleLabel', 'Component Title')}
                        placeholder={t(
                          'examFormComponentTitlePlaceholder',
                          'e.g. Written, Oral, MCQ, Practical'
                        )}
                        value={comp.name}
                        onChange={(val: string) => onUpdateComponent(idx, 'name', val)}
                        required
                      />
                    </div>
                    <CustomInput
                      label={t('examFormMaxMarksLabel', 'Max Marks')}
                      type="number"
                      min={0}
                      max={1000}
                      allowDecimals={false}
                      suffix={ptsSuffix}
                      value={comp.maxMarks}
                      onChange={(val: any) => onUpdateComponent(idx, 'maxMarks', val)}
                      required
                    />
                  </div>
                </div>
              );
            })}

            <div className="flex items-center justify-between gap-2 flex-wrap text-xs px-2 pt-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold theme-text-secondary">
                  {t('examFormComponentsSum', 'Components Sum')}
                </span>
                {!isBalanced && onAutoScaleComponents && (
                  <CustomButton
                    type="button"
                    variant="ghost"
                    size="xs"
                    icon={RefreshIcon}
                    onClick={onAutoScaleComponents}
                    className="theme-accent"
                  >
                    {t('examFormAutoScale', 'Auto-Scale')}
                  </CustomButton>
                )}
              </div>
              <span
                className={`font-bold px-3 py-1 rounded-full font-mono text-[11px] border-0 ${
                  isBalanced
                    ? 'theme-bg-accent-soft theme-accent'
                    : 'theme-bg-danger-soft theme-danger'
                }`}
              >
                {formatNumber(componentsTotalMarks, { useGrouping: false })} /{' '}
                {formatNumber(parsedTargetMarks, { useGrouping: false })} {ptsSuffix}
                {!isBalanced && ` - ${t('examFormMustEqualFullMarks', 'Must equal Full Marks')}`}
              </span>
            </div>
          </div>
        )}
      </DrawerSection>

      {/* Sub-Section 2: Continuous Assessment (CA) Weightage */}
      <DrawerSection
        icon={SparklesIcon}
        title={t('examFormCaTitle', 'Continuous Assessment (CA)')}
      >

        <ExamFormToggleCard
          title={t('examFormCaToggleTitle', 'Enable CA Weightage')}
          description={t(
            'examFormCaToggleDesc',
            'Merge daily classroom scores and attendance percentage into final results.'
          )}
          checked={caEnabled}
          onChange={onCaEnabledChange}
        />

        {caEnabled && (
          <div className="grid grid-cols-1 @[480px]:grid-cols-3 gap-3 animate-fade-in">
            {/* Daily Performance */}
            <div
              className={`p-3.5 rounded-2xl theme-bg-surface border-0 shadow-xs space-y-3 transition-opacity ${
                !dailyEnabled ? 'opacity-60' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold theme-text-primary truncate">
                  {t('examFormDailyPerfLabel', 'Daily Performance')}
                </span>
                <ExamToggleSwitch
                  size="sm"
                  checked={dailyEnabled}
                  onChange={onDailyEnabledChange}
                  ariaLabel={t('examFormDailyPerfLabel', 'Daily Performance')}
                />
              </div>
              <CustomInput
                type="number"
                min={0}
                max={100}
                allowDecimals={false}
                suffix="%"
                disabled={!dailyEnabled}
                value={dailyEnabled ? dailyClassroomPct : 0}
                onChange={(val: any) => onCaChange('daily', val)}
              />
            </div>

            {/* Attendance */}
            <div
              className={`p-3.5 rounded-2xl theme-bg-surface border-0 shadow-xs space-y-3 transition-opacity ${
                !attendanceEnabled ? 'opacity-60' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold theme-text-primary truncate">
                  {t('examFormAttendanceLabel', 'Attendance')}
                </span>
                <ExamToggleSwitch
                  size="sm"
                  checked={attendanceEnabled}
                  onChange={onAttendanceEnabledChange}
                  ariaLabel={t('examFormAttendanceLabel', 'Attendance')}
                />
              </div>
              <CustomInput
                type="number"
                min={0}
                max={100}
                allowDecimals={false}
                suffix="%"
                disabled={!attendanceEnabled}
                value={attendanceEnabled ? attendancePct : 0}
                onChange={(val: any) => onCaChange('attendance', val)}
              />
            </div>

            {/* Term Exam */}
            <div
              className={`p-3.5 rounded-2xl theme-bg-surface border-0 shadow-xs space-y-3 transition-opacity ${
                !examWeightageEnabled ? 'opacity-60' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold theme-text-primary truncate">
                  {t('examFormTermExamLabel', 'Term Exam ({pts} pts)', {
                    pts: formatNumber(parsedTargetMarks, { useGrouping: false }),
                  })}
                </span>
                <ExamToggleSwitch
                  size="sm"
                  checked={examWeightageEnabled}
                  onChange={onExamWeightageEnabledChange}
                  ariaLabel={t('examFormEvalTermShort', 'Term Exam')}
                />
              </div>
              <CustomInput
                type="number"
                min={0}
                max={100}
                allowDecimals={false}
                suffix="%"
                disabled={!examWeightageEnabled}
                value={examWeightageEnabled ? examPct : 0}
                onChange={(val: any) => onCaChange('exam', val)}
              />
            </div>
          </div>
        )}
      </DrawerSection>

      {/* Sub-Section 3: Previous Exams Marks Merger */}
      <DrawerSection
        icon={HistoryIcon}
        title={t('examFormPrevExamsTitle', 'Previous Exams Marks Merger')}
        subtitle={
          previousExamsEnabled
            ? t('examFormPrevExamsSub', '{count} linked ({pct}% total weight)', {
                count: formatNumber(previousExams.length, { useGrouping: false }),
                pct: formatNumber(previousExamsTotalPct, { useGrouping: false }),
              })
            : t(
                'examFormPrevExamsDefaultSub',
                'Merge marks from prior terms into the final result'
              )
        }
        headerRight={
          previousExamsEnabled ? (
            <CustomButton
              type="button"
              variant="app"
              size="xs"
              icon={PlusIcon}
              onClick={onAddPreviousExam}
            >
              {t('examFormAddExam', 'Add Exam')}
            </CustomButton>
          ) : undefined
        }
      >

        <ExamFormToggleCard
          title={t('examFormPrevExamsToggleTitle', 'Enable Previous Exams Merger')}
          description={t(
            'examFormPrevExamsToggleDesc',
            'Scale and include marks from earlier exams (e.g. 1st Term, Mid-Term).'
          )}
          checked={previousExamsEnabled}
          onChange={onPreviousExamsEnabledChange}
        />

        {errors?.previousExams && (
          <div className="p-3 rounded-2xl theme-bg-danger-soft theme-danger text-xs font-medium flex items-center gap-2">
            <AlertCircleIcon className="w-4 h-4 shrink-0" />
            <span>{errors.previousExams}</span>
          </div>
        )}

        {previousExamsEnabled && (
          <div className="space-y-2.5 animate-fade-in">
            {/* Independent Term Exam Weight control when Previous Exams Merger is active without CA */}
            {!caEnabled && (
              <div className="p-4 rounded-2xl theme-bg-surface border-0 flex items-center justify-between gap-4 shadow-xs">
                <div className="min-w-0 flex-1">
                  <span className="text-xs font-bold theme-text-primary block">
                    {t('examFormTermExamWeightTitle', 'Current Term Exam Weight')}
                  </span>
                  <span className="text-[11px] theme-text-secondary block mt-0.5">
                    {t(
                      'examFormTermExamWeightHint',
                      'Balances the remaining weight after prior exams and CA.'
                    )}
                  </span>
                </div>
                <div className="w-28 shrink-0">
                  <CustomInput
                    type="number"
                    min={0}
                    max={100}
                    allowDecimals={false}
                    suffix="%"
                    value={examWeightageEnabled ? examPct : 0}
                    onChange={(val: any) => {
                      if (!examWeightageEnabled) onExamWeightageEnabledChange(true);
                      onCaChange('exam', val);
                    }}
                  />
                </div>
              </div>
            )}

            {previousExams.length === 0 ? (
              <EmptyState
                icon={HistoryIcon}
                iconVariant="default"
                title={t('examFormNoPrevExamsTitle', 'No previous exams linked')}
                description={t(
                  'examFormNoPrevExamsDesc',
                  'Link a prior examination session to include its marks in final results.'
                )}
                variant="minimal"
                size="sm"
                className="rounded-3xl theme-bg-surface"
                action={{
                  label: t('examFormLinkPrevExam', 'Link Previous Exam'),
                  icon: PlusIcon,
                  onClick: onAddPreviousExam,
                  variant: 'primary',
                  size: 'xs',
                }}
              />
            ) : (
              previousExams.map((prevExam, idx) => (
                <div
                  key={prevExam.id || `prev-exam-${idx}`}
                  className="p-4 rounded-2xl theme-bg-surface border-0 space-y-3 shadow-xs animate-fade-in"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold theme-bg-accent-soft theme-accent shrink-0">
                        {formatNumber(idx + 1, { useGrouping: false })}
                      </span>
                      <span className="text-xs font-bold theme-text-primary truncate">
                        {t('examFormPrevExamLabel', 'Previous Exam #{index}', {
                          index: formatNumber(idx + 1, { useGrouping: false }),
                        })}
                      </span>
                    </div>
                    <CustomButton
                      type="button"
                      variant="ghost"
                      size="xs"
                      icon={TrashIcon}
                      onClick={() => onRemovePreviousExam(idx)}
                      className="hover:theme-danger shrink-0"
                    >
                      {t('examFormRemove', 'Remove')}
                    </CustomButton>
                  </div>

                  <div className="grid grid-cols-1 @[480px]:grid-cols-3 gap-3">
                    <div className="@[480px]:col-span-2">
                      <CustomSelect
                        label={t('examFormSelectPrevExamLabel', 'Previous Examination Session')}
                        placeholder={
                          otherExamsOptions.length === 0
                            ? t('examFormNoPriorExamsFound', 'No prior exams found')
                            : t('examFormSelectPriorExam', 'Select prior exam...')
                        }
                        options={otherExamsOptions}
                        value={prevExam.examId}
                        onChange={(val: string) => onUpdatePreviousExam(idx, 'examId', val)}
                        required
                      />
                    </div>
                    <CustomInput
                      type="number"
                      label={t('examFormWeightageRatioLabel', 'Weightage')}
                      min={1}
                      max={100}
                      allowDecimals={false}
                      suffix="%"
                      value={prevExam.weightagePct}
                      onChange={(val: any) => onUpdatePreviousExam(idx, 'weightagePct', val)}
                      required
                    />
                  </div>
                </div>
              ))
            )}

            <div className="flex items-center justify-between text-xs px-2 pt-1">
              <span className="font-semibold theme-text-secondary">
                {t('examFormPrevAggregateWeight', 'Previous Exams Total')}
              </span>
              <span className="font-bold px-3 py-1 rounded-full font-mono text-[11px] theme-bg-accent-soft theme-accent border-0">
                {formatNumber(previousExamsTotalPct, { useGrouping: false })}%
              </span>
            </div>
          </div>
        )}

        {errors?.weightage && (
          <div className="p-3 rounded-2xl theme-bg-danger-soft theme-danger text-xs font-medium flex items-center gap-2">
            <AlertCircleIcon className="w-4 h-4 shrink-0" />
            <span>{errors.weightage}</span>
          </div>
        )}
      </DrawerSection>

      {/* Sub-Section 4: Merit Ranking & Promotion Rules */}
      <DrawerSection
        icon={TrophyIcon}
        title={t('examFormRankingTitle', 'Merit Ranking & Promotion Rules')}
      >
        <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3.5">
          <CustomSelect
            label={t('examFormRankingScopeLabel', 'Ranking Scope')}
            options={rankingScopeOptions}
            value={rankingScope}
            onChange={(val: string) => onRankingScopeChange(val as RankingScope)}
          />
          <CustomSelect
            label={t('examFormFailRuleLabel', 'Failed Subject Rule')}
            options={failedSubjectRuleOptions}
            value={failSubjectRule}
            onChange={(val: string) => onFailSubjectRuleChange(val as FailSubjectRule)}
          />
        </div>
      </DrawerSection>

      {/* Live Final Session Ready Summary */}
      {reviewSummary && (
        <div className="p-4 rounded-3xl bg-[var(--accent-main)]/10 dark:bg-[var(--accent-main)]/18 border-0 space-y-3">
          <div className="flex items-center gap-2">
            <CheckCircleIcon className="w-4 h-4 theme-accent shrink-0" />
            <span className="text-xs font-bold uppercase tracking-wider theme-accent">
              {t('examFormReviewTitle', 'Session Ready Summary')}
            </span>
          </div>
          <div className="grid grid-cols-1 @[460px]:grid-cols-2 gap-2.5 text-xs">
            <div className="p-2.5 rounded-2xl theme-bg-surface/85">
              <div className="text-[10px] font-bold uppercase theme-text-secondary">
                {t('examFormReviewExam', 'Exam')}
              </div>
              <div className="font-bold theme-text-primary truncate mt-0.5">
                {reviewSummary.displayName}
              </div>
            </div>
            <div className="p-2.5 rounded-2xl theme-bg-surface/85">
              <div className="text-[10px] font-bold uppercase theme-text-secondary">
                {t('examFormReviewDates', 'Schedule')}
              </div>
              <div className="font-mono font-semibold theme-text-primary truncate mt-0.5">
                {reviewSummary.dateRangeLabel}
                {reviewSummary.totalDays > 0
                  ? ` (${t('examFormDurationDays', '{days} days', {
                      days: formatNumber(reviewSummary.totalDays, { useGrouping: false }),
                    })})`
                  : ''}
              </div>
            </div>
            <div className="p-2.5 rounded-2xl theme-bg-surface/85">
              <div className="text-[10px] font-bold uppercase theme-text-secondary">
                {t('examFormReviewClasses', 'Scope')}
              </div>
              <div className="font-semibold theme-text-primary truncate mt-0.5">
                {t('examFormClassesCountValue', '{selected} of {total} classes', {
                  selected: formatNumber(reviewSummary.selectedClassesCount, {
                    useGrouping: false,
                  }),
                  total: formatNumber(reviewSummary.totalClassesCount, {
                    useGrouping: false,
                  }),
                })}
              </div>
            </div>
            <div className="p-2.5 rounded-2xl theme-bg-surface/85">
              <div className="text-[10px] font-bold uppercase theme-text-secondary">
                {t('examFormReviewMarks', 'Marks & Scale')}
              </div>
              <div className="font-semibold theme-text-primary truncate mt-0.5">
                {formatNumber(reviewSummary.fullMarks, { useGrouping: false })} {ptsSuffix} ·{' '}
                {reviewSummary.gradingLabel}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
