import React, { useMemo, useState } from "react";
import {
  TrendChart,
  formatCompactCount,
  type TrendDataPoint,
  type ChartSeriesConfig,
} from "@/components/analytics";
import type { SegmentedSwitchOption } from "@/components/ui/SegmentedSwitch";
import type { TrendKpiItem, FooterFieldItemConfig } from "@/components/analytics/trends";
import {
  TrendingUpIcon,
  BookOpenIcon,
  ChecklistIcon,
  CalendarIcon,
} from "@/components/ui/Icons";
import { LessonTrendPoint } from "../types";

interface LessonTrendHistoryProps {
  trendHistory: LessonTrendPoint[];
  selectedDate: string;
  deliveryRate?: number;
  averageScore?: number;
  totalSubjectsCount?: number;
  className?: string;
}

export const LessonTrendHistory: React.FC<LessonTrendHistoryProps> = ({
  trendHistory = [],
  selectedDate = "",
  deliveryRate = 0,
  averageScore = 0,
  totalSubjectsCount = 0,
  className = "",
}) => {
  const [activeMetric, setActiveMetric] = useState<string>("combined");
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const dataPoints: TrendDataPoint[] = useMemo(() => {
    return trendHistory.map((p) => ({
      key: p.date,
      label: p.label,
      dateStr: p.date,
      values: {
        deliveryRate: p.deliveryRate,
        scorePercent: Math.min(100, Math.round((p.averageScore || 0) * 10)),
        assignedCount: p.assignedCount,
        evaluatedCount: p.evaluatedCount,
      },
      totalReports: p.assignedCount,
      totalPages: p.deliveryRate,
      accuracyRate: p.averageScore,
      metadata: {
        averageScore: p.averageScore,
        totalScheduled: p.totalScheduled,
      },
    }));
  }, [trendHistory]);

  const metricOptions: SegmentedSwitchOption[] = useMemo(
    () => [
      { value: "combined", id: "combined", label: "All", icon: TrendingUpIcon },
      { value: "delivery", id: "delivery", label: "Delivery", icon: BookOpenIcon },
      { value: "score", id: "score", label: "Score", icon: ChecklistIcon },
    ],
    []
  );

  const series: ChartSeriesConfig[] = useMemo(() => {
    const list: ChartSeriesConfig[] = [];
    if (activeMetric === "combined" || activeMetric === "delivery") {
      list.push({
        key: "deliveryRate",
        label: "Delivery Rate (%)",
        color: "theme-bg-accent",
        strokeColor: "var(--accent-main)",
        fillColor: "var(--accent-main)",
        indicatorClass: "theme-bg-accent",
        ringClass: "ring-[var(--accent-main)]",
        circleBorderClass: "border-[var(--accent-main)]",
        unit: "%",
      });
    }
    if (activeMetric === "combined" || activeMetric === "score") {
      list.push({
        key: "scorePercent",
        label: "Avg Score (%)",
        color: "bg-emerald-500",
        strokeColor: "#10b981",
        fillColor: "#10b981",
        indicatorClass: "bg-emerald-500",
        ringClass: "ring-emerald-500",
        circleBorderClass: "border-emerald-500",
        unit: "%",
      });
    }
    return list;
  }, [activeMetric]);

  const totals = useMemo(() => {
    const assigned = trendHistory.reduce((acc, p) => acc + (p.assignedCount || 0), 0);
    const evaluated = trendHistory.reduce((acc, p) => acc + (p.evaluatedCount || 0), 0);
    return { assigned, evaluated };
  }, [trendHistory]);

  const kpiItems: TrendKpiItem[] = useMemo(() => {
    return [
      { label: "Delivery Rate", value: `${deliveryRate}%`, borderVar: "var(--accent-main)" },
      { label: "Avg Score", value: `${averageScore} / 10`, borderVar: "#10b981" },
      { label: "Assigned Lessons", value: formatCompactCount(totals.assigned), borderVar: "var(--accent-main)" },
      { label: "Evaluations", value: formatCompactCount(totals.evaluated), borderVar: "var(--border-strong)" },
    ];
  }, [deliveryRate, averageScore, totals]);

  const activePoint =
    hoveredIndex !== null && trendHistory[hoveredIndex] ? trendHistory[hoveredIndex] : null;

  const footerFields: FooterFieldItemConfig[] = useMemo(
    () => [
      {
        id: "window",
        icon: CalendarIcon,
        label: "Focus Date",
        items: [activePoint?.date || selectedDate].filter(Boolean),
        emptyText: "7-Day Window",
      },
      {
        id: "lessons",
        icon: BookOpenIcon,
        label: "Lessons",
        items: activePoint
          ? [`${activePoint.assignedCount} of ${activePoint.totalScheduled} assigned`]
          : [`${totals.assigned} lessons in 7 days`],
        emptyText: "0 lessons",
      },
      {
        id: "evaluations",
        icon: ChecklistIcon,
        label: "Evaluated",
        items: activePoint
          ? [`${activePoint.evaluatedCount} students (Avg ${activePoint.averageScore})`]
          : [`${totals.evaluated} evaluations · ${totalSubjectsCount} books`],
        emptyText: "0 evaluated",
      },
    ],
    [activePoint, selectedDate, totals, totalSubjectsCount]
  );

  return (
    <TrendChart
      title="Lesson Delivery & Performance Trends"
      subtitle="Chronological 7-day classroom lesson pacing and assessment score trajectory"
      emptyMessage="No lesson delivery or evaluation data recorded for this window."
      emptyIcon={BookOpenIcon}
      dataPoints={dataPoints}
      series={series}
      activeMetric={activeMetric}
      onMetricChange={setActiveMetric}
      metricOptions={metricOptions}
      hoveredIndex={hoveredIndex}
      onHoverIndexChange={setHoveredIndex}
      kpiItems={kpiItems as any}
      footerFields={footerFields as any}
      exportFilename="lesson_analytics_trends"
      exportTitle="Lesson Delivery & Performance Trends"
      className={className}
    />
  );
};
