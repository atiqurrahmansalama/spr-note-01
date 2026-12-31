import React from 'react';
import CustomButton from '../../../../../components/ui/CustomButton';
import {
  AlertCircleIcon,
  LockClosedIcon,
  ShieldCheckIcon,
} from '../../../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../../../locales';
import { ScheduleLockState } from '../../utils/scheduleConflictEngine';

export interface RoutineLockBannerProps {
  lockState: ScheduleLockState;
  overrideUnlocked: boolean;
  onToggleOverride: () => void;
}

/**
 * RoutineLockBanner
 * Shared lifecycle guard banner for both Tab 2 (Subject Routine) and Tab 3 (Invigilation).
 * Enforces read-only protection during Review/Published/Certified stages with optional admin override.
 */
export default function RoutineLockBanner({
  lockState,
  overrideUnlocked,
  onToggleOverride,
}: RoutineLockBannerProps) {
  const { t } = useExamSchedulesTranslation();

  if (!lockState.isLocked) return null;

  return (
    <div
      className={`p-3.5 rounded-2xl border-0 flex flex-wrap items-center justify-between gap-3 animate-fade-in ${
        overrideUnlocked
          ? 'theme-bg-warning-soft theme-warning'
          : 'theme-bg-surface shadow-2xs theme-text-primary'
      }`}
    >
      <div className="flex items-start gap-2.5 min-w-0 flex-1">
        <div
          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
            overrideUnlocked ? 'theme-bg-surface theme-warning' : 'theme-bg-app theme-accent'
          }`}
        >
          {overrideUnlocked ? (
            <AlertCircleIcon className="w-4 h-4" />
          ) : (
            <LockClosedIcon className="w-4 h-4" />
          )}
        </div>
        <div className="min-w-0 flex-1 text-start">
          <div className="text-xs font-bold">
            {overrideUnlocked
              ? t('lockBannerUnlockedLabel', 'Admin override active — edits are temporarily enabled.')
              : t(lockState.reasonKey, lockState.defaultReason)}
          </div>
        </div>
      </div>

      <CustomButton
        type="button"
        variant={overrideUnlocked ? 'card' : 'app'}
        size="xs"
        icon={overrideUnlocked ? LockClosedIcon : ShieldCheckIcon}
        onClick={onToggleOverride}
        className="shrink-0"
      >
        {overrideUnlocked
          ? t('lockBannerLockBtn', 'Re-Lock View')
          : t('lockBannerUnlockBtn', 'Override Unlock')}
      </CustomButton>
    </div>
  );
}
