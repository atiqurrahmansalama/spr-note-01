import React, { useEffect, useState } from 'react';
import CustomButton from '@/components/ui/CustomButton';
import CustomInput from '@/components/ui/custom-input';
import ProgressBar from '@/components/ui/ProgressBar';
import { CheckIcon, RefreshIcon } from '@/components/ui/Icons';
import { resolveCriterionScore } from '../rubric/naziraTajwidRubric';
import { useNaziraTajwidTranslation } from '../locales';
import {
  CriterionScoreMap,
  PartScoreSummary,
  RubricCriterion,
  RubricPart,
  RubricTierKey,
} from '../types';

export interface RubricPartPanelProps {
  part: RubricPart;
  partSummary: PartScoreSummary;
  scores: CriterionScoreMap;
  onSelectTier: (criterionId: string, tierKey: RubricTierKey) => void;
  onCustomPointsChange: (criterionId: string, rawValue: string | null) => void;
  onClearPart: (partId: RubricPart['id']) => void;
}

interface CustomMarkInputBoxProps {
  criterion: RubricCriterion;
  isCustomActive: boolean;
  points: number;
  onCustomPointsChange: (criterionId: string, rawValue: string | null) => void;
}

/**
 * Compact custom numeric mark input allowing evaluators to enter any custom score (0..maxPoints)
 * alongside the quick-select rubric tiers (Poor / Fair / Good / Excellent).
 */
function CustomMarkInputBox({
  criterion,
  isCustomActive,
  points,
  onCustomPointsChange,
}: CustomMarkInputBoxProps) {
  const { t, formatNumber } = useNaziraTajwidTranslation();
  const [draftText, setDraftText] = useState<string>(() =>
    isCustomActive ? String(points) : ''
  );
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (isFocused) return;
    setDraftText(isCustomActive ? String(points) : '');
  }, [isCustomActive, points, isFocused]);

  const handleChange = (val: unknown) => {
    const raw =
      typeof val === 'string'
        ? val
        : typeof val === 'number'
        ? String(val)
        : (val as any)?.target?.value ?? '';

    setDraftText(raw);

    if (raw.trim() === '') {
      onCustomPointsChange(criterion.id, null);
      return;
    }

    // Preserve intermediate decimal input like "2." while typing
    if (raw.endsWith('.')) return;

    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      onCustomPointsChange(criterion.id, raw);
    }
  };

  const handleBlur = () => {
    setIsFocused(false);
    if (draftText.trim() === '') {
      onCustomPointsChange(criterion.id, null);
      return;
    }
    const parsed = Number(draftText);
    if (Number.isFinite(parsed)) {
      onCustomPointsChange(criterion.id, String(parsed));
      setDraftText(
        String(Math.round(Math.min(Math.max(parsed, 0), criterion.maxPoints) * 100) / 100)
      );
    } else {
      setDraftText(isCustomActive ? String(points) : '');
    }
  };

  return (
    <div
      className={`relative flex flex-col justify-between gap-1 px-2.5 py-1.5 rounded-xl border-0 ring-0 transition-all ${
        isCustomActive
          ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25'
          : 'theme-bg-surface hover:theme-bg-elevated/60'
      }`}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="text-[10px] font-semibold theme-text-secondary truncate">
          {t('customMarkLabel', 'Custom')}
        </span>
        {isCustomActive && (
          <span className="w-4 h-4 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shadow-xs shrink-0">
            <CheckIcon className="w-2.5 h-2.5" />
          </span>
        )}
      </div>

      <CustomInput
        type="number"
        size="xs"
        variant="borderless"
        min={0}
        max={criterion.maxPoints}
        step={0.5}
        allowDecimals={true}
        allowNegative={false}
        scrollable={true}
        value={draftText}
        onChange={handleChange}
        onFocus={() => setIsFocused(true)}
        onBlur={handleBlur}
        placeholder={t('customMarkPlaceholder', '0-{{max}}', {
          max: formatNumber(criterion.maxPoints),
        })}
        aria-label={t('customMarkAriaLabel', 'Custom mark out of {{max}}', {
          max: formatNumber(criterion.maxPoints),
        })}
        suffix={
          <span className="text-[10px] font-mono theme-text-secondary">
            /{formatNumber(criterion.maxPoints)}
          </span>
        }
        className="!min-h-[26px] !h-6 !px-1"
        inputClassName="text-xs font-mono font-extrabold text-start"
      />
    </div>
  );
}

/**
 * RubricPartPanel
 * Borderless soft-surface interactive scoring card for Part 1 (Nazirah /60) or Part 2 (Tajwid Rules /40).
 * Supports both preset tier buttons (Poor / Fair / Good / Excellent) and custom numeric marks per criterion.
 */
export default function RubricPartPanel({
  part,
  partSummary,
  scores,
  onSelectTier,
  onCustomPointsChange,
  onClearPart,
}: RubricPartPanelProps) {
  const { t, formatNumber } = useNaziraTajwidTranslation();

  const renderCriterionRow = (criterion: RubricCriterion) => {
    const resolved = resolveCriterionScore(criterion, scores[criterion.id]);

    return (
      <div
        key={criterion.id}
        className={`rounded-2xl p-3.5 @[520px]:p-4 border-0 transition-colors ${
          criterion.isSubItem ? 'theme-bg-app ms-3 @[520px]:ms-5' : 'theme-bg-app'
        }`}
      >
        <div className="flex flex-col gap-2.5">
          {/* Criterion Label & Active Awarded Score */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              <span className="text-sm font-semibold theme-text-primary">
                {criterion.numberPrefix || ''}
                {t(criterion.labelKey, criterion.defaultLabel)}
              </span>
              <span className="text-[11px] font-mono theme-text-secondary">
                ({t('outOf', 'Out of {{max}}', { max: formatNumber(criterion.maxPoints) })})
              </span>
            </div>

            {resolved.isScored && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 theme-accent shrink-0">
                {formatNumber(resolved.points)} / {formatNumber(criterion.maxPoints)}
              </span>
            )}
          </div>

          {/* Preset Tier Buttons + Custom Numeric Mark Input */}
          <div
            role="radiogroup"
            aria-label={t(criterion.labelKey, criterion.defaultLabel)}
            className="grid grid-cols-2 @[440px]:grid-cols-4 gap-2 w-full"
          >
            {criterion.tiers.map((tier) => {
              const isSelected = !resolved.isCustom && resolved.tierKey === tier.key;
              return (
                <button
                  key={tier.key}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => onSelectTier(criterion.id, tier.key)}
                  className={`relative flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl border-0 ring-0 cursor-pointer transition-all text-start select-none ${
                    isSelected
                      ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 theme-text-primary font-bold'
                      : 'theme-bg-surface hover:theme-bg-elevated/60 theme-text-secondary font-medium'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] leading-tight truncate">
                      {t(tier.labelKey, tier.defaultLabel)}
                    </div>
                    <div
                      className={`text-sm font-mono font-extrabold leading-tight ${
                        isSelected ? 'theme-accent' : 'theme-text-primary'
                      }`}
                    >
                      {formatNumber(tier.points)}
                    </div>
                  </div>

                  {isSelected && (
                    <span className="w-4.5 h-4.5 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shadow-xs shrink-0">
                      <CheckIcon className="w-2.5 h-2.5" />
                    </span>
                  )}
                </button>
              );
            })}

            <CustomMarkInputBox
              criterion={criterion}
              isCustomActive={resolved.isCustom}
              points={resolved.points}
              onCustomPointsChange={onCustomPointsChange}
            />
          </div>
        </div>
      </div>
    );
  };

  return (
    <section className="@container theme-bg-surface rounded-3xl shadow-xs border-0 p-5 @[640px]:p-6 flex flex-col gap-5">
      {/* Part Header & Live Marks Pill */}
      <div className="flex flex-col @[460px]:flex-row @[460px]:items-start justify-between gap-3">
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-base @[520px]:text-lg font-extrabold theme-text-primary tracking-tight">
              {t(part.titleKey, part.defaultTitle)}
            </h2>
            <span className="px-3 py-1 rounded-full text-xs font-mono font-extrabold bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 theme-accent border-0">
              {formatNumber(partSummary.obtained)} / {formatNumber(partSummary.maxMarks)}
            </span>
          </div>
          <p className="text-xs theme-text-secondary leading-relaxed">
            {t(part.instructionKey, part.defaultInstruction)}
          </p>
        </div>

        {partSummary.answeredCount > 0 && (
          <CustomButton
            variant="ghost"
            size="xs"
            icon={RefreshIcon}
            onClick={() => onClearPart(part.id)}
            className="shrink-0 self-start"
          >
            {t('clearPart', 'Clear Part')}
          </CustomButton>
        )}
      </div>

      {/* Part Completion Progress */}
      <ProgressBar
        value={partSummary.answeredCount}
        max={partSummary.totalCriteriaCount}
        size="xs"
        variant="accent"
        label={t('criteriaScoredLabel', '{{answered}} of {{total}} criteria scored', {
          answered: formatNumber(partSummary.answeredCount),
          total: formatNumber(partSummary.totalCriteriaCount),
        })}
        valueLabel={`${formatNumber(partSummary.percentage)}%`}
      />

      {/* Rubric Groups & Criteria */}
      <div className="space-y-3">
        {part.groups.map((group) => {
          if (!group.isGroupHeader) {
            return group.criteria.map((criterion) => renderCriterionRow(criterion));
          }

          return (
            <div key={group.id} className="space-y-2 pt-1">
              <div className="px-1 flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
                  {t(group.labelKey, group.defaultLabel)}
                </h3>
              </div>
              <div className="space-y-2">
                {group.criteria.map((criterion) => renderCriterionRow(criterion))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
