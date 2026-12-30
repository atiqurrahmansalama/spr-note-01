import React, { useMemo, useState } from 'react';
import CustomButton from '../../../../../components/ui/CustomButton';
import ReusableCalendar from '../../../../../components/common/ReusableCalendar';
import {
  DrawerContainer,
  DrawerFooter,
  DrawerSection,
} from '../../../../../components/layout';
import {
  AlertCircleIcon,
  CalendarIcon,
  CheckCircleIcon,
  CheckIcon,
} from '../../../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../../../locales';
import {
  Exam,
  ExamLifecycleDates,
  ExamLifecycleStageKey,
  ExamLifecycleUpdatePayload,
} from '../types';
import {
  EXAM_LIFECYCLE_STAGES,
  getLifecycleDateState,
  getNormalizedLifecycleDates,
  hasChronologicalLifecycleDateWarning,
  normalizeLifecycleStatus,
  resolveEffectiveExamStatus,
} from '../utils';
import ExamLifecyclePipeline from './ExamLifecyclePipeline';
import { ExamFormToggleCard } from './ExamFormToggleCard';

export interface ExamLifecycleDrawerProps {
  exam: Exam;
  examTitle: string;
  onSave: (examId: string, payload: ExamLifecycleUpdatePayload) => void;
  onCancel: () => void;
}

/**
 * ExamLifecycleDrawer
 * Right sidebar drawer for managing the 5-stage examination lifecycle
 * (Draft Setup -> Mark Entry -> Academic Review -> Certified -> Published)
 * with per-stage automatic effective dates including Result Publish Date.
 */
export default function ExamLifecycleDrawer({
  exam,
  examTitle,
  onSave,
  onCancel,
}: ExamLifecycleDrawerProps) {
  const { t, formatNumber } = useExamSchedulesTranslation();

  const [selectedStatus, setSelectedStatus] = useState<ExamLifecycleStageKey>(() =>
    normalizeLifecycleStatus(exam.status)
  );
  const [lifecycleDates, setLifecycleDates] = useState<ExamLifecycleDates>(() =>
    getNormalizedLifecycleDates(exam)
  );
  const [autoLifecycleEnabled, setAutoLifecycleEnabled] = useState<boolean>(() =>
    exam.autoLifecycleEnabled !== false
  );

  const previewExam = useMemo<Exam>(
    () => ({
      ...exam,
      status: selectedStatus,
      lifecycleDates,
      autoLifecycleEnabled,
      publishDate: lifecycleDates.FINAL_PUBLISHED || null,
    }),
    [exam, selectedStatus, lifecycleDates, autoLifecycleEnabled]
  );

  const effectiveStatus = useMemo(
    () => resolveEffectiveExamStatus(previewExam),
    [previewExam]
  );

  const effectiveStageDef =
    EXAM_LIFECYCLE_STAGES.find((s) => s.key === effectiveStatus) || EXAM_LIFECYCLE_STAGES[0];
  const selectedStageDef =
    EXAM_LIFECYCLE_STAGES.find((s) => s.key === selectedStatus) || EXAM_LIFECYCLE_STAGES[0];
  const hasChronoWarning = useMemo(
    () => hasChronologicalLifecycleDateWarning(lifecycleDates),
    [lifecycleDates]
  );

  const handleStageDateChange = (stageKey: ExamLifecycleStageKey, dateVal: string) => {
    setLifecycleDates((prev) => {
      const next: ExamLifecycleDates = { ...prev };
      if (dateVal) {
        next[stageKey] = dateVal;
      } else {
        delete next[stageKey];
      }
      return next;
    });
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    onSave(exam.id, {
      status: selectedStatus,
      lifecycleDates,
      autoLifecycleEnabled,
      publishDate: lifecycleDates.FINAL_PUBLISHED || null,
    });
  };

  return (
    <DrawerContainer padding="none" spacing="none">
      <form
        onSubmit={handleSubmit}
        className="@container flex flex-col gap-5 pt-1 pb-2 text-start"
      >
        {/* Live Effective Stage Summary Surface */}
        <div className="p-4 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-3.5">
          <div className="grid grid-cols-1 @[420px]:grid-cols-2 gap-2.5">
            <div className="p-3 rounded-2xl theme-bg-app">
              <div className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary">
                {t('lifecycleEffectiveLabel', 'Active Effective Stage')}
              </div>
              <div className="text-xs font-bold theme-accent mt-0.5 flex items-center gap-1.5">
                <CheckCircleIcon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {t(effectiveStageDef.titleKey, effectiveStageDef.defaultTitle)}
                </span>
              </div>
            </div>
            <div className="p-3 rounded-2xl theme-bg-app">
              <div className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary">
                {t('lifecycleManualLabel', 'Selected Stage')}
              </div>
              <div className="text-xs font-bold theme-text-primary mt-0.5 truncate">
                {t(selectedStageDef.titleKey, selectedStageDef.defaultTitle)}
              </div>
            </div>
          </div>

          <ExamLifecyclePipeline exam={previewExam} />
        </div>

        {/* Automatic Stage Activation Toggle */}
        <ExamFormToggleCard
          title={t('lifecycleAutoToggleTitle', 'Automatic Stage Activation by Date')}
          description={t(
            'lifecycleAutoToggleDesc',
            'Automatically activate each stage when its scheduled date arrives.'
          )}
          checked={autoLifecycleEnabled}
          onChange={setAutoLifecycleEnabled}
        />

        {hasChronoWarning && (
          <div className="p-3 rounded-2xl theme-bg-warning-soft theme-warning text-xs font-medium flex items-start gap-2">
            <AlertCircleIcon className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              {t(
                'lifecycleChronoWarning',
                'One or more stage dates are earlier than a preceding stage. Please review the sequence.'
              )}
            </span>
          </div>
        )}

        {/* 5 Lifecycle Stages with Effective Dates */}
        <DrawerSection
          icon={CalendarIcon}
          title={t('lifecycleStagesHeading', 'Lifecycle Stages & Effective Dates')}
          className="!pt-0"
        >
          <div className="space-y-3">
            {EXAM_LIFECYCLE_STAGES.map((stage) => {
              const Icon = stage.icon;
              const isSelected = selectedStatus === stage.key;
              const stageDate = lifecycleDates[stage.key] || '';
              const dateState = getLifecycleDateState(stage.key, effectiveStatus, stageDate);

              return (
                <div
                  key={stage.key}
                  onClick={() => setSelectedStatus(stage.key)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedStatus(stage.key);
                    }
                  }}
                  className={`p-4 rounded-3xl border-0 ring-0 transition-all duration-150 cursor-pointer space-y-3 ${
                    isSelected
                      ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25'
                      : 'theme-bg-surface hover:theme-bg-elevated/40 shadow-2xs'
                  }`}
                >
                  {/* Stage Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div
                        className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 mt-0.5 ${
                          isSelected
                            ? 'theme-bg-surface theme-accent shadow-2xs'
                            : 'theme-bg-app theme-text-secondary'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold theme-text-primary">
                            {t(stage.titleKey, stage.defaultTitle)}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full theme-bg-app theme-text-secondary">
                            {t('lifecycleStageBadge', 'Stage {num}', {
                              num: formatNumber(stage.stageNumber, { useGrouping: false }),
                            })}
                          </span>
                          {dateState === 'active' && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full theme-bg-accent-soft theme-accent">
                              {t('lifecycleDateStateActive', 'Active')}
                            </span>
                          )}
                          {dateState === 'passed' && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full theme-bg-app theme-text-primary">
                              {t('lifecycleDateStatePassed', 'Reached')}
                            </span>
                          )}
                          {dateState === 'scheduled' && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full theme-bg-warning-soft theme-warning">
                              {t('lifecycleDateStateScheduled', 'Scheduled')}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] theme-text-secondary leading-snug">
                          {t(stage.descKey, stage.defaultDesc)}
                        </p>
                      </div>
                    </div>

                    {isSelected ? (
                      <span className="w-5 h-5 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shadow-xs shrink-0 mt-0.5">
                        <CheckIcon className="w-3 h-3 stroke-[2.75]" />
                      </span>
                    ) : (
                      <span className="w-5 h-5 rounded-full theme-bg-app shrink-0 mt-0.5" />
                    )}
                  </div>

                  {/* Per-Stage Effective Date Picker (stopPropagation so opening calendar doesn't double-toggle) */}
                  <div
                    className="pt-0.5"
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => e.stopPropagation()}
                  >
                    <ReusableCalendar
                      label={t(stage.dateLabelKey, stage.defaultDateLabel)}
                      placeholder={t(
                        'stageDatePlaceholder',
                        'Select effective date (optional)'
                      )}
                      selectedDate={stageDate}
                      onSelectDate={(dateStr: string) =>
                        handleStageDateChange(stage.key, dateStr || '')
                      }
                      clearable
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </DrawerSection>

        {/* Impact Note */}
        <div className="p-3.5 rounded-2xl theme-bg-surface border-0 shadow-2xs flex items-start gap-2.5 text-xs">
          <CheckCircleIcon className="w-4 h-4 theme-accent shrink-0 mt-0.5" />
          <p className="theme-text-secondary leading-relaxed">
            <span className="font-bold theme-text-primary">{examTitle}: </span>
            {t(selectedStageDef.helperKey, selectedStageDef.defaultHelper)}
          </p>
        </div>

        <DrawerFooter className="!mt-2 !pt-4 border-t-0" showAutoSave={false}>
          <div className="flex items-center justify-between gap-3 w-full">
            <CustomButton
              type="button"
              variant="card"
              size="md"
              onClick={onCancel}
            >
              {t('examFormCancel', 'Cancel')}
            </CustomButton>
            <CustomButton
              type="submit"
              variant="primary"
              size="md"
              icon={CheckIcon}
            >
              {t('lifecycleSaveBtn', 'Save Lifecycle & Dates')}
            </CustomButton>
          </div>
        </DrawerFooter>
      </form>
    </DrawerContainer>
  );
}
