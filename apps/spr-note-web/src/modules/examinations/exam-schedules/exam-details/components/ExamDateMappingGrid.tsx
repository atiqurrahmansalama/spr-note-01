import React, { useState, useMemo } from 'react';
import CustomInput from '../../../../../components/ui/custom-input';
import ActionMenu from '../../../../../components/ui/ActionMenu';
import {
  CalendarIcon,
  ClockIcon,
  BookOpenIcon,
  DotsVerticalIcon,
  SparklesIcon,
} from '../../../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../../../locales';
import {
  generateDateRange,
  formatDateLabel,
  formatCleanRange,
  parseLocalDate,
} from '../../utils/examScheduleUtils';
import { ExamDateMappingGridProps, ExamScheduleDay } from '../types';

/**
 * ExamDateMappingGrid
 * Borderless soft-surface day-by-day scheduler with weekly holiday awareness.
 */
export default function ExamDateMappingGrid({
  startDate,
  endDate,
  scheduleDays = [],
  shifts = [],
  weekendDayIndexes = [],
  onChange,
  defaultExpanded = false,
  nestedInSurface = false,
}: ExamDateMappingGridProps) {
  const { t, formatNumber } = useExamSchedulesTranslation();
  const [presetIndex, setPresetIndex] = useState(0);

  const dateList = useMemo(() => generateDateRange(startDate, endDate), [startDate, endDate]);

  const resolvedShifts = useMemo(() => {
    if (Array.isArray(shifts) && shifts.length > 0) {
      return shifts;
    }
    return [
      {
        id: 'shift_1',
        name: t('examFormShiftFallback', 'Shift {index}', { index: 1 }),
        startTime: '09:00 AM',
        endTime: '11:00 AM',
      },
    ];
  }, [shifts, t]);

  const dayMap = useMemo(() => {
    const map: Record<string, { type: 'EXAM_DAY' | 'PREPARATION_GAP'; shiftCount: number }> = {};
    if (Array.isArray(scheduleDays)) {
      scheduleDays.forEach((item) => {
        if (item && item.date) {
          const isGap = item.type === 'PREPARATION_GAP' || item.type === 'EXAM_BREAK';
          let count = 1;
          if (isGap) {
            count = 0;
          } else if (typeof item.shiftCount === 'number') {
            count = Math.max(1, Math.min(item.shiftCount, resolvedShifts.length));
          } else if (item.type === 'DUAL_EXAM') {
            count = Math.min(2, resolvedShifts.length);
          } else if (item.type === 'MULTI_EXAM' && Array.isArray(item.shifts)) {
            count = Math.min(item.shifts.length, resolvedShifts.length);
          }
          map[item.date] = {
            type: isGap ? 'PREPARATION_GAP' : 'EXAM_DAY',
            shiftCount: count,
          };
        }
      });
    }
    dateList.forEach((dt: string) => {
      if (!map[dt]) {
        map[dt] = { type: 'EXAM_DAY', shiftCount: 1 };
      }
    });
    return map;
  }, [dateList, scheduleDays, resolvedShifts.length]);

  const updateDayConfig = (
    dateStr: string,
    newType: 'EXAM_DAY' | 'PREPARATION_GAP',
    shiftCount = 1
  ) => {
    const isGap = newType === 'PREPARATION_GAP';
    const effectiveShiftCount = isGap ? 0 : Math.max(1, Math.min(shiftCount, resolvedShifts.length));
    const effectiveType = isGap
      ? 'PREPARATION_GAP'
      : effectiveShiftCount === 2
      ? 'DUAL_EXAM'
      : effectiveShiftCount > 2
      ? 'MULTI_EXAM'
      : 'EXAM_DAY';

    const updated: ExamScheduleDay[] = dateList.map((dt: string) => {
      if (dt === dateStr) {
        return { date: dt, type: effectiveType, shiftCount: effectiveShiftCount };
      }
      const existing = dayMap[dt];
      const exIsGap = existing?.type === 'PREPARATION_GAP';
      const exCount = exIsGap ? 0 : existing?.shiftCount || 1;
      const exType = exIsGap
        ? 'PREPARATION_GAP'
        : exCount === 2
        ? 'DUAL_EXAM'
        : exCount > 2
        ? 'MULTI_EXAM'
        : 'EXAM_DAY';
      return { date: dt, type: exType, shiftCount: exCount };
    });
    onChange?.(updated);
  };

  const availablePresets = useMemo(() => {
    const totalShifts = Math.max(1, resolvedShifts.length);
    const list: Array<{ id: string; label: string; build: () => ExamScheduleDay[] }> = [
      {
        id: 'all_1_shift',
        label: t('examFormPresetAllOneShift', 'All 1 Shift'),
        build: () => dateList.map((dt: string) => ({ date: dt, type: 'EXAM_DAY', shiftCount: 1 })),
      },
    ];

    if (totalShifts > 1) {
      list.push({
        id: 'all_multi_shift',
        label: t('examFormPresetAllMultiShift', 'All {count} Shifts', {
          count: formatNumber(totalShifts, { useGrouping: false }),
        }),
        build: () =>
          dateList.map((dt: string) => ({
            date: dt,
            type: totalShifts === 2 ? 'DUAL_EXAM' : 'MULTI_EXAM',
            shiftCount: totalShifts,
          })),
      });
    }

    if (weekendDayIndexes.length > 0) {
      list.push({
        id: 'skip_weekends',
        label: t('examFormPresetSkipWeekends', 'Skip Weekends'),
        build: () =>
          dateList.map((dt: string) => {
            const parsed = parseLocalDate(dt);
            const isWeekend = Boolean(parsed && weekendDayIndexes.includes(parsed.getDay()));
            return {
              date: dt,
              type: isWeekend ? 'PREPARATION_GAP' : 'EXAM_DAY',
              shiftCount: isWeekend ? 0 : 1,
            };
          }),
      });
    }

    list.push({
      id: 'alt_1e_1g',
      label: t('examFormPresetAlt', 'Alternate (1E + 1G)'),
      build: () =>
        dateList.map((dt: string, idx: number) => ({
          date: dt,
          type: idx % 2 === 0 ? 'EXAM_DAY' : 'PREPARATION_GAP',
          shiftCount: idx % 2 === 0 ? 1 : 0,
        })),
    });

    list.push({
      id: 'block_2e_1g',
      label: t('examFormPresetBlock', 'Block (2E + 1G)'),
      build: () =>
        dateList.map((dt: string, idx: number) => ({
          date: dt,
          type: idx % 3 === 2 ? 'PREPARATION_GAP' : 'EXAM_DAY',
          shiftCount: idx % 3 === 2 ? 0 : 1,
        })),
    });

    return list;
  }, [dateList, resolvedShifts.length, weekendDayIndexes, t, formatNumber]);

  const handleCyclePreset = (e: React.MouseEvent) => {
    e?.stopPropagation();
    if (availablePresets.length === 0) return;
    const nextIdx = (presetIndex + 1) % availablePresets.length;
    setPresetIndex(nextIdx);
    onChange?.(availablePresets[nextIdx].build());
  };

  const totalExamSlotsCount = useMemo(
    () =>
      dateList.reduce((acc: number, dt: string) => {
        const entry = dayMap[dt];
        if (!entry || entry.type === 'PREPARATION_GAP') return acc;
        return acc + (entry.shiftCount || 1);
      }, 0),
    [dateList, dayMap]
  );

  const totalActiveExamDays = useMemo(
    () => dateList.filter((dt: string) => dayMap[dt]?.type !== 'PREPARATION_GAP').length,
    [dateList, dayMap]
  );

  const prepGapsCount = useMemo(
    () => dateList.filter((dt: string) => dayMap[dt]?.type === 'PREPARATION_GAP').length,
    [dateList, dayMap]
  );

  if (dateList.length === 0) {
    return null;
  }

  const summaryValue =
    prepGapsCount > 0
      ? t('examFormScheduleSummaryGaps', '{slots} Exams ({days} Days) - {gaps} Gaps', {
          slots: formatNumber(totalExamSlotsCount, { useGrouping: false }),
          days: formatNumber(totalActiveExamDays, { useGrouping: false }),
          gaps: formatNumber(prepGapsCount, { useGrouping: false }),
        })
      : t('examFormScheduleSummary', '{slots} Exams ({days} Days)', {
          slots: formatNumber(totalExamSlotsCount, { useGrouping: false }),
          days: formatNumber(totalActiveExamDays, { useGrouping: false }),
        });

  const getActionMenuItems = (dt: string) => {
    const items = [];
    for (let k = 1; k <= resolvedShifts.length; k++) {
      const shiftNames = resolvedShifts
        .slice(0, k)
        .map((s, i) =>
          (s.name || t('examFormShiftFallback', 'Shift {index}', { index: i + 1 }))
            .replace(/\s*\([^)]*\)/g, '')
            .trim()
        )
        .join(' + ');
      items.push({
        label: `${formatNumber(k, { useGrouping: false })} (${shiftNames})`,
        onClick: () => updateDayConfig(dt, 'EXAM_DAY', k),
      });
    }

    return items;
  };

  return (
    <CustomInput
      label={t('examFormScheduleGapsLabel', 'Exam Schedule & Study Gaps')}
      icon={CalendarIcon}
      value={summaryValue}
      collapsible={true}
      defaultExpanded={defaultExpanded}
      headerAction={
        availablePresets.length > 0 ? (
          <button
            type="button"
            onClick={handleCyclePreset}
            title={t('examFormPresetTooltip', 'Click to cycle and apply next schedule preset')}
            className="px-2.5 py-1 rounded-xl text-[11px] font-bold theme-bg-surface border-0 hover:bg-[var(--accent-main)]/12 theme-text-primary hover:theme-accent transition-all cursor-pointer shadow-2xs active:scale-95 flex items-center gap-1.5 shrink-0"
          >
            <SparklesIcon className="w-3 h-3 theme-accent shrink-0" />
            <span className="truncate hidden @[480px]:inline">
              {availablePresets[presetIndex % availablePresets.length]?.label}
            </span>
            <span className="text-[10px] font-mono theme-text-secondary">
              ({formatNumber((presetIndex % availablePresets.length) + 1, { useGrouping: false })}/
              {formatNumber(availablePresets.length, { useGrouping: false })})
            </span>
          </button>
        ) : null
      }
    >
      <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3 max-h-[460px] overflow-y-auto pe-1 pt-1">
        {dateList.map((dt: string) => {
          const entry = dayMap[dt] || { type: 'EXAM_DAY', shiftCount: 1 };
          const isGap = entry.type === 'PREPARATION_GAP';
          const dateLabel = formatDateLabel(dt);
          const parsedDt = parseLocalDate(dt);
          const isWeekend = Boolean(parsedDt && weekendDayIndexes.includes(parsedDt.getDay()));
          const currentShiftCount = isGap ? 0 : entry.shiftCount || 1;
          const activeShiftsForDay = resolvedShifts.slice(0, currentShiftCount);

          return (
            <div
              key={dt}
              className={`p-3.5 rounded-2xl border-0 ring-0 transition-all duration-150 flex flex-col justify-between gap-2.5 ${
                !isGap
                  ? 'bg-[var(--accent-main)]/12 dark:bg-[var(--accent-main)]/20'
                  : nestedInSurface
                  ? 'theme-bg-surface shadow-2xs opacity-90'
                  : 'theme-bg-app opacity-90'
              }`}
            >
              {/* Top Row: Date & Controls */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {!isGap ? (
                    <CalendarIcon className="w-3.5 h-3.5 theme-text-secondary opacity-45 shrink-0" />
                  ) : (
                    <BookOpenIcon className="w-3.5 h-3.5 theme-text-secondary opacity-45 shrink-0" />
                  )}
                  <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-bold theme-text-primary truncate">
                      {dateLabel}
                    </span>
                    {isWeekend && (
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md theme-bg-warning-soft theme-warning shrink-0">
                        {t('examFormWeekendBadge', 'Weekend')}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <div
                    className={`flex items-center p-0.5 rounded-xl border-0 gap-0.5 ${
                      nestedInSurface && isGap ? 'theme-bg-app' : 'theme-bg-surface/80'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (isGap) updateDayConfig(dt, 'EXAM_DAY', 1);
                      }}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold border-0 transition-all cursor-pointer ${
                        !isGap
                          ? 'theme-bg-accent theme-accent-text shadow-2xs'
                          : 'theme-text-secondary hover:theme-text-primary'
                      }`}
                    >
                      {!isGap && currentShiftCount > 1
                        ? `${t('examFormExamDay', 'Exam')} (${formatNumber(currentShiftCount, { useGrouping: false })}x)`
                        : t('examFormExamDay', 'Exam')}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateDayConfig(dt, 'PREPARATION_GAP', 0)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold border-0 transition-all cursor-pointer ${
                        isGap
                          ? 'theme-bg-accent theme-accent-text shadow-2xs'
                          : 'theme-text-secondary hover:theme-text-primary'
                      }`}
                    >
                      {t('examFormGapDay', 'Gap')}
                    </button>
                  </div>

                  {resolvedShifts.length > 1 && (
                    <ActionMenu
                      align="right"
                      variant="ghost"
                      size="xs"
                      showChevron={false}
                      icon={DotsVerticalIcon}
                      buttonClassName="p-1.5 rounded-xl border-0 bg-transparent hover:theme-bg-surface theme-text-secondary hover:theme-text-primary cursor-pointer transition-colors"
                      items={getActionMenuItems(dt)}
                    />
                  )}
                </div>
              </div>

              {/* Bottom Row: Shift times or Study break note */}
              {!isGap && activeShiftsForDay.length > 0 ? (
                <div className="space-y-1 pt-1">
                  {activeShiftsForDay.map((s, sIdx) => {
                    const cleanShiftName = (
                      s.name || t('examFormShiftFallback', 'Shift {index}', { index: sIdx + 1 })
                    )
                      .replace(/\s*\([^)]*\)/g, '')
                      .trim();
                    return (
                      <div key={s.id || sIdx} className="flex items-center gap-1.5 text-xs">
                        <ClockIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
                        {activeShiftsForDay.length > 1 && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md theme-bg-surface theme-text-secondary shrink-0">
                            {cleanShiftName}
                          </span>
                        )}
                        <span className="font-mono text-[11px] font-semibold theme-text-secondary">
                          {formatCleanRange(s.startTime, s.endTime)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-[11px] font-medium theme-text-secondary pt-1">
                  <BookOpenIcon className="w-3.5 h-3.5 opacity-60 shrink-0" />
                  <span>
                    {t('examFormGapBreakNote', 'Study and revision break (no exam)')}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </CustomInput>
  );
}
