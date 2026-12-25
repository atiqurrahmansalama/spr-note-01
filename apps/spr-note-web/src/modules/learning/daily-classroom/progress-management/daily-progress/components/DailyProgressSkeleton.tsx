import React from "react";
import { PageContainer } from "@/components/layout";

export interface DailyProgressSkeletonProps {
  isEmbedded?: boolean;
  maxWidth?: any;
  className?: string;
}

/**
 * High-Fidelity Borderless Skeleton for Daily Progress Form
 * Mirrors the exact collapsible 3-column filter bar, unified progress card,
 * comment templates card, and action footer using theme tokens & container queries.
 */
export function DailyProgressSkeleton({
  isEmbedded = false,
  maxWidth = "medium",
  className = "",
}: DailyProgressSkeletonProps) {
  return (
    <PageContainer
      isEmbedded={isEmbedded}
      maxWidth={maxWidth}
      className={`@container space-y-5 pb-12 animate-pulse select-none ${className}`}
    >
      {/* 1. Collapsible Classroom Filter Controls Skeleton (Date | Student | Session + More bar) */}
      <div className="w-full rounded-2xl theme-bg-surface border-0 p-4 shadow-xs space-y-3">
        <div className="grid grid-cols-1 @[640px]:grid-cols-3 gap-3">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="space-y-1.5">
              <div className="h-3 w-16 rounded-md theme-bg-sub/60" />
              <div className="h-10 w-full rounded-xl theme-bg-sub/45" />
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-2">
            <div className="h-6 w-24 rounded-lg theme-bg-sub/40" />
            <div className="h-6 w-20 rounded-lg theme-bg-sub/35 hidden @[480px]:block" />
          </div>
          <div className="h-7 w-20 rounded-xl theme-bg-elevated/60" />
        </div>
      </div>

      {/* 2. Unified Progress Card Skeleton (Juz/Page Details -> Mistakes -> Stuck) */}
      <div className="w-full rounded-2xl theme-bg-surface border-0 p-4 @[640px]:p-5 shadow-xs space-y-4">
        {/* Section A: Juz / Page Details */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="h-3.5 w-36 rounded-md theme-bg-sub/70" />
            <div className="flex items-center gap-2">
              <div className="h-7 w-7 rounded-full theme-bg-accent-soft/35" />
              <div className="h-7 w-16 rounded-lg theme-bg-sub/45" />
            </div>
          </div>
          <div className="grid grid-cols-1 @[480px]:grid-cols-3 gap-3">
            <div className="h-11 rounded-xl theme-bg-sub/45" />
            <div className="h-11 rounded-xl theme-bg-sub/45" />
            <div className="h-11 rounded-xl theme-bg-sub/45" />
          </div>
        </div>

        <div className="h-px w-full theme-bg-sub/45" />

        {/* Section B: Mistake Details */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="h-3.5 w-32 rounded-md theme-bg-sub/70" />
            <div className="h-7 w-16 rounded-lg theme-bg-sub/45" />
          </div>
          <div className="grid grid-cols-1 @[480px]:grid-cols-3 gap-3">
            <div className="h-11 rounded-xl theme-bg-sub/40" />
            <div className="h-11 rounded-xl theme-bg-sub/40" />
            <div className="h-11 rounded-xl theme-bg-sub/40" />
          </div>
        </div>

        <div className="h-px w-full theme-bg-sub/45" />

        {/* Section C: Stuck Details */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="h-3.5 w-28 rounded-md theme-bg-sub/70" />
            <div className="h-7 w-16 rounded-lg theme-bg-sub/45" />
          </div>
          <div className="grid grid-cols-1 @[480px]:grid-cols-3 gap-3">
            <div className="h-11 rounded-xl theme-bg-sub/40" />
            <div className="h-11 rounded-xl theme-bg-sub/40" />
            <div className="h-11 rounded-xl theme-bg-sub/40" />
          </div>
        </div>
      </div>

      {/* 3. Comment Card & Action Footer Skeleton */}
      <div className="space-y-4">
        <div className="w-full rounded-2xl theme-bg-surface border-0 p-4 @[640px]:p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="h-3.5 w-24 rounded-md theme-bg-sub/70" />
            <div className="flex items-center gap-1.5">
              <div className="h-6 w-20 rounded-lg theme-bg-sub/40" />
              <div className="h-6 w-24 rounded-lg theme-bg-sub/40 hidden @[480px]:block" />
            </div>
          </div>
          <div className="h-28 w-full rounded-xl theme-bg-sub/40" />
        </div>

        <div className="flex flex-col @[520px]:flex-row items-stretch @[520px]:items-center justify-between gap-3">
          <div className="h-11 w-full @[520px]:w-44 rounded-xl theme-bg-surface shadow-xs" />
          <div className="flex items-center gap-2.5 justify-end">
            <div className="h-11 w-32 rounded-xl theme-bg-surface shadow-xs hidden @[480px]:block" />
            <div className="h-11 flex-1 @[520px]:flex-initial @[520px]:w-44 rounded-xl theme-bg-accent-soft/45 shadow-xs" />
          </div>
        </div>
      </div>
    </PageContainer>
  );
}

export default DailyProgressSkeleton;
