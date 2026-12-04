import React from "react";

export interface ReportsTableSkeletonProps {
  rowCount?: number;
  layoutMode?: "table" | "card";
  className?: string;
}

/**
 * High-Fidelity Borderless Skeleton for Progress Reports View
 * Supports both Table and Card layouts using pure theme surface tokens
 * and container queries to eliminate layout shifts and visual flickering.
 */
export default function ReportsTableSkeleton({
  rowCount = 6,
  layoutMode = "table",
  className = "",
}: ReportsTableSkeletonProps) {
  const items = Array.from({ length: rowCount });

  if (layoutMode === "card") {
    return (
      <div className={`@container w-full animate-pulse select-none space-y-4 ${className}`}>
        <div className="grid grid-cols-1 @[580px]:grid-cols-2 @[920px]:grid-cols-3 gap-3.5">
          {items.map((_, idx) => (
            <div
              key={idx}
              className="rounded-2xl theme-bg-surface border-0 p-4 shadow-xs space-y-3.5"
            >
              {/* Card Header: Checkbox + Student + Menu */}
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="w-4 h-4 rounded-md theme-bg-sub/60 shrink-0" />
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="h-3.5 w-32 max-w-full rounded-md theme-bg-sub/70" />
                    <div className="h-2.5 w-20 rounded-md theme-bg-sub/45" />
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <div className="h-5 w-14 rounded-lg theme-bg-accent-soft/35" />
                  <div className="h-6 w-6 rounded-lg theme-bg-sub/45" />
                </div>
              </div>

              {/* Card Metrics Body */}
              <div className="rounded-xl theme-bg-sub/35 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="h-3 w-24 rounded-md theme-bg-sub/65" />
                  <div className="h-3 w-16 rounded-md theme-bg-sub/50" />
                </div>
                <div className="flex items-center gap-2">
                  <div className="h-5 w-16 rounded-md theme-bg-elevated/60" />
                  <div className="h-5 w-16 rounded-md theme-bg-elevated/60" />
                </div>
              </div>

              {/* Card Footer */}
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className="h-2.5 w-24 rounded-md theme-bg-sub/45" />
                <div className="h-6 w-20 rounded-lg theme-bg-sub/50" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`@container w-full overflow-hidden rounded-2xl border-0 theme-bg-surface shadow-xs animate-pulse select-none ${className}`}
    >
      {/* Table Header Skeleton (Soft-Surface, Borderless) */}
      <div className="flex items-center gap-3 px-4 py-3.5 theme-bg-sub/45">
        <div className="w-4 h-4 rounded-md theme-bg-sub/75 shrink-0" />
        <div className="w-1/4 h-3 rounded-md theme-bg-sub/75" />
        <div className="w-1/5 h-3 rounded-md theme-bg-sub/65 hidden @[520px]:block" />
        <div className="w-1/6 h-3 rounded-md theme-bg-sub/65 hidden @[700px]:block" />
        <div className="w-1/6 h-3 rounded-md theme-bg-sub/65 hidden @[880px]:block" />
        <div className="w-20 h-3 rounded-md theme-bg-sub/75 ml-auto" />
      </div>

      {/* Spaced Borderless Table Rows */}
      <div className="p-2 space-y-1.5">
        {items.map((_, idx) => (
          <div
            key={idx}
            className={`flex items-center gap-3 px-3 py-3 rounded-xl ${
              idx % 2 === 0 ? "theme-bg-app/45" : "theme-bg-sub/25"
            }`}
          >
            {/* Checkbox Placeholder */}
            <div className="w-4 h-4 rounded-md theme-bg-sub/60 shrink-0" />

            {/* Student Info: Name + Roll/ID + Status Chip */}
            <div className="w-1/2 @[520px]:w-1/4 space-y-1.5 min-w-0 pr-2">
              <div className="flex items-center gap-2">
                <div className="h-3.5 rounded-md theme-bg-sub/75 w-28 max-w-full" />
                {idx === 0 && (
                  <div className="h-4 w-14 rounded-md theme-bg-accent-soft/40 shrink-0" />
                )}
              </div>
              <div className="h-2.5 rounded-md theme-bg-sub/45 w-20" />
            </div>

            {/* Class & Section Placeholder */}
            <div className="w-1/5 space-y-1.5 min-w-0 hidden @[520px]:block pr-2">
              <div className="h-3 rounded-md theme-bg-sub/65 w-24 max-w-full" />
              <div className="h-2.5 rounded-md theme-bg-sub/45 w-16" />
            </div>

            {/* Date & Session Placeholder */}
            <div className="w-1/6 space-y-1.5 min-w-0 hidden @[700px]:block pr-2">
              <div className="h-3 rounded-md theme-bg-sub/65 w-20" />
              <div className="h-2.5 rounded-md theme-bg-sub/45 w-14" />
            </div>

            {/* Portions & Syllabus Placeholder */}
            <div className="w-1/6 space-y-1.5 min-w-0 hidden @[880px]:block pr-2">
              <div className="h-3 rounded-md theme-bg-sub/65 w-24" />
              <div className="h-2.5 rounded-md theme-bg-sub/45 w-16" />
            </div>

            {/* Mistakes / Stucks Pills & Actions */}
            <div className="flex items-center gap-2.5 ml-auto shrink-0">
              <div className="h-5 w-12 rounded-lg theme-bg-sub/55 hidden @[480px]:block" />
              <div className="h-6 w-6 rounded-lg theme-bg-sub/50" />
            </div>
          </div>
        ))}
      </div>

      {/* Pagination Footer Skeleton */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 theme-bg-sub/25">
        <div className="h-3 w-32 rounded-md theme-bg-sub/55" />
        <div className="flex items-center gap-1.5">
          <div className="h-7 w-7 rounded-lg theme-bg-sub/45" />
          <div className="h-7 w-7 rounded-lg theme-bg-accent-soft/40" />
          <div className="h-7 w-7 rounded-lg theme-bg-sub/45" />
          <div className="h-7 w-7 rounded-lg theme-bg-sub/45" />
        </div>
      </div>
    </div>
  );
}
