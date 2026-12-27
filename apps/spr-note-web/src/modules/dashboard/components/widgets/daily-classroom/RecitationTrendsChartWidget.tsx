import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '../../../../../i18n';
import { useCanonicalProgressReports } from '../../../hooks/useCanonicalProgressReports';
import {
  resolveDateRangePresetDates,
  type DateRangePresetKey,
} from '../../../../../components/selectors/dateRangePresets';
import { useProgressAnalyticsEngine } from '../../../../learning/daily-classroom/components/progress-analytics/useProgressAnalyticsEngine';
import { ProgressTrendsChart } from '../../../../learning/daily-classroom/components/progress-analytics';
import { DocumentTextIcon } from '../../../../../components/ui/Icons';
import type { MetricType } from '../../../../../components/analytics/types';
import type { ActionMenuItem } from '../../../../../components/ui/ActionMenu';

export interface RecitationTrendsChartWidgetProps {
  reports?: any[];
  defaultMetric?: MetricType;
  title?: string;
  subtitle?: string;
  className?: string;
}

/**
 * RecitationTrendsChartWidget
 * Standalone dashboard widget for Chronological Daily Recitation Trends Chart.
 * Consumes canonical progress reports (Rule 10: Single Source of Truth).
 * By default displays the last 7 days of recitation trends.
 */
export default function RecitationTrendsChartWidget({
  reports: propReports,
  defaultMetric = 'combined',
  title,
  subtitle = '',
  className = '',
}: RecitationTrendsChartWidgetProps) {
  const { t } = useTranslation('dashboard');
  const navigate = useNavigate();
  const [activeMetric, setActiveMetric] = useState<MetricType>(defaultMetric);
  const { reports: canonicalReports } = useCanonicalProgressReports();
  const effectiveReports = propReports && propReports.length > 0 ? propReports : canonicalReports;

  // Listen to TrendChart's canonical Default Range selection (Single Source of Truth)
  const TREND_RANGE_KEY = 'spr_trend_default_range_v1';
  const [rangePreset, setRangePreset] = useState<DateRangePresetKey>(() => {
    try {
      const saved = localStorage.getItem(TREND_RANGE_KEY);
      if (saved) return saved as DateRangePresetKey;
    } catch {}
    return 'past_2weeks';
  });

  useEffect(() => {
    const handleRangeEvent = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail?.presetKey) {
        setRangePreset(detail.presetKey as DateRangePresetKey);
      }
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === TREND_RANGE_KEY && e.newValue) {
        setRangePreset(e.newValue as DateRangePresetKey);
      }
    };
    window.addEventListener('spr_trend_default_range_changed', handleRangeEvent);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('spr_trend_default_range_changed', handleRangeEvent);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const { startDate, endDate } = useMemo(() => {
    const resolved = resolveDateRangePresetDates(rangePreset);
    return {
      startDate: resolved.start,
      endDate: resolved.end,
    };
  }, [rangePreset]);

  const analytics = useProgressAnalyticsEngine(effectiveReports, activeMetric, startDate, endDate);

  const extraMenuItems: ActionMenuItem[] = useMemo(
    () => [
      {
        id: 'view-progress-reports',
        label: t('viewDetailedReports', 'View Detailed Reports'),
        icon: DocumentTextIcon,
        onClick: () => navigate('/studies/progress-reports/records'),
      },
      {
        divider: true,
      },
    ],
    [navigate, t]
  );

  return (
    <div className={`@container w-full h-full flex flex-col justify-start select-none ${className}`}>
      <ProgressTrendsChart
        trendPoints={analytics.trendPoints}
        activeMetric={activeMetric}
        onMetricChange={setActiveMetric}
        totalPages={analytics.totalPages}
        totalMistakes={analytics.totalMistakes}
        totalStucks={analytics.totalStucks}
        totalErrors={analytics.totalErrors}
        avgPagesPerDay={analytics.avgPagesPerDay}
        peakDayPages={analytics.peakDayPages}
        accuracyRate={analytics.accuracyRate}
        maxMetricValue={analytics.maxMetricValue}
        totalReports={analytics.totalReports}
        extraMenuItems={extraMenuItems}
        showDefaultRangeMenu={true}
        title={title || t('dailyRecitationProgressTitle', 'Daily Recitation Progress')}
        subtitle={subtitle}
        className="h-full flex-1"
      />
    </div>
  );
}
