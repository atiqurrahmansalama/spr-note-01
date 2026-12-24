import React from 'react';

export interface SkeletonBlockProps {
  className?: string;
}

/**
 * Shared borderless, theme-token pulse block for module skeletons.
 */
export function SkeletonBlock({ className = '' }: SkeletonBlockProps): React.JSX.Element {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-xl bg-[var(--bg-elevated)]/65 ${className}`}
    />
  );
}

/**
 * Universal module workspace skeleton used for in-shell route transitions inside AppLayout
 * (replaces generic full-screen spinners inside active pages).
 */
export function WorkspaceRouteSkeleton(): React.JSX.Element {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading module workspace"
      className="@container w-full max-w-[1600px] mx-auto px-2 py-2.5 sm:p-4 md:p-6 space-y-5"
    >
      {/* Top Toolbar / Filter Box Skeleton */}
      <div className="rounded-3xl theme-bg-surface border-0 shadow-xs p-4 @[640px]:p-5 space-y-4">
        <div className="flex flex-col @[640px]:flex-row @[640px]:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <SkeletonBlock className="w-9 h-9 rounded-2xl shrink-0" />
            <div className="space-y-2">
              <SkeletonBlock className="h-4 w-44 @[640px]:w-56" />
              <SkeletonBlock className="h-3 w-28 @[640px]:w-40" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <SkeletonBlock className="h-9 w-24 rounded-xl" />
            <SkeletonBlock className="h-9 w-28 rounded-xl" />
          </div>
        </div>

        <div className="grid grid-cols-1 @[540px]:grid-cols-2 @[920px]:grid-cols-4 gap-3">
          <SkeletonBlock className="h-10 rounded-xl" />
          <SkeletonBlock className="h-10 rounded-xl" />
          <SkeletonBlock className="h-10 rounded-xl" />
          <SkeletonBlock className="h-10 rounded-xl" />
        </div>
      </div>

      {/* Main Content Surface Skeleton */}
      <div className="rounded-3xl theme-bg-surface border-0 shadow-xs p-4 @[640px]:p-5 space-y-3">
        {Array.from({ length: 7 }).map((_, idx) => (
          <div
            key={idx}
            className="flex items-center justify-between gap-3 p-3 rounded-2xl theme-bg-app"
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <SkeletonBlock className="w-8 h-8 rounded-full shrink-0" />
              <div className="space-y-1.5 flex-1 min-w-0">
                <SkeletonBlock className="h-3.5 w-1/3 max-w-[180px]" />
                <SkeletonBlock className="h-2.5 w-1/2 max-w-[260px]" />
              </div>
            </div>
            <div className="hidden @[540px]:flex items-center gap-2 shrink-0">
              <SkeletonBlock className="h-6 w-14 rounded-lg" />
              <SkeletonBlock className="h-6 w-14 rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Tailored skeleton matching the Attendance Matrix Grid (`SL/Roll`, `Name`, `Time & Period`,
 * dynamic date columns, and `P/L/A/LV/Rate %` totals).
 */
export function AttendanceMatrixSkeleton({
  showDescriptor = true,
  dayColumnCount = 10,
  rowCount = 8,
}: {
  showDescriptor?: boolean;
  dayColumnCount?: number;
  rowCount?: number;
}): React.JSX.Element {
  const safeDays = Math.max(3, Math.min(dayColumnCount || 10, 14));

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading attendance matrix"
      className="@container w-full overflow-hidden select-none"
    >
      {/* Sheet Header Row Skeleton */}
      <div className="flex items-center gap-2 px-3 py-3 theme-bg-sub rounded-t-2xl border-0">
        <SkeletonBlock className="h-4 w-9 shrink-0 rounded-md" />
        <SkeletonBlock className="h-4 w-28 @[640px]:w-36 shrink-0 rounded-md" />
        {showDescriptor && (
          <SkeletonBlock className="h-4 w-24 @[640px]:w-32 shrink-0 rounded-md" />
        )}
        <div className="flex-1 grid grid-flow-col auto-cols-fr gap-1.5 min-w-0">
          {Array.from({ length: safeDays }).map((_, i) => (
            <SkeletonBlock key={i} className="h-7 rounded-lg" />
          ))}
        </div>
        <div className="hidden @[640px]:flex items-center gap-1.5 shrink-0">
          <SkeletonBlock className="h-5 w-7 rounded-md" />
          <SkeletonBlock className="h-5 w-7 rounded-md" />
          <SkeletonBlock className="h-5 w-7 rounded-md" />
          <SkeletonBlock className="h-5 w-7 rounded-md" />
          <SkeletonBlock className="h-5 w-11 rounded-md" />
        </div>
      </div>

      {/* Sheet Body Rows Skeleton (Zero hard divider lines, soft borderless surfaces) */}
      <div className="space-y-1.5 p-2">
        {Array.from({ length: rowCount }).map((_, rIdx) => (
          <div
            key={rIdx}
            className="flex items-center gap-2 px-2.5 py-2.5 rounded-2xl theme-bg-app/75 border-0"
          >
            <SkeletonBlock className="h-4 w-9 shrink-0 rounded-md" />
            <div className="w-28 @[640px]:w-36 shrink-0 space-y-1.5">
              <SkeletonBlock className="h-3.5 w-4/5" />
              <SkeletonBlock className="h-2.5 w-3/5" />
            </div>
            {showDescriptor && (
              <div className="w-24 @[640px]:w-32 shrink-0 space-y-1.5">
                <SkeletonBlock className="h-3.5 w-3/4" />
                <SkeletonBlock className="h-2.5 w-1/2" />
              </div>
            )}
            <div className="flex-1 grid grid-flow-col auto-cols-fr gap-1.5 min-w-0">
              {Array.from({ length: safeDays }).map((_, dIdx) => (
                <div key={dIdx} className="flex justify-center">
                  <SkeletonBlock className="w-5 h-5 rounded-full" />
                </div>
              ))}
            </div>
            <div className="hidden @[640px]:flex items-center gap-1.5 shrink-0">
              <SkeletonBlock className="h-4 w-7 rounded-md" />
              <SkeletonBlock className="h-4 w-7 rounded-md" />
              <SkeletonBlock className="h-4 w-7 rounded-md" />
              <SkeletonBlock className="h-4 w-7 rounded-md" />
              <SkeletonBlock className="h-5 w-11 rounded-md" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Tailored skeleton matching Period Slots cards / table rows.
 */
export function PeriodSlotsSkeleton({
  viewMode = 'grid',
  count = 6,
}: {
  viewMode?: 'grid' | 'table';
  count?: number;
}): React.JSX.Element {
  if (viewMode === 'table') {
    return (
      <div className="rounded-3xl theme-bg-surface border-0 shadow-xs p-4 space-y-2.5">
        {Array.from({ length: count }).map((_, idx) => (
          <div
            key={idx}
            className="flex items-center justify-between gap-3 p-3.5 rounded-2xl theme-bg-app"
          >
            <SkeletonBlock className="h-4 w-20 shrink-0" />
            <div className="space-y-1.5 flex-1 min-w-0">
              <SkeletonBlock className="h-4 w-44 max-w-full" />
              <SkeletonBlock className="h-3 w-24" />
            </div>
            <SkeletonBlock className="h-4 w-28 shrink-0 hidden @[560px]:block" />
            <SkeletonBlock className="h-6 w-24 shrink-0 rounded-full hidden @[720px]:block" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="@container grid grid-cols-1 @[560px]:grid-cols-2 @[960px]:grid-cols-3 gap-4">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-3xl theme-bg-surface border-0 shadow-xs p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <SkeletonBlock className="h-5 w-24 rounded-full" />
            <SkeletonBlock className="h-5 w-16 rounded-full" />
          </div>
          <div className="space-y-2">
            <SkeletonBlock className="h-4 w-3/4" />
            <SkeletonBlock className="h-3 w-1/2" />
          </div>
          <div className="flex items-center gap-2 pt-1">
            <SkeletonBlock className="h-6 w-28 rounded-xl" />
            <SkeletonBlock className="h-6 w-20 rounded-xl" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Tailored skeleton for Student / Staff / Academy / Settings Profile Hubs.
 */
export function ProfileHubSkeleton(): React.JSX.Element {
  return (
    <div className="@container w-full space-y-5 p-2">
      {/* Hero Identity Card Skeleton */}
      <div className="rounded-3xl theme-bg-surface border-0 shadow-xs p-5 flex flex-col @[640px]:flex-row @[640px]:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <SkeletonBlock className="w-16 h-16 rounded-2xl shrink-0" />
          <div className="space-y-2 min-w-0">
            <SkeletonBlock className="h-5 w-48 @[640px]:w-64" />
            <SkeletonBlock className="h-3.5 w-36 @[640px]:w-44" />
            <div className="flex items-center gap-2">
              <SkeletonBlock className="h-5 w-20 rounded-full" />
              <SkeletonBlock className="h-5 w-24 rounded-full" />
            </div>
          </div>
        </div>
        <SkeletonBlock className="h-9 w-32 rounded-xl shrink-0" />
      </div>

      {/* Metrics Row Skeleton */}
      <div className="grid grid-cols-2 @[720px]:grid-cols-4 gap-3">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="rounded-3xl theme-bg-surface border-0 shadow-xs p-4 space-y-2">
            <SkeletonBlock className="h-3 w-20" />
            <SkeletonBlock className="h-6 w-16" />
          </div>
        ))}
      </div>

      {/* Detail Panels Skeleton */}
      <div className="grid grid-cols-1 @[820px]:grid-cols-2 gap-4">
        {Array.from({ length: 2 }).map((_, idx) => (
          <div key={idx} className="rounded-3xl theme-bg-surface border-0 shadow-xs p-5 space-y-3">
            <SkeletonBlock className="h-4 w-36" />
            <SkeletonBlock className="h-10 w-full rounded-2xl" />
            <SkeletonBlock className="h-10 w-full rounded-2xl" />
            <SkeletonBlock className="h-10 w-5/6 rounded-2xl" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Tailored skeleton for Announcements Feed cards.
 */
export function AnnouncementListSkeleton({ count = 4 }: { count?: number }): React.JSX.Element {
  return (
    <div className="space-y-3.5">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-3xl theme-bg-surface border-0 shadow-xs p-5 space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <SkeletonBlock className="w-10 h-10 rounded-2xl shrink-0" />
              <div className="space-y-1.5 flex-1">
                <SkeletonBlock className="h-4 w-2/5 max-w-[240px]" />
                <SkeletonBlock className="h-3 w-1/4 max-w-[140px]" />
              </div>
            </div>
            <SkeletonBlock className="h-6 w-20 rounded-full shrink-0" />
          </div>
          <SkeletonBlock className="h-3 w-full" />
          <SkeletonBlock className="h-3 w-4/5" />
        </div>
      ))}
    </div>
  );
}

/**
 * Tailored skeleton for Feature / Section Control permission matrix cards.
 */
export function SectionControlSkeleton(): React.JSX.Element {
  return (
    <div className="@container space-y-4">
      {Array.from({ length: 3 }).map((_, grpIdx) => (
        <div key={grpIdx} className="rounded-3xl theme-bg-surface border-0 shadow-xs p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <SkeletonBlock className="h-4 w-44" />
            <SkeletonBlock className="h-6 w-16 rounded-full" />
          </div>
          <div className="grid grid-cols-1 @[560px]:grid-cols-2 @[920px]:grid-cols-3 gap-3">
            {Array.from({ length: 6 }).map((_, itemIdx) => (
              <div
                key={itemIdx}
                className="flex items-center justify-between gap-3 p-3.5 rounded-2xl theme-bg-app"
              >
                <div className="space-y-1.5 flex-1 min-w-0">
                  <SkeletonBlock className="h-3.5 w-32" />
                  <SkeletonBlock className="h-2.5 w-20" />
                </div>
                <SkeletonBlock className="h-6 w-11 rounded-full shrink-0" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Tailored skeleton matching the Ad-hoc Headcount workspace
 * (KPI strip, active verification checklist, and inspection history panel).
 */
export function AdHocHeadcountSkeleton({
  variant = 'full',
}: {
  variant?: 'full' | 'checklist' | 'history';
}): React.JSX.Element {
  if (variant === 'history') {
    return (
      <div className="space-y-2.5">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div key={idx} className="p-3.5 rounded-2xl theme-bg-app space-y-2">
            <div className="flex items-center justify-between gap-2">
              <SkeletonBlock className="h-3.5 w-3/5" />
              <SkeletonBlock className="h-4 w-12 rounded-full" />
            </div>
            <SkeletonBlock className="h-3 w-2/5" />
            <SkeletonBlock className="h-1.5 w-full rounded-full" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'checklist') {
    return (
      <div className="space-y-3">
        <div className="p-3.5 rounded-2xl theme-bg-app space-y-2">
          <div className="flex items-center justify-between">
            <SkeletonBlock className="h-3.5 w-44" />
            <SkeletonBlock className="h-3.5 w-24" />
          </div>
          <SkeletonBlock className="h-2 w-full rounded-full" />
        </div>
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-3 p-3 rounded-2xl theme-bg-app"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <SkeletonBlock className="w-5 h-5 rounded-md shrink-0" />
                <SkeletonBlock className="h-4 w-12 rounded-lg shrink-0" />
                <SkeletonBlock className="h-4 w-40 max-w-full" />
              </div>
              <SkeletonBlock className="h-6 w-20 rounded-full shrink-0" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="@container space-y-4">
      {/* KPI Cards Skeleton */}
      <div className="grid grid-cols-2 @[760px]:grid-cols-4 gap-3">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="rounded-3xl theme-bg-surface border-0 shadow-xs p-4 space-y-2">
            <div className="flex items-center justify-between">
              <SkeletonBlock className="h-3 w-24" />
              <SkeletonBlock className="h-8 w-8 rounded-xl" />
            </div>
            <SkeletonBlock className="h-6 w-16" />
          </div>
        ))}
      </div>

      {/* Main Split Workspace Skeleton */}
      <div className="grid grid-cols-1 @[920px]:grid-cols-3 gap-4 items-start">
        <div className="@[920px]:col-span-2 rounded-3xl theme-bg-surface border-0 shadow-xs p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-2">
              <SkeletonBlock className="h-5 w-48" />
              <SkeletonBlock className="h-3 w-36" />
            </div>
            <div className="flex gap-2">
              <SkeletonBlock className="h-8 w-20 rounded-xl" />
              <SkeletonBlock className="h-8 w-24 rounded-xl" />
            </div>
          </div>
          <AdHocHeadcountSkeleton variant="checklist" />
        </div>

        <div className="@[920px]:col-span-1 rounded-3xl theme-bg-surface border-0 shadow-xs p-5 space-y-3">
          <SkeletonBlock className="h-4 w-32" />
          <AdHocHeadcountSkeleton variant="history" />
        </div>
      </div>
    </div>
  );
}
