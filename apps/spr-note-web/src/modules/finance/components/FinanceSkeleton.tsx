import React from 'react';
import { SkeletonBlock } from '@/components/ui/ModuleSkeletons';

export interface FinanceSkeletonProps {
  compact?: boolean;
}

/**
 * Domain-specific Finance & Accounts skeleton loader matching KPI cards,
 * quick POS toolbar, and double-entry ledger tables with zero layout shift.
 */
export const FinanceSkeleton: React.FC<FinanceSkeletonProps> = ({ compact = false }) => {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading finance workspace"
      className="@container w-full space-y-5"
    >
      {!compact && (
        <div className="grid grid-cols-2 @[580px]:grid-cols-3 @[1100px]:grid-cols-6 gap-2 @[480px]:gap-2.5 @[1100px]:gap-3.5">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="p-4 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <SkeletonBlock className="h-3 w-20" />
                <SkeletonBlock className="w-8 h-8 rounded-2xl shrink-0" />
              </div>
              <SkeletonBlock className="h-6 w-28" />
              <SkeletonBlock className="h-2.5 w-16" />
            </div>
          ))}
        </div>
      )}

      <div className="rounded-3xl theme-bg-surface border-0 shadow-xs p-5 space-y-4">
        <div className="flex flex-col @[560px]:flex-row @[560px]:items-center justify-between gap-3">
          <div className="space-y-2">
            <SkeletonBlock className="h-4 w-44" />
            <SkeletonBlock className="h-3 w-64" />
          </div>
          <div className="flex items-center gap-2">
            <SkeletonBlock className="h-9 w-28 rounded-xl" />
            <SkeletonBlock className="h-9 w-32 rounded-xl" />
          </div>
        </div>

        <div className="space-y-2.5 pt-2">
          {Array.from({ length: compact ? 4 : 6 }).map((_, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-4 p-3.5 rounded-2xl theme-bg-app"
            >
              <SkeletonBlock className="h-4 w-24 shrink-0" />
              <SkeletonBlock className="h-4 flex-1" />
              <SkeletonBlock className="h-4 w-20 shrink-0" />
              <SkeletonBlock className="h-6 w-16 rounded-full shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
