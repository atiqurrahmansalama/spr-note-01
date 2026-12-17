import React, { useMemo } from 'react';
import MetricsGrid, { MetricItem } from '@/components/ui/MetricsGrid';
import CustomInput from '@/components/ui/custom-input';
import CustomButton from '@/components/ui/CustomButton';
import ProgressBar from '@/components/ui/ProgressBar';
import {
  AcademicCapIcon,
  BookOpenIcon,
  CheckIcon,
  DocumentIcon,
  PrinterIcon,
  SaveIcon,
} from '@/components/ui/Icons';
import { useNaziraTajwidTranslation } from '../locales';
import { SheetScoreSummary } from '../types';

export interface SheetScoreSummaryBarProps {
  scoreSummary: SheetScoreSummary;
  remarks: string;
  onRemarksChange: (val: string) => void;
  onSaveDraft: () => void;
  onFinalize: () => void;
  onOpenPrintPreview: () => void;
}

/**
 * SheetScoreSummaryBar
 * Displays live canonical score totals (Part 1 /60, Part 2 /40, Total /100, Grade),
 * evaluator remarks input, and primary persistence/print actions.
 */
export default function SheetScoreSummaryBar({
  scoreSummary,
  remarks,
  onRemarksChange,
  onSaveDraft,
  onFinalize,
  onOpenPrintPreview,
}: SheetScoreSummaryBarProps) {
  const { t, formatNumber } = useNaziraTajwidTranslation();

  const metricItems: MetricItem[] = useMemo(
    () => [
      {
        id: 'part1',
        label: t('part1ScoreLabel', 'Part 1 (Nazirah)'),
        value: `${formatNumber(scoreSummary.part1Obtained)} / ${formatNumber(scoreSummary.part1Max)}`,
        subLabel: t('criteriaScoredLabel', '{{answered}} of {{total}} criteria scored', {
          answered: formatNumber(scoreSummary.parts.part1_nazirah.answeredCount),
          total: formatNumber(scoreSummary.parts.part1_nazirah.totalCriteriaCount),
        }),
        badge: `${formatNumber(scoreSummary.parts.part1_nazirah.percentage)}%`,
        icon: BookOpenIcon,
      },
      {
        id: 'part2',
        label: t('part2ScoreLabel', 'Part 2 (Tajwid Rules)'),
        value: `${formatNumber(scoreSummary.part2Obtained)} / ${formatNumber(scoreSummary.part2Max)}`,
        subLabel: t('criteriaScoredLabel', '{{answered}} of {{total}} criteria scored', {
          answered: formatNumber(scoreSummary.parts.part2_tajwid.answeredCount),
          total: formatNumber(scoreSummary.parts.part2_tajwid.totalCriteriaCount),
        }),
        badge: `${formatNumber(scoreSummary.parts.part2_tajwid.percentage)}%`,
        icon: DocumentIcon,
      },
      {
        id: 'total',
        label: t('totalScoreLabel', 'Total Score'),
        value: `${formatNumber(scoreSummary.totalObtained)} / ${formatNumber(scoreSummary.totalMax)}`,
        subLabel: `${formatNumber(scoreSummary.percentage)}%`,
        badge: t('rubricGuideBadge', '60 + 40 Rubric'),
        icon: AcademicCapIcon,
      },
      {
        id: 'grade',
        label: t('gradeLabel', 'Grade & Standing'),
        value: scoreSummary.answeredCount > 0 ? scoreSummary.gradeResult.grade : '-',
        subLabel:
          scoreSummary.answeredCount > 0
            ? scoreSummary.gradeResult.division || scoreSummary.gradeResult.title
            : t('completionLabel', 'Rubric Completion'),
        badge:
          scoreSummary.answeredCount > 0
            ? scoreSummary.gradeResult.isPass
              ? t('passStatus', 'Pass')
              : t('failStatus', 'Needs Review')
            : `${formatNumber(scoreSummary.completionPct)}%`,
        icon: CheckIcon,
      },
    ],
    [scoreSummary, t, formatNumber]
  );

  return (
    <div className="@container space-y-5">
      <MetricsGrid items={metricItems} variant="kpi" cols={4} />

      <div className="theme-bg-surface rounded-3xl shadow-xs border-0 p-5 @[640px]:p-6 space-y-4">
        <ProgressBar
          value={scoreSummary.answeredCount}
          max={scoreSummary.totalCriteriaCount}
          size="sm"
          variant={scoreSummary.isComplete ? 'success' : 'accent'}
          label={t('completionLabel', 'Rubric Completion')}
          valueLabel={`${formatNumber(scoreSummary.answeredCount)} / ${formatNumber(
            scoreSummary.totalCriteriaCount
          )} (${formatNumber(scoreSummary.completionPct)}%)`}
        />

        <div className="flex flex-col @[760px]:flex-row @[760px]:items-end justify-between gap-4">
          <div className="flex-1 min-w-0">
            <CustomInput
              type="text"
              label={t('remarks', 'Evaluator Remarks')}
              value={remarks}
              onChange={(val: unknown) => onRemarksChange(String(val || ''))}
              placeholder={t(
                'remarksPlaceholder',
                'Optional observation notes for recitation fluency or Tajwid correction...'
              )}
              fullWidth
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <CustomButton
              variant="sub"
              size="md"
              icon={PrinterIcon}
              onClick={onOpenPrintPreview}
            >
              {t('printSheet', 'Print Official Sheet')}
            </CustomButton>

            <CustomButton
              variant="secondary"
              size="md"
              icon={SaveIcon}
              onClick={onSaveDraft}
            >
              {t('saveEvaluation', 'Save Evaluation')}
            </CustomButton>

            <CustomButton
              variant="primary"
              size="md"
              icon={CheckIcon}
              onClick={onFinalize}
            >
              {t('finalizeSheet', 'Save & Finalize')}
            </CustomButton>
          </div>
        </div>
      </div>
    </div>
  );
}
