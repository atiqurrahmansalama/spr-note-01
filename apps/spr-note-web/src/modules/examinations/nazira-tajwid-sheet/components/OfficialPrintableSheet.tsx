import React from 'react';
import {
  calculateSheetScoreSummary,
  resolveCriterionScore,
  TAHFIZ_NAZIRA_TAJWID_RUBRIC,
} from '../rubric/naziraTajwidRubric';
import { useNaziraTajwidTranslation } from '../locales';
import {
  CriterionScoreMap,
  NaziraTajwidSheetMetadata,
  OfficialPrintMode,
  RubricCriterion,
  RubricPart,
  RubricTierKey,
} from '../types';

export interface OfficialPrintableSheetProps {
  metadata: NaziraTajwidSheetMetadata;
  scores: CriterionScoreMap;
  gradingRules?: Array<any>;
  institutionLogo?: string;
  institutionName?: string;
  mode?: OfficialPrintMode;
  useLocalizedLabels?: boolean;
  interactive?: boolean;
  onSelectTier?: (criterionId: string, tierKey: RubricTierKey) => void;
  className?: string;
}

/**
 * OfficialPrintableSheet
 * High-fidelity printable & interactive reproduction of the
 * "Tahfiz Program Nazira/Tajwid Exam — Official Use Only" two-column rubric sheet.
 */
export default function OfficialPrintableSheet({
  metadata,
  scores,
  gradingRules = [],
  institutionLogo,
  institutionName,
  mode = 'filled',
  useLocalizedLabels = false,
  interactive = false,
  onSelectTier,
  className = '',
}: OfficialPrintableSheetProps) {
  const { t, formatNumber, isRTL } = useNaziraTajwidTranslation();

  const isBlankMode = mode === 'blank';
  const summary = calculateSheetScoreSummary(
    isBlankMode ? {} : scores,
    gradingRules,
    TAHFIZ_NAZIRA_TAJWID_RUBRIC
  );

  const labelText = (key: string, defaultEnglish: string) =>
    useLocalizedLabels ? t(key, defaultEnglish) : defaultEnglish;

  const numText = (val: number) =>
    useLocalizedLabels ? formatNumber(val) : String(val);

  const part1 = TAHFIZ_NAZIRA_TAJWID_RUBRIC.parts[0];
  const part2 = TAHFIZ_NAZIRA_TAJWID_RUBRIC.parts[1];

  const renderTierCellGroup = (criterion: RubricCriterion) => {
    const resolved = isBlankMode
      ? null
      : resolveCriterionScore(criterion, scores[criterion.id]);

    return (
      <div className="grid grid-cols-3 border-l border-slate-900 shrink-0 w-[165px]">
        {criterion.tiers.map((tier) => {
          const isSelected = Boolean(
            resolved && resolved.isScored && !resolved.isCustom && resolved.tierKey === tier.key
          );
          const canClick = interactive && !isBlankMode && Boolean(onSelectTier);
          return (
            <button
              key={tier.key}
              type="button"
              disabled={!canClick}
              onClick={() => canClick && onSelectTier?.(criterion.id, tier.key)}
              className={`flex flex-col items-center justify-center py-1 px-1 text-center transition-colors ${
                canClick ? 'cursor-pointer hover:bg-slate-100' : 'cursor-default'
              } ${isSelected ? 'bg-slate-900 text-white font-bold' : 'text-slate-900'}`}
            >
              <span className="text-[9.5px] leading-tight whitespace-nowrap">
                {labelText(tier.labelKey, tier.defaultLabel)}
              </span>
              <span className="text-[10px] font-bold leading-tight font-mono">
                {numText(tier.points)}
              </span>
            </button>
          );
        })}
      </div>
    );
  };

  const renderCustomScoreBadge = (criterion: RubricCriterion) => {
    if (isBlankMode) return null;
    const resolved = resolveCriterionScore(criterion, scores[criterion.id]);
    if (!resolved.isScored || !resolved.isCustom) return null;
    return (
      <span className="ms-2 inline-flex items-center px-1.5 py-0.5 rounded bg-slate-900 text-white font-mono text-[10px] font-bold leading-none shrink-0">
        {numText(resolved.points)}/{numText(criterion.maxPoints)}
      </span>
    );
  };

  const renderPartColumn = (part: RubricPart, partObtained: number, extraFillerRows: number) => {
    const partScoreText =
      isBlankMode || summary.parts[part.id].answeredCount === 0
        ? '__'
        : numText(partObtained);

    return (
      <div className="flex flex-col border-slate-900 min-w-0">
        {/* Part Title Bar */}
        <div className="border-b-2 border-slate-900 px-2.5 py-1.5 text-center font-bold text-[15px] text-slate-950 bg-slate-50/70">
          {labelText(part.titleKey, part.defaultTitle)}{' '}
          <span className="underline decoration-1 underline-offset-2 font-mono">
            {partScoreText}
          </span>
          /{numText(part.maxMarks)}
        </div>

        {/* Instruction Row */}
        <div className="border-b border-slate-900 px-2 py-1.5 text-[10.5px] leading-snug text-slate-900 min-h-[38px] flex items-center">
          {labelText(part.instructionKey, part.defaultInstruction)}
        </div>

        {/* Criteria Rows */}
        <div className="flex-1 flex flex-col">
          {part.groups.map((group) => {
            if (!group.isGroupHeader) {
              return group.criteria.map((criterion) => (
                <div
                  key={criterion.id}
                  className="flex items-stretch justify-between border-b border-slate-900 min-h-[30px]"
                >
                  <div className="flex-1 px-2 py-1 text-[12px] font-medium text-slate-950 flex items-center justify-between gap-1">
                    <span>
                      {criterion.numberPrefix || ''}
                      {labelText(criterion.labelKey, criterion.defaultLabel)}
                    </span>
                    {renderCustomScoreBadge(criterion)}
                  </div>
                  {renderTierCellGroup(criterion)}
                </div>
              ));
            }

            return (
              <React.Fragment key={group.id}>
                <div className="border-b border-slate-900 px-2 py-1 text-[12px] font-semibold text-slate-950 min-h-[28px] flex items-center bg-slate-50/40">
                  {labelText(group.labelKey, group.defaultLabel)}
                </div>
                {group.criteria.map((criterion) => (
                  <div
                    key={criterion.id}
                    className="flex items-stretch justify-between border-b border-slate-900 min-h-[30px]"
                  >
                    <div className="flex-1 px-2.5 py-1 text-[11.5px] text-slate-900 flex items-center justify-end gap-1.5 text-end">
                      {renderCustomScoreBadge(criterion)}
                      <span>{labelText(criterion.labelKey, criterion.defaultLabel)}</span>
                    </div>
                    {renderTierCellGroup(criterion)}
                  </div>
                ))}
              </React.Fragment>
            );
          })}

          {/* Subtle lined filler rows matching Part 1 visual balance in the official paper layout */}
          {extraFillerRows > 0 &&
            Array.from({ length: extraFillerRows }).map((_, idx) => (
              <div
                key={`filler-${idx}`}
                className="flex items-stretch justify-between border-b border-slate-200 min-h-[26px] last:border-b-0"
              >
                <div className="flex-1" />
                <div className="w-[165px] border-l border-slate-200" />
              </div>
            ))}
        </div>
      </div>
    );
  };

  return (
    <div
      dir={useLocalizedLabels && isRTL ? 'rtl' : 'ltr'}
      className={`relative bg-white text-slate-950 p-6 font-sans select-none overflow-hidden ${className}`}
    >
      {/* Subtle Institution Watermark */}
      {institutionLogo && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.07]"
        >
          <img
            src={institutionLogo}
            alt=""
            className="w-[340px] h-[340px] object-contain grayscale"
          />
        </div>
      )}

      <div className="relative z-10 space-y-3">
        {/* Official Title Header */}
        <div className="text-center space-y-0.5">
          {institutionName && (
            <div className="text-[11px] font-semibold uppercase tracking-widest text-slate-600">
              {institutionName}
            </div>
          )}
          <h1 className="text-[26px] font-normal tracking-tight text-slate-950 leading-tight">
            {labelText('examTitle', TAHFIZ_NAZIRA_TAJWID_RUBRIC.defaultTitle)}
          </h1>
          <div className="text-[16px] font-bold text-slate-950">
            {labelText('officialUseOnly', TAHFIZ_NAZIRA_TAJWID_RUBRIC.defaultSubtitle)}
          </div>
        </div>

        {/* Inline Underline Metadata Strip */}
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2 pt-2 pb-1 text-[13px] text-slate-950">
          <div className="flex items-baseline gap-1.5 flex-[1.6] min-w-[200px]">
            <span className="font-medium shrink-0">
              {labelText('studentFullName', 'Student Full Name')}
            </span>
            <span className="flex-1 border-b border-slate-900 px-1.5 pb-0.5 min-h-[20px] font-semibold truncate">
              {!isBlankMode ? metadata.studentFullName : ''}
            </span>
          </div>

          <div className="flex items-baseline gap-1.5 flex-[0.7] min-w-[110px]">
            <span className="font-medium shrink-0">
              {labelText('juzGroup', 'Juz Group')}
            </span>
            <span className="flex-1 border-b border-slate-900 px-1.5 pb-0.5 min-h-[20px] font-semibold text-center truncate">
              {!isBlankMode ? metadata.juzGroupName : ''}
            </span>
          </div>

          <div className="flex items-baseline gap-1.5 flex-[1.1] min-w-[160px]">
            <span className="font-medium shrink-0">
              {labelText('teacher', 'Teacher')}
            </span>
            <span className="flex-1 border-b border-slate-900 px-1.5 pb-0.5 min-h-[20px] font-semibold truncate">
              {!isBlankMode ? metadata.teacherName : ''}
            </span>
          </div>

          <div className="flex items-baseline gap-1.5 flex-[1.1] min-w-[160px]">
            <span className="font-medium shrink-0">
              {labelText('evaluator', 'Evaluator')}
            </span>
            <span className="flex-1 border-b border-slate-900 px-1.5 pb-0.5 min-h-[20px] font-semibold truncate">
              {!isBlankMode ? metadata.evaluatorName : ''}
            </span>
          </div>
        </div>

        {/* Main Two-Column Official Rubric Table */}
        <div className="grid grid-cols-2 border-2 border-slate-900 bg-white/85">
          <div className="border-r-2 border-slate-900 min-w-0 flex flex-col">
            {renderPartColumn(part1, summary.part1Obtained, 6)}
          </div>
          <div className="min-w-0 flex flex-col">
            {renderPartColumn(part2, summary.part2Obtained, 0)}
          </div>
        </div>

        {/* Compact Official Summary & Signature Footer */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-1.5 text-[11.5px] text-slate-800">
          <div className="flex items-center gap-4 flex-wrap">
            <span>
              <strong>{labelText('totalScoreLabel', 'Total Score')}:</strong>{' '}
              <span className="font-mono font-bold">
                {isBlankMode || summary.answeredCount === 0
                  ? '__'
                  : numText(summary.totalObtained)}
                /{numText(summary.totalMax)}
              </span>
            </span>
            {!isBlankMode && summary.answeredCount > 0 && (
              <span>
                <strong>{labelText('gradeLabel', 'Grade & Standing')}:</strong>{' '}
                <span className="font-bold">
                  {summary.gradeResult.grade} ({numText(summary.percentage)}%)
                </span>
              </span>
            )}
            {!isBlankMode && metadata.recitedPageRef && (
              <span>
                <strong>{labelText('recitedPageRef', 'Random Page / Surah Ref')}:</strong>{' '}
                {metadata.recitedPageRef}
              </span>
            )}
          </div>

          <div className="flex items-center gap-5">
            <span>
              <strong>{labelText('evaluationDate', 'Evaluation Date')}:</strong>{' '}
              {!isBlankMode && metadata.evaluationDate ? metadata.evaluationDate : '____________'}
            </span>
            <span>
              <strong>{labelText('evaluator', 'Evaluator')}:</strong>{' '}
              <span className="inline-block w-32 border-b border-slate-800" />
            </span>
          </div>
        </div>

        {!isBlankMode && metadata.remarks && (
          <div className="text-[11px] text-slate-700 border-t border-slate-200 pt-1.5">
            <strong>{labelText('remarks', 'Evaluator Remarks')}:</strong> {metadata.remarks}
          </div>
        )}
      </div>
    </div>
  );
}
