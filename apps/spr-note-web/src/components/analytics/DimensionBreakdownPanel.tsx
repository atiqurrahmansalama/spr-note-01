import React, { useState } from "react";
import { InfoIcon, SparklesIcon, ChevronIcon } from "@/components/ui/Icons";
import { useTranslation } from "@/i18n";
import { formatCompactCount } from "./chartUtils";
import type { DimensionBreakdownItem } from "./types";

export interface DimensionBreakdownPanelProps {
  items: DimensionBreakdownItem[];
  title?: string;
  activeCountLabel?: string;
  insightTitle?: string;
  insightText?: string;
  listTitle?: string;
  emptyMessage?: string;
  topLabel?: string;
  totalLabel?: string;
  headerRight?: React.ReactNode;
  formatItemValue?: (val: number, item: DimensionBreakdownItem) => React.ReactNode;
  formatTotalValue?: (total: number) => React.ReactNode;
  className?: string;
}

/**
 * Universal, domain-agnostic Dimension Distribution Breakdown Card.
 * Reused across Daily Classroom (Session Distribution), Finance (Collection & Fund Distribution),
 * Attendance, and Analytics dashboards.
 */
export const DimensionBreakdownPanel: React.FC<DimensionBreakdownPanelProps> = ({
  items = [],
  title = "Distribution Breakdown",
  activeCountLabel,
  insightTitle = "Analytical Insights",
  insightText = "",
  listTitle = "Volume Breakdown",
  emptyMessage = "No distribution data available for the active scope.",
  topLabel = "Top Segment:",
  totalLabel = "Total:",
  headerRight,
  formatItemValue,
  formatTotalValue,
  className = "",
}) => {
  const { t, formatNumber } = useTranslation("common");
  const [showInsight, setShowInsight] = useState(true);

  const getValue = (item: DimensionBreakdownItem) =>
    Number(item.primaryValue ?? item.totalPages ?? item.totalCount ?? 0);

  const maxValue = Math.max(...items.map(getValue), 1);
  const totalVolume = items.reduce((acc, item) => acc + getValue(item), 0);
  const topItem = items.reduce<DimensionBreakdownItem | undefined>(
    (prev, current) => (getValue(current) > (prev ? getValue(prev) : -1) ? current : prev),
    items[0]
  );

  return (
    <div
      className={`@container theme-bg-surface border-0 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4 flex flex-col justify-between select-none h-full flex-1 ${className}`}
    >
      <div className="space-y-3.5 flex-1 flex flex-col min-h-0">
        {/* 1. Header */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b theme-border shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-xs font-bold tracking-wider uppercase theme-text-secondary truncate">
              {title}
            </span>
            <InfoIcon className="w-3.5 h-3.5 theme-text-secondary opacity-60 shrink-0" />
          </div>
          {headerRight || (
            <span className="text-xs font-bold font-mono theme-accent shrink-0">
              {activeCountLabel ||
                t("trendsActiveCount", "{count} Active", { count: formatNumber(items.length) })}
            </span>
          )}
        </div>

        {/* 2. Analytical Insight Box */}
        {insightText && (
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setShowInsight((prev) => !prev)}
              className="w-full text-left p-3 rounded-xl border-0 theme-bg-sub hover:theme-bg-elevated transition-all flex items-start justify-between gap-2.5 cursor-pointer shadow-2xs"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="p-1.5 rounded-lg theme-bg-accent-soft theme-accent shrink-0 mt-0.5">
                  <SparklesIcon className="w-3.5 h-3.5" />
                </div>
                <div className="space-y-0.5 min-w-0 flex-1">
                  <span className="text-xs font-bold theme-text-primary block">
                    {insightTitle}
                  </span>
                  {showInsight ? (
                    <p className="text-[11px] theme-text-secondary leading-relaxed pt-0.5">
                      {insightText}
                    </p>
                  ) : (
                    <span className="text-[10px] theme-accent font-medium">
                      {t("trendsClickExpandAnalysis", "Click to expand analysis")}
                    </span>
                  )}
                </div>
              </div>
              <ChevronIcon
                isOpen={showInsight}
                className="w-3.5 h-3.5 theme-text-secondary shrink-0 mt-1"
              />
            </button>
          </div>
        )}

        {/* 3. Proportional Volume Split List */}
        <div className="space-y-3 pt-1 flex-1 flex flex-col min-h-0">
          <div className="text-[11px] font-bold uppercase tracking-wider theme-text-secondary shrink-0">
            {listTitle}
          </div>

          {items.length === 0 ? (
            <div className="text-xs text-center py-4 theme-text-secondary opacity-60 border-0 rounded-xl theme-bg-sub/30 flex-1 flex items-center justify-center px-3">
              {emptyMessage}
            </div>
          ) : (
            <div className="space-y-2.5 flex-1 overflow-y-auto min-h-[140px] pr-1 scrollbar-thin">
              {items.map((item, idx) => {
                const label = item.label || item.sessionName || `Segment ${idx + 1}`;
                const val = getValue(item);
                const barWidth = Math.min(100, Math.round((val / maxValue) * 100));

                return (
                  <div key={item.id || item.sessionKey || idx} className="space-y-1">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-semibold theme-text-primary truncate min-w-0">
                        {label}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono font-bold theme-text-primary">
                          {formatItemValue
                            ? formatItemValue(val, item)
                            : formatCompactCount(val)}
                        </span>
                        <span className="text-[10px] theme-text-secondary font-mono w-8 text-right">
                          {formatNumber(item.percentOfTotal)}%
                        </span>
                      </div>
                    </div>
                    <div className="w-full h-1.5 rounded-full theme-bg-elevated overflow-hidden">
                      <div
                        className="h-full rounded-full theme-bg-accent transition-all duration-300"
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 4. Bottom Summary Strip */}
        {items.length > 0 && (
          <div className="pt-3 border-t theme-border flex items-center justify-between gap-2 text-xs shrink-0 mt-auto">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[11px] theme-text-secondary shrink-0">{topLabel}</span>
              <span className="font-semibold theme-text-primary px-2 py-0.5 rounded-lg theme-bg-sub text-[11px] truncate max-w-[130px]">
                {topItem?.label || topItem?.sessionName || "N/A"}
              </span>
            </div>
            <div className="flex items-center gap-1.5 font-mono shrink-0">
              <span className="text-[11px] theme-text-secondary">{totalLabel}</span>
              <span className="font-bold theme-accent text-[11px]">
                {formatTotalValue
                  ? formatTotalValue(totalVolume)
                  : formatCompactCount(totalVolume)}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default DimensionBreakdownPanel;
