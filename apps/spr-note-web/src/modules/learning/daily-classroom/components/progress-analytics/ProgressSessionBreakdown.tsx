import React from "react";
import { SessionBreakdownItem } from "./types";
import { DimensionBreakdownPanel, formatCompactCount } from "@/components/analytics";
import { useTranslation } from "@/i18n";
import "./locales";

export interface ProgressSessionBreakdownProps {
  sessionBreakdown: SessionBreakdownItem[];
  aiInsight: string;
  className?: string;
}

/**
 * Domain-Specific Recitation Session Breakdown Component.
 * Delegates visual rendering to the shared DimensionBreakdownPanel engine.
 */
export const ProgressSessionBreakdown: React.FC<ProgressSessionBreakdownProps> = ({
  sessionBreakdown = [],
  aiInsight = "",
  className = "",
}) => {
  const { t, formatNumber } = useTranslation("progressAnalytics");

  return (
    <DimensionBreakdownPanel
      items={sessionBreakdown}
      title={t("sessionDistributionTitle", "Session Distribution")}
      activeCountLabel={t("activeSessionsCount", "{count} Active", {
        count: formatNumber(sessionBreakdown.length),
      })}
      insightTitle={t("classroomInsightsTitle", "Classroom Insights")}
      insightText={aiInsight}
      listTitle={t("volumeBySessionTitle", "Volume by Session")}
      emptyMessage={t("noSessionDataFilter", "No session data in active filter")}
      topLabel={t("topSessionLabel", "Top Session:")}
      totalLabel={t("totalLabel", "Total:")}
      formatItemValue={(val) => formatNumber(formatCompactCount(val))}
      formatTotalValue={(total) => `${formatNumber(formatCompactCount(total))}p`}
      className={className}
    />
  );
};

export default ProgressSessionBreakdown;
