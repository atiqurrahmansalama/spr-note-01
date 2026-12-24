import React, { useMemo, useState } from 'react';
import MetricsGrid, { type MetricItem } from '@/components/ui/MetricsGrid';
import {
  TrendChart,
  DimensionBreakdownPanel,
  formatCompactCount,
  type TrendDataPoint,
  type ChartSeriesConfig,
  type DimensionBreakdownItem,
} from '@/components/analytics';
import type { SegmentedSwitchOption } from '@/components/ui/SegmentedSwitch';
import {
  CalendarIcon,
  CheckCircleIcon,
  ClockIcon,
  TrendingUpIcon,
  UsersIcon,
  AlertCircleIcon,
} from '@/components/ui/Icons';
import type { AttendanceRowItem, DayHeaderItem } from './AttendanceTable';
import { useAttendanceAnalyticsTranslation } from './attendance-analytics/locales';

export type AttendanceAnalyticsMetric = 'combined' | 'present' | 'issues';

export interface AttendanceAnalyticsToggleButtonProps {
  active: boolean;
  onToggle: () => void;
  className?: string;
}

/**
 * Shared Analytics Toggle Button placed inside every Attendance FilterBox toolbar
 * alongside QR Check-In and Take Attendance. Mirrors Progress Reports' Analytics control.
 */
export const AttendanceAnalyticsToggleButton: React.FC<AttendanceAnalyticsToggleButtonProps> = ({
  active,
  onToggle,
  className = '',
}) => {
  const { t } = useAttendanceAnalyticsTranslation();

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={active}
      title={active ? t('hideAnalytics', 'Hide Analytics') : t('showAnalytics', 'Show Analytics')}
      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border-0 transition-colors duration-150 flex items-center gap-1.5 cursor-pointer shadow-2xs shrink-0 select-none whitespace-nowrap ${
        active
          ? 'theme-bg-accent theme-accent-text'
          : 'theme-bg-sub hover:theme-bg-elevated theme-text-secondary hover:theme-text-primary'
      } ${className}`}
    >
      <TrendingUpIcon className="w-3.5 h-3.5 shrink-0" />
      <span>{t('analytics', 'Analytics')}</span>
    </button>
  );
};

export interface AttendanceAnalyticsPanelProps {
  rows: AttendanceRowItem[];
  daysHeader: DayHeaderItem[];
  entityLabel?: string;
  title?: string;
  exportFilename?: string;
  isLoading?: boolean;
  className?: string;
}

function formatDayShort(dateStr: string, dayNum?: number | string): string {
  if (!dateStr) return String(dayNum || '');
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const mIdx = Math.max(0, Math.min(11, parseInt(parts[1], 10) - 1));
  return `${parseInt(parts[2], 10)} ${monthNames[mIdx] || ''}`.trim();
}

/**
 * Reusable Enterprise Attendance Analytics Panel
 * Mirrors Progress Reports' Analytics dashboard across every Attendance sheet:
 * 4 KPI cards + Daily Attendance Trend chart + Status Distribution breakdown card.
 * Pure Single-Source-of-Truth computation derived strictly from active filtered matrix data.
 */
export const AttendanceAnalyticsPanel: React.FC<AttendanceAnalyticsPanelProps> = ({
  rows = [],
  daysHeader = [],
  entityLabel = 'Students',
  title,
  exportFilename = 'attendance_analytics',
  isLoading = false,
  className = '',
}) => {
  const { t, formatNumber } = useAttendanceAnalyticsTranslation();
  const [activeMetric, setActiveMetric] = useState<AttendanceAnalyticsMetric>('combined');

  const analytics = useMemo(() => {
    let totalPresent = 0;
    let totalLate = 0;
    let totalAbsent = 0;
    let totalLeave = 0;
    let totalHalfDay = 0;
    let activeDaysCount = 0;

    const entitySet = new Set<string>();
    (rows || []).forEach((row, rIdx) => {
      const key = String(row.student_id || row.user_id || row.id || row.row_key || rIdx);
      entitySet.add(key);
    });

    const trendPoints: TrendDataPoint[] = (daysHeader || []).map((dayHeader) => {
      const dateStr = String(dayHeader.date || '');
      const isHoliday = Boolean(dayHeader.is_holiday || dayHeader.is_weekend || dayHeader.is_disabled);
      let dayPresent = 0;
      let dayLate = 0;
      let dayAbsent = 0;
      let dayLeave = 0;
      let dayHalfDay = 0;

      if (!isHoliday) {
        (rows || []).forEach((row) => {
          const dailyMap = row.daily_statuses || row.records || {};
          const rawCell =
            dailyMap[dateStr] !== undefined
              ? dailyMap[dateStr]
              : dailyMap[dayHeader.day as number];
          const status = String(
            typeof rawCell === 'object' ? rawCell?.status || '' : rawCell || ''
          ).toUpperCase();

          if (!status || status === 'NOT_APPLICABLE' || status === 'HOLIDAY' || status === 'WEEKEND') {
            return;
          }
          if (status === 'PRESENT') dayPresent += 1;
          else if (status === 'LATE') dayLate += 1;
          else if (status === 'ABSENT') dayAbsent += 1;
          else if (status === 'ON_LEAVE' || status === 'LEAVE' || status === 'EXCUSED') dayLeave += 1;
          else if (status === 'HALF_DAY') dayHalfDay += 1;
        });
      }

      const dayMarked = dayPresent + dayLate + dayAbsent + dayLeave + dayHalfDay;
      if (dayMarked > 0) activeDaysCount += 1;

      totalPresent += dayPresent;
      totalLate += dayLate;
      totalAbsent += dayAbsent;
      totalLeave += dayLeave;
      totalHalfDay += dayHalfDay;

      const dayRate =
        dayMarked > 0
          ? Number((((dayPresent + dayLate + dayHalfDay * 0.5) / dayMarked) * 100).toFixed(1))
          : 0;

      return {
        key: dateStr || String(dayHeader.day),
        label: formatDayShort(dateStr, dayHeader.day),
        dateStr,
        dayName: dayHeader.weekday ? String(dayHeader.weekday) : undefined,
        present: dayPresent,
        absent: dayAbsent,
        late: dayLate,
        leave: dayLeave,
        values: {
          present: dayPresent,
          absent: dayAbsent,
          late: dayLate,
          leave: dayLeave,
        },
        value: dayPresent,
        secondaryValue: dayAbsent,
        tertiaryValue: dayLate,
        totalCount: dayMarked,
        rate: dayRate,
        entitiesCount: entitySet.size,
      };
    });

    const totalRecorded = totalPresent + totalLate + totalAbsent + totalLeave + totalHalfDay;
    const weightedPresent = totalPresent + totalLate + totalHalfDay * 0.5;
    const attendanceRate =
      totalRecorded > 0 ? Number(((weightedPresent / totalRecorded) * 100).toFixed(1)) : 0;

    const pct = (count: number) =>
      totalRecorded > 0 ? Number(((count / totalRecorded) * 100).toFixed(1)) : 0;

    const breakdownItems: DimensionBreakdownItem[] = [
      {
        id: 'PRESENT',
        label: t('statusPresent', 'Present'),
        primaryValue: totalPresent,
        totalCount: totalPresent,
        percentOfTotal: pct(totalPresent),
        color: 'var(--color-success, #10b981)',
      },
      {
        id: 'ABSENT',
        label: t('statusAbsent', 'Absent'),
        primaryValue: totalAbsent,
        totalCount: totalAbsent,
        percentOfTotal: pct(totalAbsent),
        color: 'var(--color-danger, #f43f5e)',
      },
      {
        id: 'LATE',
        label: t('statusLate', 'Late'),
        primaryValue: totalLate,
        totalCount: totalLate,
        percentOfTotal: pct(totalLate),
        color: 'var(--color-warning, #f59e0b)',
      },
      {
        id: 'LEAVE',
        label: t('statusLeave', 'On Leave'),
        primaryValue: totalLeave,
        totalCount: totalLeave,
        percentOfTotal: pct(totalLeave),
        color: 'var(--accent-main)',
      },
      ...(totalHalfDay > 0
        ? [
            {
              id: 'HALF_DAY',
              label: t('statusHalfDay', 'Half Day'),
              primaryValue: totalHalfDay,
              totalCount: totalHalfDay,
              percentOfTotal: pct(totalHalfDay),
              color: 'var(--color-info, #0ea5e9)',
            },
          ]
        : []),
    ];

    const topItem = [...breakdownItems].sort(
      (a, b) => (b.primaryValue || 0) - (a.primaryValue || 0)
    )[0];

    const insightText =
      totalRecorded > 0 && topItem
        ? t(
            'insightBalanced',
            'Attendance rate stands at {{rate}}% across {{entities}} {{label}} ({{recorded}} marked entries). {{topLabel}} accounts for the largest share ({{topCount}}).',
            {
              rate: formatNumber(attendanceRate),
              entities: formatNumber(entitySet.size),
              label: entityLabel,
              recorded: formatNumber(totalRecorded),
              topLabel: topItem.label || '',
              topCount: formatNumber(topItem.primaryValue || 0),
            }
          )
        : t(
            'insightEmpty',
            'No marked attendance entries were found for the active date range and filter selection.'
          );

    const kpis: MetricItem[] = [
      {
        id: 'attendance_rate',
        label: t('kpiRate', 'Attendance Rate'),
        value: `${formatNumber(attendanceRate)}%`,
        subLabel: t('kpiRateSub', '{{recorded}} marked entries', {
          recorded: formatNumber(totalRecorded),
        }),
        icon: TrendingUpIcon,
        color: attendanceRate >= 80 ? 'emerald' : attendanceRate >= 60 ? 'amber' : 'rose',
      },
      {
        id: 'total_present',
        label: t('kpiPresent', 'Total Present'),
        value: formatNumber(totalPresent),
        subLabel: t('kpiPresentSub', '{{pct}}% of marked', {
          pct: formatNumber(pct(totalPresent)),
        }),
        icon: CheckCircleIcon,
        color: 'emerald',
      },
      {
        id: 'total_absent',
        label: t('kpiAbsent', 'Total Absent'),
        value: formatNumber(totalAbsent),
        subLabel: t('kpiAbsentSub', '{{pct}}% of marked', {
          pct: formatNumber(pct(totalAbsent)),
        }),
        icon: AlertCircleIcon,
        color: 'rose',
      },
      {
        id: 'late_leave',
        label: t('kpiLateLeave', 'Late & On Leave'),
        value: formatNumber(totalLate + totalLeave),
        subLabel: t('kpiLateLeaveSub', '{{late}} late · {{leave}} leave', {
          late: formatNumber(totalLate),
          leave: formatNumber(totalLeave),
        }),
        icon: ClockIcon,
        color: 'amber',
      },
    ];

    return {
      kpis,
      trendPoints,
      breakdownItems,
      insightText,
      entityCount: entitySet.size,
      activeDaysCount,
      totalPresent,
      totalAbsent,
      totalLate,
      totalLeave,
      totalRecorded,
      attendanceRate,
    };
  }, [daysHeader, entityLabel, formatNumber, rows, t]);

  const metricOptions = useMemo<SegmentedSwitchOption[]>(
    () => [
      { value: 'combined', id: 'combined', label: t('metricAll', 'All'), icon: TrendingUpIcon },
      { value: 'present', id: 'present', label: t('metricPresent', 'Present'), icon: CheckCircleIcon },
      { value: 'issues', id: 'issues', label: t('metricIssues', 'Absent & Late'), icon: ClockIcon },
    ],
    [t]
  );

  const series = useMemo<ChartSeriesConfig[]>(() => {
    const list: ChartSeriesConfig[] = [];
    if (activeMetric === 'combined' || activeMetric === 'present') {
      list.push({
        key: 'present',
        label: t('seriesPresent', 'Present'),
        color: 'bg-[var(--color-success)]',
        strokeColor: 'var(--color-success, #10b981)',
        fillColor: 'var(--color-success, #10b981)',
        indicatorClass: 'bg-emerald-500',
        unit: '',
      });
    }
    if (activeMetric === 'combined' || activeMetric === 'issues') {
      list.push({
        key: 'absent',
        label: t('seriesAbsent', 'Absent'),
        color: 'bg-[var(--color-danger)]',
        strokeColor: 'var(--color-danger, #f43f5e)',
        fillColor: 'var(--color-danger, #f43f5e)',
        indicatorClass: 'bg-rose-500',
        unit: '',
      });
      list.push({
        key: 'late',
        label: t('seriesLate', 'Late'),
        color: 'bg-[var(--color-warning)]',
        strokeColor: 'var(--color-warning, #f59e0b)',
        fillColor: 'var(--color-warning, #f59e0b)',
        indicatorClass: 'bg-amber-500',
        unit: '',
      });
    }
    return list;
  }, [activeMetric, t]);

  const trendKpis = useMemo(
    () => [
      {
        id: 'rate',
        label: t('kpiRate', 'Attendance Rate'),
        value: `${formatNumber(analytics.attendanceRate)}%`,
        borderVar: 'var(--accent-main)',
      },
      {
        id: 'present',
        label: t('seriesPresent', 'Present'),
        value: formatCompactCount(analytics.totalPresent),
        borderVar: 'var(--color-success, #10b981)',
      },
      ...(activeMetric === 'present'
        ? [
            {
              id: 'days',
              label: t('footerDays', 'Active Days'),
              value: formatNumber(analytics.activeDaysCount),
              borderVar: 'var(--color-info, #0ea5e9)',
            },
          ]
        : [
            {
              id: 'absent',
              label: t('seriesAbsent', 'Absent'),
              value: formatCompactCount(analytics.totalAbsent),
              borderVar: 'var(--color-danger, #f43f5e)',
            },
            {
              id: 'late',
              label: t('seriesLate', 'Late'),
              value: formatCompactCount(analytics.totalLate),
              borderVar: 'var(--color-warning, #f59e0b)',
            },
          ]),
    ],
    [activeMetric, analytics, formatNumber, t]
  );

  const footerFields = useMemo(
    () => [
      {
        id: 'entities',
        label: t('footerEntities', 'Total {{label}}', { label: entityLabel }),
        icon: UsersIcon,
        items: [formatNumber(analytics.entityCount)],
        emptyText: '0',
      },
      {
        id: 'days',
        label: t('footerDays', 'Active Days'),
        icon: CalendarIcon,
        items: [formatNumber(analytics.activeDaysCount)],
        emptyText: '0',
      },
    ],
    [analytics.activeDaysCount, analytics.entityCount, entityLabel, formatNumber, t]
  );

  if (isLoading) {
    return (
      <div className={`@container space-y-4 w-full animate-pulse ${className}`}>
        <div className="grid grid-cols-2 @[720px]:grid-cols-4 gap-3.5">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="h-24 rounded-3xl theme-bg-surface border-0 shadow-xs" />
          ))}
        </div>
        <div className="grid grid-cols-1 @[920px]:grid-cols-12 gap-4">
          <div className="@[920px]:col-span-8 h-80 rounded-3xl theme-bg-surface border-0 shadow-xs" />
          <div className="@[920px]:col-span-4 h-80 rounded-3xl theme-bg-surface border-0 shadow-xs" />
        </div>
      </div>
    );
  }

  return (
    <div className={`@container space-y-4 w-full animate-fade-in ${className}`}>
      {/* 1. 4 Enterprise KPI Cards (Progress Reports Parity) */}
      <MetricsGrid items={analytics.kpis} cols={4} variant="kpi" />

      {/* 2. Daily Attendance Trend + Status Distribution Split */}
      <div className="grid grid-cols-1 @[920px]:grid-cols-12 gap-4 items-stretch">
        <div className="@[920px]:col-span-8 flex flex-col">
          <TrendChart
            dataPoints={analytics.trendPoints}
            series={series}
            activeMetric={activeMetric}
            onMetricChange={(m) => setActiveMetric((m as AttendanceAnalyticsMetric) || 'combined')}
            metricOptions={metricOptions}
            title={title || t('trendTitle', 'Daily Attendance Trend')}
            emptyMessage={t('trendEmpty', 'No attendance records found for the selected filter range.')}
            kpiItems={trendKpis}
            footerFields={footerFields}
            exportFilename={exportFilename}
            exportTitle={title || t('trendTitle', 'Daily Attendance Trend')}
            className="h-full flex flex-col justify-between"
          />
        </div>

        <div className="@[920px]:col-span-4 flex flex-col">
          <DimensionBreakdownPanel
            items={analytics.breakdownItems}
            title={t('distributionTitle', 'Status Distribution')}
            activeCountLabel={t('activeStatuses', '{{count}} Active', {
              count: formatNumber(analytics.breakdownItems.filter((i) => (i.primaryValue || 0) > 0).length),
            })}
            insightTitle={t('insightTitle', 'Attendance Insights')}
            insightText={analytics.insightText}
            listTitle={t('volumeByStatus', 'Count by Status')}
            topLabel={t('topStatus', 'Top Status:')}
            totalLabel={t('totalLabel', 'Total:')}
            emptyMessage={t('emptyDistribution', 'No status breakdown available in active filter scope.')}
            formatItemValue={(val) => formatCompactCount(val)}
            formatTotalValue={(total) => formatCompactCount(total)}
            className="h-full flex flex-col justify-between"
          />
        </div>
      </div>
    </div>
  );
};

export default AttendanceAnalyticsPanel;
