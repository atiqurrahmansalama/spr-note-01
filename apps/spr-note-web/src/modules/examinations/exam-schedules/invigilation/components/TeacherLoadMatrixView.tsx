import React, { useMemo } from 'react';
import EmptyState from '../../../../../components/ui/EmptyState';
import {
  AlertCircleIcon,
  CheckIcon,
  UserCheckIcon,
} from '../../../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../../../locales';
import { formatShortDateLabel } from '../../utils/examScheduleUtils';
import { InvigilationAssignment, TeacherLoadSlotSummary } from '../types';

export interface TeacherLoadMatrixViewProps {
  assignments: InvigilationAssignment[];
  summaries: TeacherLoadSlotSummary[];
  fairnessScorePct: number;
}

/**
 * TeacherLoadMatrixView
 * Fairness & workload overview matrix: rows = teachers, columns = unique date/shift slots.
 * Highlights back-to-back shift fatigue and computes a live balance score.
 */
export default function TeacherLoadMatrixView({
  assignments,
  summaries,
  fairnessScorePct,
}: TeacherLoadMatrixViewProps) {
  const { t, formatNumber } = useExamSchedulesTranslation();

  const slotColumns = useMemo(() => {
    const map = new Map<string, { key: string; date: string; shiftName: string }>();
    assignments.forEach((a) => {
      const key = `${a.examDate}___${a.shiftId}`;
      if (!map.has(key)) {
        map.set(key, { key, date: a.examDate, shiftName: a.shiftName });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
  }, [assignments]);

  if (summaries.length === 0) {
    return (
      <EmptyState
        icon={UserCheckIcon}
        variant="minimal"
        size="md"
        title={t('invigViewLoad', 'Teacher Load')}
        description={t('invigLoadEmpty', 'No teachers found for duty matrix.')}
        className="rounded-3xl theme-bg-surface"
      />
    );
  }

  return (
    <div className="@container space-y-4 text-start animate-fade-in">
      {/* Fairness Summary Card */}
      <div className="p-4 rounded-3xl theme-bg-surface border-0 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-0.5">
          <div className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary">
            {t('invigFairnessLabel', 'Duty Fairness')}
          </div>
          <div className="text-lg font-bold font-mono theme-accent">
            {formatNumber(fairnessScorePct, { useGrouping: false })}%
          </div>
        </div>
        <div className="flex-1 min-w-[200px] max-w-md h-2.5 rounded-full theme-bg-app overflow-hidden">
          <div
            className="h-full rounded-full theme-bg-accent transition-all duration-300"
            style={{ width: `${Math.min(100, Math.max(0, fairnessScorePct))}%` }}
          />
        </div>
      </div>

      {/* Scrollable Matrix Table */}
      <div className="rounded-3xl theme-bg-surface border-0 shadow-xs overflow-x-auto">
        <table className="w-full text-xs border-collapse min-w-[640px]">
          <thead>
            <tr className="theme-bg-app/60">
              <th className="p-3 text-start font-bold uppercase tracking-wider text-[10px] theme-text-secondary sticky start-0 theme-bg-surface z-10 min-w-[190px]">
                {t('invigTeacherCol', 'Teacher')}
              </th>
              <th className="p-3 text-center font-bold uppercase tracking-wider text-[10px] theme-text-secondary min-w-[80px]">
                {t('invigTotalCol', 'Total')}
              </th>
              {slotColumns.map((col) => (
                <th
                  key={col.key}
                  className="p-2.5 text-center font-semibold text-[10px] theme-text-secondary min-w-[96px]"
                >
                  <div className="font-bold theme-text-primary">{formatShortDateLabel(col.date)}</div>
                  <div className="truncate opacity-80">{col.shiftName}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {summaries.map((row) => (
              <tr
                key={row.teacherId}
                className="hover:theme-bg-app/45 transition-colors"
              >
                <td className="p-3 sticky start-0 theme-bg-surface z-10">
                  <div className="font-bold theme-text-primary truncate">{row.teacherName}</div>
                  {row.hasBackToBackFatigue && (
                    <div className="inline-flex items-center gap-1 text-[10px] font-semibold theme-warning mt-0.5">
                      <AlertCircleIcon className="w-3 h-3 shrink-0" />
                      <span>{t('invigFatigueWarning', 'Back-to-back shifts')}</span>
                    </div>
                  )}
                </td>
                <td className="p-3 text-center">
                  <span className="px-2 py-0.5 rounded-full theme-bg-accent-soft theme-accent font-mono font-bold text-[11px]">
                    {formatNumber(row.totalDuties, { useGrouping: false })}
                  </span>
                </td>
                {slotColumns.map((col) => {
                  const hasDuty = row.slotKeys.has(col.key);
                  return (
                    <td key={col.key} className="p-2 text-center">
                      {hasDuty ? (
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg theme-bg-accent theme-accent-text shadow-2xs">
                          <CheckIcon className="w-3.5 h-3.5 stroke-[2.75]" />
                        </span>
                      ) : (
                        <span className="inline-block w-2 h-2 rounded-full theme-bg-app" />
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
