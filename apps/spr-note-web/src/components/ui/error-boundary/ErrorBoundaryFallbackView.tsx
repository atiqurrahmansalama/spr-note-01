import React from 'react';
import { AlertTriangleIcon } from '../Icons';
import ErrorBoundaryFooterActions from './ErrorBoundaryFooterActions';
import type { ErrorBoundaryCopySet } from './errorBoundaryLabels';

export interface ErrorBoundaryFallbackViewProps {
  labels: ErrorBoundaryCopySet;
  onNavigateHome: () => void;
  onTryAgain: () => void;
  onReload: () => void;
}

/**
 * Clean, calm borderless fallback screen displayed to all non-Super-Admin users.
 * Intentionally conceals stack traces, file paths, and runtime exception internals.
 */
export default function ErrorBoundaryFallbackView({
  labels,
  onNavigateHome,
  onTryAgain,
  onReload,
}: ErrorBoundaryFallbackViewProps) {
  return (
    <div
      dir={labels.dir}
      className="min-h-screen theme-bg-main flex items-center justify-center p-4 sm:p-6 theme-text-primary select-none overflow-y-auto"
    >
      <div className="@container w-full max-w-lg theme-bg-surface border-0 rounded-3xl p-6 @[480px]:p-8 shadow-2xl space-y-6 animate-fade-in my-auto">
        <div className="flex flex-col items-center text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl theme-bg-danger-soft theme-danger border-0 flex items-center justify-center shrink-0">
            <AlertTriangleIcon className="w-7 h-7 theme-danger" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg @[480px]:text-xl font-black theme-text-primary tracking-tight">
              {labels.genericTitle}
            </h2>
            <p className="text-xs @[480px]:text-sm theme-text-secondary leading-relaxed max-w-md mx-auto">
              {labels.genericMessage}
            </p>
          </div>
        </div>

        <ErrorBoundaryFooterActions
          labels={labels}
          onNavigateHome={onNavigateHome}
          onTryAgain={onTryAgain}
          onReload={onReload}
        />
      </div>
    </div>
  );
}
