import React from "react";
import { SessionBreakdownItem } from "./types";
import { DimensionBreakdownPanel, formatCompactCount } from "@/components/analytics";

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
  return (
    <DimensionBreakdownPanel
      items={sessionBreakdown}
      title="Session Distribution"
      activeCountLabel={`${sessionBreakdown.length} Active`}
      insightTitle="Classroom Insights"
      insightText={aiInsight}
      listTitle="Volume by Session"
      emptyMessage="No session data in active filter"
      topLabel="Top Session:"
      totalLabel="Total:"
      formatItemValue={(val) => formatCompactCount(val)}
      formatTotalValue={(total) => `${formatCompactCount(total)}p`}
      className={className}
    />
  );
};

export default ProgressSessionBreakdown;
