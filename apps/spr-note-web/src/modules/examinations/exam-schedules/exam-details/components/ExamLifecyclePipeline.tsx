import React from 'react';
import { CheckCircleIcon } from '../../../../../components/ui/Icons';
import {
  EXAM_LIFECYCLE_STAGES,
  getLifecycleStageIndexFromKey,
  getNormalizedLifecycleDates,
  resolveEffectiveExamStatus,
} from '../utils';
import { Exam } from '../types';
import { useExamSchedulesTranslation } from '../../../locales';

export interface ExamLifecyclePipelineProps {
  status?: string;
  exam?: Exam | null;
  showLabel?: boolean;
  className?: string;
  onClick?: (e: React.MouseEvent) => void;
}

/**
 * ExamLifecyclePipeline
 * Borderless soft-surface 5-stage visual pipeline stepper driven by the canonical
 * lifecycle resolver (Draft -> Mark Entry -> Review -> Certified -> Published).
 */
export default function ExamLifecyclePipeline({
  status,
  exam,
  showLabel = false,
  className = '',
  onClick,
}: ExamLifecyclePipelineProps) {
  const { t } = useExamSchedulesTranslation();
  const effectiveStatus = exam ? resolveEffectiveExamStatus(exam) : status;
  const currentStageIdx = getLifecycleStageIndexFromKey(effectiveStatus);
  const stageDates = exam ? getNormalizedLifecycleDates(exam) : {};

  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick(e as unknown as React.MouseEvent);
              }
            }
          : undefined
      }
      className={`flex items-center gap-1.5 sm:gap-2 flex-wrap min-w-0 ${
        onClick ? 'cursor-pointer group' : ''
      } ${className}`}
    >
      {showLabel && (
        <span className="font-bold theme-text-secondary uppercase tracking-wider text-[10px] me-0.5 shrink-0">
          {t('lifecycleLabel', 'Lifecycle:')}
        </span>
      )}
      {EXAM_LIFECYCLE_STAGES.map((st, idx) => {
        const isCurrent = currentStageIdx === idx;
        const isPast = currentStageIdx > idx;
        const stageLabel = t(st.labelKey, st.defaultLabel);
        const scheduledDate = stageDates[st.key];

        return (
          <React.Fragment key={st.key}>
            {idx > 0 && (
              <span
                className={`text-[10px] select-none rtl:rotate-180 ${
                  isPast ? 'theme-accent font-bold' : 'theme-text-secondary opacity-30'
                }`}
              >
                →
              </span>
            )}
            <div
              title={
                scheduledDate
                  ? `${t(st.dateLabelKey, st.defaultDateLabel)}: ${scheduledDate}`
                  : t(st.titleKey, st.defaultTitle)
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border-0 ring-0 transition-all ${
                isCurrent
                  ? 'theme-bg-accent-soft theme-accent font-bold shadow-2xs'
                  : isPast
                  ? 'theme-bg-app theme-text-primary font-medium'
                  : 'theme-text-secondary opacity-50'
              }`}
            >
              {isPast ? (
                <CheckCircleIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
              ) : (
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    isCurrent ? 'bg-[var(--accent-main)]' : 'bg-current opacity-40'
                  }`}
                />
              )}
              <span>{stageLabel}</span>
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
}
