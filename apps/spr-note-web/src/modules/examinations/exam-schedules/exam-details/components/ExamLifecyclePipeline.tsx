import React from 'react';
import { CheckCircleIcon } from '../../../../../components/ui/Icons';
import { LIFECYCLE_STAGES, getLifecycleStageIndex } from '../utils';
import { useExamSchedulesTranslation } from '../../../locales';

export interface ExamLifecyclePipelineProps {
  status?: string;
  showLabel?: boolean;
  className?: string;
}

const STAGE_I18N_KEY: Record<string, string> = {
  DRAFT: 'stageDraft',
  MARK_ENTRY: 'stageMarkEntry',
  REVIEW: 'stageReview',
  FINAL: 'stageCertified',
};

/**
 * ExamLifecyclePipeline
 * Borderless soft-surface visual pipeline stepper displaying the multi-stage
 * lifecycle progression of an examination session.
 */
export default function ExamLifecyclePipeline({
  status,
  showLabel = false,
  className = '',
}: ExamLifecyclePipelineProps) {
  const { t } = useExamSchedulesTranslation();
  const currentStageIdx = getLifecycleStageIndex(status);

  return (
    <div className={`flex items-center gap-1.5 sm:gap-2 flex-wrap min-w-0 ${className}`}>
      {showLabel && (
        <span className="font-bold theme-text-secondary uppercase tracking-wider text-[10px] me-0.5 shrink-0">
          {t('lifecycleLabel', 'Lifecycle:')}
        </span>
      )}
      {LIFECYCLE_STAGES.map((st, idx) => {
        const isCurrent = currentStageIdx === idx;
        const isPast = currentStageIdx > idx;
        const stageLabel = t(STAGE_I18N_KEY[st.key] || st.key, st.label);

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
