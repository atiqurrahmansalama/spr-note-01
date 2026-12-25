import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRightIcon, ChevronIcon, ClockIcon, InfoIcon } from '@/components/ui/Icons';
import CustomButton from '@/components/ui/CustomButton';
import { useAppGuideTranslation } from '../locales';
import { pickGuideText } from '../hooks/useGuideCatalog';
import { useI18n } from '@/i18n';
import type { GuideArticle } from '../types';

export interface GuideArticleViewerProps {
  article: GuideArticle;
  compact?: boolean;
  onNavigateDone?: () => void;
}

export const GuideArticleViewer: React.FC<GuideArticleViewerProps> = ({
  article,
  compact = false,
  onNavigateDone,
}) => {
  const navigate = useNavigate();
  const { t, formatNumber } = useAppGuideTranslation();
  const { language, isRTL } = useI18n();
  const [openFaqId, setOpenFaqId] = useState<string | null>(null);

  const handleGo = (path: string) => {
    navigate(path);
    onNavigateDone?.();
  };

  return (
    <div className="@container space-y-5 animate-fade-in">
      {/* Header Surface */}
      <div className={`${compact ? 'p-4' : 'p-5 @[540px]:p-6'} theme-radius-card theme-bg-surface border-0 shadow-xs space-y-3`}>
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="space-y-1.5 min-w-0 flex-1">
            {article.estimatedMinutes && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold bg-[var(--accent-main)]/12 theme-accent">
                <ClockIcon className="w-3 h-3" />
                {t('readTime', '{{minutes}} min read', { minutes: formatNumber(article.estimatedMinutes) })}
              </span>
            )}
            <h2 className={`${compact ? 'text-sm' : 'text-base @[540px]:text-lg'} font-bold theme-text-primary leading-snug`}>
              {pickGuideText(article.title, language)}
            </h2>
            <p className="text-xs @[540px]:text-[13px] theme-text-secondary leading-relaxed">
              {pickGuideText(article.summary, language)}
            </p>
          </div>

          {article.path && (
            <CustomButton
              type="button"
              variant="primary"
              size="sm"
              iconRight={ArrowRightIcon}
              onClick={() => handleGo(article.path!)}
              className={`shrink-0 ${isRTL ? '[&_svg]:rotate-180' : ''}`}
            >
              {t('openModule', 'Open Module')}
            </CustomButton>
          )}
        </div>
      </div>

      {/* Step-by-Step Guide */}
      <div className="space-y-3">
        <h3 className="text-[11px] font-bold uppercase tracking-wider theme-text-secondary px-1">
          {t('stepsHeading', 'Step-by-Step Guide')}
        </h3>

        <div className="space-y-2.5">
          {article.steps.map((step, idx) => (
            <div
              key={idx}
              className="p-4 theme-radius-card theme-bg-surface border-0 shadow-2xs flex items-start gap-3.5"
            >
              <div className="w-7 h-7 rounded-xl bg-[var(--accent-main)]/15 theme-accent font-mono text-xs font-bold flex items-center justify-center shrink-0">
                {formatNumber(idx + 1)}
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <div className="space-y-1">
                  <h4 className="text-[13px] font-bold theme-text-primary leading-snug">
                    {pickGuideText(step.title, language)}
                  </h4>
                  <p className="text-xs theme-text-secondary leading-relaxed">
                    {pickGuideText(step.description, language)}
                  </p>
                </div>

                {step.tip && (
                  <div className="p-2.5 rounded-xl theme-bg-app border-0 flex items-start gap-2 text-[11px] theme-text-secondary">
                    <InfoIcon className="w-3.5 h-3.5 theme-accent shrink-0 mt-0.5" />
                    <span>
                      <strong className="theme-text-primary">{t('tipLabel', 'Tip')}:</strong>{' '}
                      {pickGuideText(step.tip, language)}
                    </span>
                  </div>
                )}

                {step.actionPath && (
                  <CustomButton
                    type="button"
                    variant="sub"
                    size="xs"
                    iconRight={ArrowRightIcon}
                    onClick={() => handleGo(step.actionPath!)}
                    className={isRTL ? '[&_svg]:rotate-180' : ''}
                  >
                    {pickGuideText(step.actionLabel, language) || t('openModule', 'Open Module')}
                  </CustomButton>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* FAQs */}
      {article.faqs && article.faqs.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-[11px] font-bold uppercase tracking-wider theme-text-secondary px-1">
            {t('faqHeading', 'Frequently Asked Questions')}
          </h3>

          <div className="space-y-2">
            {article.faqs.map((faq) => {
              const isOpen = openFaqId === faq.id;
              return (
                <div key={faq.id} className="theme-radius-card theme-bg-surface border-0 shadow-2xs overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                    className="w-full px-4 py-3 flex items-center justify-between gap-2 text-start bg-transparent border-0 cursor-pointer hover:theme-bg-app/50 transition-colors"
                  >
                    <span className="text-xs font-bold theme-text-primary">
                      {pickGuideText(faq.question, language)}
                    </span>
                    <ChevronIcon
                      isOpen={isOpen}
                      className="w-4 h-4 theme-text-secondary shrink-0"
                    />
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-3.5 text-xs theme-text-secondary leading-relaxed">
                      {pickGuideText(faq.answer, language)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default GuideArticleViewer;
