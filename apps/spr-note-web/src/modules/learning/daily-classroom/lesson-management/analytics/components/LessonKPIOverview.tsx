import React, { useMemo } from "react";
import { LessonKPIItem } from "../types";
import MetricsGrid, { MetricItem } from "@/components/ui/MetricsGrid";

interface LessonKPIOverviewProps {
  kpis: LessonKPIItem[];
  className?: string;
}

export const LessonKPIOverview: React.FC<LessonKPIOverviewProps> = ({
  kpis,
  className = "",
}) => {
  const metricItems: MetricItem[] = useMemo(() => {
    return kpis.map((kpi) => ({
      id: kpi.id,
      label: kpi.label,
      value: kpi.value,
      subLabel: kpi.subValue,
      badge: kpi.trend ? (
        <span
          className={`font-mono font-bold text-[11px] ${
            kpi.trend.isPositive ? "theme-accent" : "text-amber-500"
          }`}
        >
          {kpi.trend.value}
        </span>
      ) : undefined,
    }));
  }, [kpis]);

  return (
    <div className={`@container w-full flex flex-col ${className}`}>
      <MetricsGrid items={metricItems} cols={4} variant="kpi" className="flex-grow" />
    </div>
  );
};
