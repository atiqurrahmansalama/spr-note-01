import React from 'react';
import CustomButton from '../CustomButton';
import { RefreshIcon } from '../Icons';
import type { ErrorBoundaryCopySet } from './errorBoundaryLabels';

export interface ErrorBoundaryFooterActionsProps {
  labels: ErrorBoundaryCopySet;
  onNavigateHome: () => void;
  onTryAgain: () => void;
  onReload: () => void;
}

/**
 * Unified 3-button bottom action bar shared by both general user fallback
 * and Super Admin diagnostics views inside ErrorBoundary.
 */
export default function ErrorBoundaryFooterActions({
  labels,
  onNavigateHome,
  onTryAgain,
  onReload,
}: ErrorBoundaryFooterActionsProps) {
  return (
    <div className="flex flex-col @[460px]:flex-row items-stretch @[460px]:items-center justify-between gap-2.5 pt-2">
      <CustomButton
        type="button"
        variant="secondary"
        size="sm"
        onClick={onNavigateHome}
      >
        {labels.goToDashboard}
      </CustomButton>

      <div className="flex flex-col @[360px]:flex-row items-stretch @[360px]:items-center gap-2.5 justify-end">
        <CustomButton
          type="button"
          variant="ghost"
          size="sm"
          onClick={onTryAgain}
        >
          {labels.tryAgain}
        </CustomButton>

        <CustomButton
          type="button"
          variant="primary"
          size="sm"
          icon={RefreshIcon}
          onClick={onReload}
        >
          {labels.reloadApplication}
        </CustomButton>
      </div>
    </div>
  );
}
