import React, { useMemo } from "react";
import { SubjectCoverageItem } from "../types";
import { DimensionBreakdownPanel, formatCompactCount } from "@/components/analytics";
import type { DimensionBreakdownItem } from "@/components/analytics/types";

interface SubjectCoverageMatrixProps {
  subjectCoverage: SubjectCoverageItem[];
  deliveryRate?: number;
  evaluationRate?: number;
  className?: string;
}

export const SubjectCoverageMatrix: React.FC<SubjectCoverageMatrixProps> = ({
  subjectCoverage = [],
  deliveryRate = 0,
  evaluationRate = 0,
  className = "",
}) => {
  const breakdownItems: DimensionBreakdownItem[] = useMemo(() => {
    const totalVolume = subjectCoverage.reduce(
      (acc, item) => acc + Math.max(1, item.lessonsAssigned + item.studentsEvaluated),
      0
    );
    return subjectCoverage.map((item, idx) => {
      const val = item.lessonsAssigned + item.studentsEvaluated;
      return {
        id: `${item.bookName}-${idx}`,
        label: item.bookName,
        subLabel: `${item.subjectName} · ${item.unitSpan}`,
        primaryValue: val,
        totalCount: item.lessonsAssigned,
        percentOfTotal: totalVolume > 0 ? Math.round((val / totalVolume) * 100) : 0,
        metadata: item,
      };
    });
  }, [subjectCoverage]);

  const insightText = useMemo(() => {
    if (subjectCoverage.length === 0) {
      return "Assign daily lessons or evaluate students to generate subject mastery insights.";
    }
    const top = [...subjectCoverage].sort((a, b) => b.averageScore - a.averageScore)[0];
    return `${subjectCoverage.length} active curriculum subject(s) tracked with ${deliveryRate}% routine delivery and ${evaluationRate}% assessment coverage. Highest score: ${top.bookName} (${top.averageScore}/10).`;
  }, [subjectCoverage, deliveryRate, evaluationRate]);

  return (
    <DimensionBreakdownPanel
      items={breakdownItems}
      title="Curriculum & Subject Distribution"
      activeCountLabel={`${subjectCoverage.length} Active`}
      insightTitle="Lesson & Mastery Insights"
      insightText={insightText}
      listTitle="Coverage by Textbook / Subject"
      emptyMessage="No curriculum subjects or lesson plans recorded for this filter scope."
      topLabel="Top Subject:"
      totalLabel="Lessons:"
      formatItemValue={(val, item) => {
        const meta = item.metadata as SubjectCoverageItem | undefined;
        return meta
          ? `${meta.lessonsAssigned}L · ${meta.studentsEvaluated}E`
          : formatCompactCount(val);
      }}
      formatTotalValue={() =>
        `${subjectCoverage.reduce((acc, s) => acc + s.lessonsAssigned, 0)} Assigned`
      }
      className={className}
    />
  );
};
