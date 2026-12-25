import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRightIcon, CheckIcon, RefreshIcon } from '@/components/ui/Icons';
import CustomButton from '@/components/ui/CustomButton';
import { ONBOARDING_CHECKLIST } from '../registry';
import { useAppGuideTranslation } from '../locales';
import { pickGuideText } from '../hooks/useGuideCatalog';
import { useI18n } from '@/i18n';

export interface OnboardingChecklistProps {
  completedIds: string[];
  onToggleItem: (id: string) => void;
  onReset: () => void;
}

export const OnboardingChecklist: React.FC<OnboardingChecklistProps> = ({
  completedIds,
  onToggleItem,
  onReset,
}) => {
  const navigate = useNavigate();
  const { t, formatNumber } = useAppGuideTranslation();
  const { language, isRTL } = useI18n();

  const total = ONBOARDING_CHECKLIST.length;
  const doneCount = ONBOARDING_CHECKLIST.filter((i) => completedIds.includes(i.id)).length;
  const percent = total > 0 ? Math.round((doneCount / total) * 100) : 0;

  return (
    <div className="@container space-y-5 animate-fade-in">
      {/* Progress Summary Card */}
      <div className="p-5 theme-radius-card theme-bg-surface border-0 shadow-xs space-y-3">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="space-y-1">
            <h3 className="text-sm @[480px]:text-base font-bold theme-text-primary">
              {t('checklistTitle', 'Academy Setup Checklist')}
            </h3>
            <p className="text-xs theme-text-secondary">
              {t('checklistSubtitle', 'Complete these essential steps to launch your institution smoothly.')}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[var(--accent-main)]/12 theme-accent tabular-nums">
              {t('checklistProgress', '{{done}} of {{total}} completed', {
                done: formatNumber(doneCount),
                total: formatNumber(total),
              })}
            </span>
            {doneCount > 0 && (
              <CustomButton type="button" variant="sub" size="xs" icon={RefreshIcon} onClick={onReset}>
                {t('resetChecklist', 'Reset Progress')}
              </CustomButton>
            )}
          </div>
        </div>

        <div className="w-full h-2 rounded-full theme-bg-app overflow-hidden">
          <div
            className="h-full rounded-full theme-bg-accent transition-all duration-300"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>

      {/* Checklist Items */}
      <div className="grid grid-cols-1 @[760px]:grid-cols-2 gap-3">
        {ONBOARDING_CHECKLIST.map((item) => {
          const isDone = completedIds.includes(item.id);
          return (
            <div
              key={item.id}
              className={`p-4 theme-radius-card border-0 transition-all flex items-start gap-3 ${
                isDone
                  ? 'bg-[var(--accent-main)]/10 dark:bg-[var(--accent-main)]/18'
                  : 'theme-bg-surface shadow-xs'
              }`}
            >
              <button
                type="button"
                onClick={() => onToggleItem(item.id)}
                aria-label={isDone ? t('completed', 'Completed') : t('markComplete', 'Mark Complete')}
                className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 border-0 cursor-pointer transition-all ${
                  isDone
                    ? 'theme-bg-accent theme-accent-text shadow-2xs'
                    : 'theme-bg-app hover:bg-[var(--accent-main)]/15 theme-text-secondary'
                }`}
              >
                {isDone && <CheckIcon className="w-3.5 h-3.5" />}
              </button>

              <div className="min-w-0 flex-1 space-y-2">
                <div className="space-y-0.5">
                  <h4
                    className={`text-[13px] font-bold leading-snug ${
                      isDone ? 'theme-accent' : 'theme-text-primary'
                    }`}
                  >
                    {pickGuideText(item.title, language)}
                  </h4>
                  <p className="text-xs theme-text-secondary leading-relaxed">
                    {pickGuideText(item.description, language)}
                  </p>
                </div>

                <CustomButton
                  type="button"
                  variant={isDone ? 'sub' : 'secondary'}
                  size="xs"
                  iconRight={ArrowRightIcon}
                  onClick={() => navigate(item.path)}
                  className={isRTL ? '[&_svg]:rotate-180' : ''}
                >
                  {t('goToSetup', 'Open Setup')}
                </CustomButton>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default OnboardingChecklist;
