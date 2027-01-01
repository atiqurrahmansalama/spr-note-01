import React from 'react';
import CustomInput from '../../../../../components/ui/custom-input';
import CustomButton from '../../../../../components/ui/CustomButton';
import { DrawerSection } from '../../../../../components/layout';
import {
  SparklesIcon,
  HistoryIcon,
  PlusIcon,
  TrashIcon,
} from '../../../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../../../locales';
import { ExamFormToggleCard } from '../../exam-details/components/ExamFormToggleCard';
import { RoutineAssessmentComponent, RoutinePreviousExamMark } from '../types';

export interface SubjectEvaluationSectionProps {
  formData: any;
  setFormData: React.Dispatch<React.SetStateAction<any>>;
  isBreakdownEnabledOnExam?: boolean;
  isPreviousExamsEnabledOnExam?: boolean;
  breakdownEnabled?: boolean;
  componentsTotalMarks?: number;
  isMarksSumBalanced?: boolean;
  defaultPreviousExamsList?: RoutinePreviousExamMark[];
  handleToggleBreakdown: (val: boolean) => void;
  handleAddComponent: () => void;
  handleRemoveComponent: (idx: number) => void;
  handleUpdateComponent: (idx: number, field: keyof RoutineAssessmentComponent, val: any) => void;
  handleAutoBalance: () => void;
  handleTogglePreviousExams: (val: boolean) => void;
  handleUpdatePreviousExamWeight: (idx: number, val: string | number) => void;
}

/**
 * SubjectEvaluationSection
 * Borderless soft-surface evaluation controls:
 * - Full Marks baseline
 * - Assessment Components Breakdown with auto-balance
 * - Previous Exams Marks Merger
 */
export default function SubjectEvaluationSection({
  formData,
  setFormData,
  isBreakdownEnabledOnExam = true,
  isPreviousExamsEnabledOnExam = false,
  breakdownEnabled = true,
  componentsTotalMarks = 100,
  isMarksSumBalanced = true,
  defaultPreviousExamsList = [],
  handleToggleBreakdown,
  handleAddComponent,
  handleRemoveComponent,
  handleUpdateComponent,
  handleAutoBalance,
  handleTogglePreviousExams,
  handleUpdatePreviousExamWeight,
}: SubjectEvaluationSectionProps) {
  const { t, formatNumber } = useExamSchedulesTranslation();

  const previousExamsList: RoutinePreviousExamMark[] =
    Array.isArray(formData.previousExams) && formData.previousExams.length > 0
      ? formData.previousExams
      : defaultPreviousExamsList;

  const ptsSuffix = t('examFormPtsSuffix', 'pts');

  return (
    <div className="space-y-6 text-start">
      {/* Marks & Assessment Components Breakdown */}
      <DrawerSection
        icon={SparklesIcon}
        title={t('detailsMarksBreakdown', 'Marks & Assessment Evaluation')}
      >
        <div className="space-y-3.5">
          {/* Baseline Full Marks Card */}
          <div className="p-3.5 rounded-2xl theme-bg-surface border-0 shadow-2xs flex items-center justify-between gap-4">
            <div className="space-y-0.5 min-w-0">
              <span className="text-xs font-bold theme-text-primary block">
                {t('colFullMarks', 'Full Marks')}
              </span>
              <span className="text-[11px] theme-text-secondary block">
                Baseline examination marks scale (e.g. 50, 75, 100 {ptsSuffix}).
              </span>
            </div>
            <div className="w-28 shrink-0">
              <CustomInput
                type="number"
                min={1}
                max={1000}
                allowDecimals={false}
                suffix={ptsSuffix}
                value={formData.fullMarks}
                onChange={(val: string | number) => {
                  const fVal = Math.max(1, Number(val) || 100);
                  setFormData((prev: any) => ({
                    ...prev,
                    fullMarks: fVal,
                    passMarks: Math.round(fVal * 0.33),
                  }));
                }}
                required
              />
            </div>
          </div>

          {isBreakdownEnabledOnExam && (
            <>
              <ExamFormToggleCard
                title={t('colBreakdown', 'Assessment Components Breakdown')}
                description="Divide subject full marks into Written, Oral, MCQ, or Practical components."
                checked={breakdownEnabled}
                onChange={handleToggleBreakdown}
              />

              {breakdownEnabled && (
                <div className="space-y-2.5 animate-fade-in">
                  {(formData.components || []).map(
                    (comp: RoutineAssessmentComponent, idx: number) => (
                      <div
                        key={comp.id || `comp-${idx}`}
                        className="p-3.5 rounded-2xl theme-bg-surface border-0 shadow-2xs space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold theme-bg-accent-soft theme-accent shrink-0">
                              {formatNumber(idx + 1, { useGrouping: false })}
                            </span>
                            <span className="text-xs font-bold theme-text-primary">
                              {t('examFormDefaultCompFallback', 'Component {index}', {
                                index: formatNumber(idx + 1, { useGrouping: false }),
                              })}
                            </span>
                          </div>

                          {(formData.components || []).length > 1 && (
                            <CustomButton
                              type="button"
                              variant="ghost"
                              size="xs"
                              icon={TrashIcon}
                              onClick={() => handleRemoveComponent(idx)}
                              className="hover:theme-danger shrink-0"
                            >
                              {t('examFormRemove', 'Remove')}
                            </CustomButton>
                          )}
                        </div>

                        <div className="grid grid-cols-1 @[480px]:grid-cols-3 gap-2.5">
                          <div className="@[480px]:col-span-2">
                            <CustomInput
                              label="Component Title"
                              placeholder="e.g. Written Exam, Oral, MCQ"
                              value={comp.name}
                              onChange={(val: string) => handleUpdateComponent(idx, 'name', val)}
                              required
                            />
                          </div>
                          <div>
                            <CustomInput
                              label="Max Marks"
                              type="number"
                              min={0}
                              max={1000}
                              allowDecimals={false}
                              suffix={ptsSuffix}
                              value={comp.maxMarks}
                              onChange={(val: string | number) =>
                                handleUpdateComponent(idx, 'maxMarks', val)
                              }
                              required
                            />
                          </div>
                        </div>
                      </div>
                    )
                  )}

                  {/* Footer: Add Component + Balance Indicator */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <CustomButton
                        type="button"
                        variant="card"
                        size="xs"
                        icon={PlusIcon}
                        onClick={handleAddComponent}
                        className="h-8 px-3"
                      >
                        Add Component
                      </CustomButton>
                      {!isMarksSumBalanced && (
                        <CustomButton
                          type="button"
                          variant="ghost"
                          size="xs"
                          icon={SparklesIcon}
                          onClick={handleAutoBalance}
                          className="theme-accent h-8 px-2.5"
                        >
                          {t('examFormAutoScale', 'Auto-Balance')}
                        </CustomButton>
                      )}
                    </div>

                    <span
                      className={`font-bold px-2.5 py-1 rounded-full font-mono text-[11px] border-0 ${
                        isMarksSumBalanced
                          ? 'theme-bg-accent-soft theme-accent'
                          : 'theme-bg-danger-soft theme-danger'
                      }`}
                    >
                      {formatNumber(componentsTotalMarks, { useGrouping: false })} /{' '}
                      {formatNumber(Number(formData.fullMarks) || 0, { useGrouping: false })}{' '}
                      {ptsSuffix}
                    </span>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </DrawerSection>

      {/* Previous Exams Marks Merger */}
      {isPreviousExamsEnabledOnExam && (
        <DrawerSection
          icon={HistoryIcon}
          title={t('detailsPriorExams', 'Previous Exams Marks Merger')}
          badge={`${formatNumber(previousExamsList.length, { useGrouping: false })}`}
        >
          <div className="space-y-3">
            <ExamFormToggleCard
              title="Include Previous Exam Marks"
              description="Merge marks from earlier evaluation terms into this subject's final result."
              checked={Boolean(formData.previousExamsEnabled)}
              onChange={handleTogglePreviousExams}
            />

            {formData.previousExamsEnabled && (
              <div className="space-y-2.5 animate-fade-in">
                {previousExamsList.length === 0 ? (
                  <div className="p-4 text-center rounded-2xl theme-bg-surface text-xs theme-text-secondary">
                    No linked previous exams configured in this examination session.
                  </div>
                ) : (
                  previousExamsList.map((prevExam: RoutinePreviousExamMark, idx: number) => (
                    <div
                      key={prevExam.id || `prev-${idx}`}
                      className="p-3 rounded-2xl theme-bg-surface border-0 shadow-2xs flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-7 h-7 rounded-xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0">
                          <HistoryIcon className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <span className="text-xs font-bold theme-text-primary truncate block">
                            {prevExam.examName ||
                              t('examFormPrevExamLabel', 'Previous Exam #{index}', {
                                index: formatNumber(idx + 1, { useGrouping: false }),
                              })}
                          </span>
                          <span className="text-[10px] theme-text-secondary font-mono block">
                            Default: {formatNumber(Number(prevExam.weightagePct) || 0, { useGrouping: false })}%
                          </span>
                        </div>
                      </div>

                      <div className="w-24 shrink-0">
                        <CustomInput
                          type="number"
                          min={0}
                          max={100}
                          allowDecimals={false}
                          suffix="%"
                          value={prevExam.weightagePct ?? 0}
                          onChange={(val: string | number) => handleUpdatePreviousExamWeight(idx, val)}
                        />
                      </div>
                    </div>
                  ))
                )}

                <div className="flex items-center justify-between text-xs px-1 pt-1">
                  <span className="font-semibold theme-text-secondary">
                    {t('examFormPrevAggregateWeight', 'Previous Exams Total')}
                  </span>
                  <span className="font-bold px-2.5 py-0.5 rounded-full font-mono text-[11px] theme-bg-accent-soft theme-accent border-0">
                    {formatNumber(
                      previousExamsList.reduce((acc, e) => acc + (Number(e.weightagePct) || 0), 0),
                      { useGrouping: false }
                    )}
                    %
                  </span>
                </div>
              </div>
            )}
          </div>
        </DrawerSection>
      )}
    </div>
  );
}
