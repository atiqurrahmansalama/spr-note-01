import React from "react";
import { EvaluationStatusCount } from "../types";
import { ChecklistIcon } from "@/components/ui/Icons";

interface EvaluationStatusBreakdownProps {
  statusBreakdown: EvaluationStatusCount[];
  totalStudents: number;
}

export const EvaluationStatusBreakdown: React.FC<EvaluationStatusBreakdownProps> = ({
  statusBreakdown,
  totalStudents,
}) => {
  return (
    <div className="theme-bg-surface border-0 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4 @container">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-1">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2 rounded-xl theme-bg-accent-soft theme-accent shrink-0">
            <ChecklistIcon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold theme-text-primary truncate">
              Student Assessment Status Distribution
            </h3>
            <p className="text-[11px] theme-text-secondary truncate">
              Mastery, retake, and preparedness breakdown for {totalStudents} students
            </p>
          </div>
        </div>
      </div>

      {/* Multi-segment Progress Bar */}
      <div className="space-y-1.5">
        <div className="w-full theme-bg-elevated h-2.5 rounded-full overflow-hidden flex">
          {statusBreakdown.map((item) => {
            if (item.percentage <= 0) return null;
            return (
              <div
                key={item.status}
                className={`${item.bgClass} h-full transition-all duration-500`}
                style={{ width: `${item.percentage}%` }}
                title={`${item.label}: ${item.count} (${item.percentage}%)`}
              />
            );
          })}
        </div>
      </div>

      {/* Status Cards Grid */}
      <div className="grid grid-cols-2 @[480px]:grid-cols-3 @[800px]:grid-cols-5 gap-2.5 pt-1">
        {statusBreakdown.map((item) => (
          <div
            key={item.status}
            className="theme-bg-app border-0 rounded-2xl p-3 flex flex-col justify-between space-y-1"
          >
            <div className="flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${item.bgClass}`} />
              <span className="text-[10px] font-semibold uppercase tracking-wider theme-text-secondary truncate">
                {item.label}
              </span>
            </div>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-lg font-bold font-mono theme-text-primary">
                {item.count}
              </span>
              <span className={`text-xs font-mono font-semibold ${item.colorClass}`}>
                {item.percentage}%
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
