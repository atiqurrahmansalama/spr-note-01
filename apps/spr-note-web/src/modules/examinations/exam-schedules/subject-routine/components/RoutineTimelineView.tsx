import React, { useMemo } from 'react';
import CustomButton from '../../../../../components/ui/CustomButton';
import EmptyState from '../../../../../components/ui/EmptyState';
import {
  BookOpenIcon,
  CalendarIcon,
  ClockIcon,
  UserCheckIcon,
} from '../../../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../../../locales';
import { formatCleanRange, formatDateLabel, generateDateRange } from '../../utils/examScheduleUtils';
import { SubjectRoutineItem } from '../types';

export interface RoutineTimelineViewProps {
  activeExam: any;
  examShifts: any[];
  rows: SubjectRoutineItem[];
  onOpenInvigilation?: () => void;
  onEditRow?: (item: SubjectRoutineItem) => void;
}

/**
 * RoutineTimelineView
 * Calendar/Timeline perspective showing daily exam density, shifts, halls, study gaps,
 * and direct navigation into Tab 3 (Invigilation Schedule).
 */
export default function RoutineTimelineView({
  activeExam,
  examShifts = [],
  rows = [],
  onOpenInvigilation,
  onEditRow,
}: RoutineTimelineViewProps) {
  const { t, formatNumber } = useExamSchedulesTranslation();

  const timelineDays = useMemo(() => {
    const gapDates = new Set<string>();
    const daySet = new Set<string>();

    if (Array.isArray(activeExam?.scheduleDays)) {
      activeExam.scheduleDays.forEach((d: any) => {
        if (!d?.date) return;
        daySet.add(d.date);
        if (d.type === 'PREPARATION_GAP' || d.type === 'EXAM_BREAK') {
          gapDates.add(d.date);
        }
      });
    }

    if (activeExam?.startDate && activeExam?.endDate) {
      generateDateRange(activeExam.startDate, activeExam.endDate).forEach((dt) => daySet.add(dt));
    }

    rows.forEach((r) => {
      if (r.examDate) daySet.add(String(r.examDate).split('T')[0]);
    });

    const sortedDates = Array.from(daySet).sort();

    return sortedDates.map((date) => {
      const dayRows = rows.filter((r) => String(r.examDate || '').split('T')[0] === date);
      const uniqueClasses = new Set(dayRows.map((r) => r.className || r.classId).filter(Boolean));
      const uniqueRooms = new Set(dayRows.map((r) => String(r.roomNo || '').trim()).filter(Boolean));
      const shiftGroups = examShifts.map((shift) => ({
        shift,
        items: dayRows.filter((r) => String(r.shiftId || 'shift_1') === String(shift.id)),
      }));

      return {
        date,
        isGap: gapDates.has(date),
        rows: dayRows,
        classCount: uniqueClasses.size,
        roomCount: uniqueRooms.size,
        shiftGroups,
      };
    });
  }, [activeExam, examShifts, rows]);

  if (timelineDays.length === 0) {
    return (
      <EmptyState
        icon={CalendarIcon}
        variant="minimal"
        size="md"
        title={t('routineTimelineTitle', 'Daily Exam Load Timeline')}
        description={t(
          'routineTimelineEmpty',
          'No scheduled dates available for this examination session.'
        )}
        className="rounded-3xl theme-bg-surface"
      />
    );
  }

  return (
    <div className="@container space-y-4 text-start animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div>
          <h3 className="text-sm font-bold theme-text-primary">
            {t('routineTimelineTitle', 'Daily Exam Load Timeline')}
          </h3>
          <p className="text-xs theme-text-secondary">
            {t('routineTimelineSub', 'Overview of exam density, halls, and staff demand per day')}
          </p>
        </div>
        {onOpenInvigilation && (
          <CustomButton
            type="button"
            variant="card"
            size="xs"
            icon={UserCheckIcon}
            onClick={onOpenInvigilation}
          >
            {t('routineTimelineManageInvigilation', 'Open Invigilation')}
          </CustomButton>
        )}
      </div>

      <div className="grid grid-cols-1 @[680px]:grid-cols-2 @[1080px]:grid-cols-3 gap-3.5">
        {timelineDays.map((day) => (
          <div
            key={day.date}
            className={`p-4 rounded-3xl border-0 space-y-3 transition-shadow ${
              day.isGap
                ? 'theme-bg-surface/75 opacity-85'
                : 'theme-bg-surface shadow-xs hover:shadow-md'
            }`}
          >
            {/* Date Header */}
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    day.isGap ? 'theme-bg-app theme-text-secondary' : 'theme-bg-accent-soft theme-accent'
                  }`}
                >
                  {day.isGap ? (
                    <BookOpenIcon className="w-4 h-4" />
                  ) : (
                    <CalendarIcon className="w-4 h-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold theme-text-primary truncate">
                    {formatDateLabel(day.date)}
                  </div>
                  <div className="text-[10px] font-mono theme-text-secondary">{day.date}</div>
                </div>
              </div>

              {day.isGap ? (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full theme-bg-app theme-text-secondary shrink-0">
                  {t('routineTimelineGapBadge', 'Study Gap')}
                </span>
              ) : (
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full theme-bg-accent-soft theme-accent shrink-0">
                  {t('routineTimelineExamsCount', '{count} exams', {
                    count: formatNumber(day.rows.length, { useGrouping: false }),
                  })}
                </span>
              )}
            </div>

            {/* Density Pills */}
            {!day.isGap && day.rows.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap text-[10px] font-semibold">
                <span className="px-2 py-0.5 rounded-full theme-bg-app theme-text-secondary">
                  {t('routineTimelineClassesCount', '{count} classes', {
                    count: formatNumber(day.classCount, { useGrouping: false }),
                  })}
                </span>
                <span className="px-2 py-0.5 rounded-full theme-bg-app theme-text-secondary">
                  {t('routineTimelineHallsCount', '{count} halls', {
                    count: formatNumber(day.roomCount, { useGrouping: false }),
                  })}
                </span>
              </div>
            )}

            {/* Shift Breakdown */}
            {day.rows.length === 0 ? (
              <div className="p-3 rounded-2xl theme-bg-app text-[11px] theme-text-secondary text-center">
                {day.isGap
                  ? t('examFormGapBreakNote', 'Study and revision break (no exam)')
                  : t('routineTimelineNoExams', 'No exams scheduled')}
              </div>
            ) : (
              <div className="space-y-2">
                {day.shiftGroups
                  .filter((sg) => sg.items.length > 0)
                  .map(({ shift, items }) => (
                    <div key={shift.id} className="p-2.5 rounded-2xl theme-bg-app space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[10px]">
                        <span className="font-bold theme-text-primary flex items-center gap-1">
                          <ClockIcon className="w-3 h-3 theme-accent" />
                          <span>{shift.name}</span>
                        </span>
                        <span className="font-mono theme-text-secondary">
                          {formatCleanRange(shift.startTime, shift.endTime)}
                        </span>
                      </div>
                      <div className="space-y-1">
                        {items.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => onEditRow?.(item)}
                            className="w-full px-2.5 py-1.5 rounded-xl theme-bg-surface hover:theme-bg-elevated/40 border-0 flex items-center justify-between gap-2 text-start text-[11px] cursor-pointer transition-colors"
                          >
                            <span className="min-w-0 truncate">
                              <span className="font-bold theme-text-primary">{item.subjectName}</span>
                              <span className="theme-text-secondary"> · {item.className}</span>
                            </span>
                            {item.roomNo && (
                              <span className="font-mono text-[10px] theme-accent shrink-0">
                                {item.roomNo}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
