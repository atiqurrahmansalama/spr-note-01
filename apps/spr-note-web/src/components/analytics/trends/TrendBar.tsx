import React from "react";

export interface TrendBarProps {
  pct: number;
  barWidth?: number;
  widthClass?: string;
  colorClass: string;
  ringColorClass?: string;
  isHovered: boolean;
  circleColorClass?: string;
  circleSize?: number;
  circleSizeClass?: string;
  roundedClass?: string;
  showWhiteCap?: boolean;
}

/**
 * Reusable individual bar renderer with baseline-locked absolute positioning,
 * uniform rounded corners across all series, and hover-only circle indicator.
 */
export const TrendBar: React.FC<TrendBarProps> = ({
  pct,
  barWidth,
  widthClass = "",
  colorClass,
  ringColorClass,
  isHovered,
  circleColorClass,
  circleSize = 8,
  circleSizeClass = "w-2.5 h-2.5",
  roundedClass = "rounded-md",
  showWhiteCap = true,
}) => {
  const clampedPct = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0));
  const emptyPct = Math.max(0, 100 - clampedPct);

  return (
    <div
      data-trend-bar="true"
      className={`relative h-full shrink-0 ${widthClass}`}
      style={barWidth ? { width: `${barWidth}px`, maxWidth: "100%" } : undefined}
    >
      {/* 1. Unoccupied Upper Track (anchored cleanly to top edge) */}
      {emptyPct > 0 && (
        <div
          className={`absolute top-0 inset-x-0 ${roundedClass} transition-colors duration-200 pointer-events-none ${
            isHovered
              ? "bg-[color-mix(in_srgb,var(--text-primary)_5%,transparent)]"
              : "bg-[color-mix(in_srgb,var(--text-primary)_2.2%,transparent)]"
          }`}
          style={{ height: `${emptyPct}%` }}
        />
      )}

      {/* 2. Active Data Filled Bar (pixel-locked to baseline with origin-bottom) */}
      {clampedPct > 0 && (
        <div
          className={`absolute bottom-0 inset-x-0 ${roundedClass} transition-all duration-300 origin-bottom overflow-hidden ${
            isHovered && ringColorClass
              ? `ring-2 ${ringColorClass} shadow-md z-10`
              : "hover:opacity-95"
          } ${colorClass}`}
          style={{ height: `${clampedPct}%` }}
        >
          {showWhiteCap && clampedPct >= 8 && (
            <div className="w-full h-0.5 sm:h-1 bg-white/20 shrink-0" />
          )}
        </div>
      )}

      {/* 3. Small Indicator Circle: ONLY visible when hovered */}
      {isHovered && clampedPct > 0 && circleColorClass && (
        <div
          className={`absolute z-20 rounded-full theme-bg-surface border-2 ${circleColorClass} shadow-md pointer-events-none transition-all duration-150 scale-110 ${
            !circleSize ? circleSizeClass : ""
          }`}
          style={{
            width: circleSize ? `${circleSize}px` : undefined,
            height: circleSize ? `${circleSize}px` : undefined,
            bottom: `${clampedPct}%`,
            left: "50%",
            transform: "translate(-50%, 50%)",
          }}
        />
      )}
    </div>
  );
};

export default TrendBar;
