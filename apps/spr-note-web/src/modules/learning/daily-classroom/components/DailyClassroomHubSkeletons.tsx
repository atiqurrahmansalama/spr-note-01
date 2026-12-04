import React from 'react';
import { DailyProgressSkeleton } from '../progress-management/daily-progress/components/DailyProgressSkeleton';
import ReportsTableSkeleton from '../progress-management/progress-reports/components/ReportsTableSkeleton';

export interface HubTabSkeletonLoaderProps {
  isProgress?: boolean;
  isReports?: boolean;
  className?: string;
}

export interface DrawerFallbackSkeletonProps {
  className?: string;
}

/**
 * High-fidelity borderless structural skeleton for Progress Reports tab.
 * Reuses ReportsTableSkeleton for zero duplication and exact layout parity.
 */
export function ReportsTabSkeleton({ className = '' }: { className?: string }) {
  return (
    <div className={`@container w-full space-y-4 animate-pulse pt-1 select-none ${className}`}>
      {/* 1. Collapsible Filter Card + Integrated Action Toolbar Skeleton */}
      <div className="w-full rounded-2xl theme-bg-surface border-0 p-4 shadow-xs space-y-3">
        <div className="grid grid-cols-1 @[640px]:grid-cols-3 gap-3">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="space-y-1.5">
              <div className="h-3 w-16 rounded-md theme-bg-sub/60" />
              <div className="h-10 w-full rounded-xl theme-bg-sub/45" />
            </div>
          ))}
        </div>

        <div className="h-px w-full theme-bg-sub/45" />

        {/* Toolbar Skeleton: Left Analytics/Layout/Refresh | Right More/SegmentedSwitch/Menu */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <div className="h-8 w-24 rounded-xl theme-bg-sub/50" />
            <div className="h-8 w-20 rounded-xl theme-bg-sub/45" />
            <div className="h-8 w-20 rounded-xl theme-bg-sub/40 hidden @[480px]:block" />
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <div className="h-8 w-16 rounded-xl theme-bg-sub/45" />
            <div className="h-8 w-44 rounded-xl theme-bg-sub/55" />
            <div className="h-8 w-8 rounded-xl theme-bg-sub/45" />
          </div>
        </div>
      </div>

      {/* 2. Unified Reports Table Skeleton */}
      <ReportsTableSkeleton />
    </div>
  );
}

/**
 * Lightweight High-Fidelity Skeleton Fallback for Classroom Hub Async Sub-views
 */
export function HubTabSkeletonLoader({
  isProgress = false,
  isReports = false,
  className = '',
}: HubTabSkeletonLoaderProps) {
  if (isReports) {
    return <ReportsTabSkeleton className={className} />;
  }
  if (isProgress) {
    return <ProgressTabSkeleton className={className} />;
  }
  return <LessonTabSkeleton className={className} />;
}

/**
 * High-fidelity structural skeleton for Daily Progress Management tab.
 * Directly delegates to DailyProgressSkeleton for Single Source of Truth parity.
 */
export function ProgressTabSkeleton({ className = '' }: { className?: string }) {
  return <DailyProgressSkeleton isEmbedded={true} className={`pt-1 ${className}`} />;
}

/**
 * Borderless container-responsive structural skeleton for Lesson Management tabs
 */
export function LessonTabSkeleton({ className = '' }: { className?: string }) {
  return (
    <div className={`@container w-full space-y-4 animate-pulse pt-1 select-none ${className}`}>
      <div className="h-14 rounded-2xl theme-bg-surface shadow-xs border-0" />
      <div className="grid grid-cols-1 @[480px]:grid-cols-2 @[820px]:grid-cols-4 gap-3.5">
        <div className="h-20 rounded-2xl theme-bg-surface shadow-xs border-0" />
        <div className="h-20 rounded-2xl theme-bg-surface shadow-xs border-0" />
        <div className="h-20 rounded-2xl theme-bg-surface shadow-xs border-0" />
        <div className="h-20 rounded-2xl theme-bg-surface shadow-xs border-0" />
      </div>
      <div className="h-80 rounded-2xl theme-bg-surface shadow-xs border-0" />
    </div>
  );
}

/**
 * Lightweight Borderless Drawer Fallback Skeleton
 */
export function DrawerFallbackSkeleton({ className = '' }: DrawerFallbackSkeletonProps) {
  return (
    <div className={`p-4 space-y-4 animate-pulse select-none ${className}`}>
      <div className="h-8 rounded-xl theme-bg-sub/55" />
      <div className="h-24 rounded-2xl theme-bg-sub/40" />
      <div className="h-32 rounded-2xl theme-bg-sub/40" />
    </div>
  );
}

export default HubTabSkeletonLoader;
