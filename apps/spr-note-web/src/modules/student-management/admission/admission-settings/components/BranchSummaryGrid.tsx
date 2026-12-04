import React from 'react';
import { getBranchDisplayName } from '@/utils/localStore';
import { CheckIcon } from '@/components/ui/Icons';
import type { BranchSummaryGridProps, PolicyBadgeVariant } from '../types';

const BADGE_CLASS_MAP: Record<PolicyBadgeVariant, string> = {
  accent: 'bg-[var(--accent-main)]/15 theme-accent',
  sub: 'theme-bg-surface theme-text-secondary',
  success: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
  warning: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
  danger: 'bg-rose-500/15 text-rose-600 dark:text-rose-400',
};

export const BranchSummaryGrid: React.FC<BranchSummaryGridProps> = ({
  title,
  branches = [],
  activeBranchId,
  onSelectBranch,
  renderCardContent,
}) => {
  if (!branches || branches.length === 0) return null;

  return (
    <div className="@container p-4 rounded-2xl theme-bg-app border-0 space-y-3 animate-fade-in">
      {title && (
        <div className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
          {title}
        </div>
      )}
      <div className="grid grid-cols-1 @[480px]:grid-cols-2 @[760px]:grid-cols-3 gap-3">
        {branches.map((branch) => {
          const isSelected = Boolean(
            activeBranchId && String(activeBranchId) === String(branch.id)
          );
          const {
            subtitle,
            badgeText,
            badgeVariant = 'accent',
            onClickOverride,
          } = renderCardContent(branch, isSelected);

          return (
            <button
              key={branch.id}
              type="button"
              onClick={() => (onClickOverride ? onClickOverride() : onSelectBranch?.(branch.id))}
              className={`p-3.5 rounded-2xl border-0 ring-0 transition-all cursor-pointer flex items-center justify-between gap-2.5 text-start ${
                isSelected
                  ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 shadow-xs'
                  : 'theme-bg-surface hover:theme-bg-elevated/60'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold theme-text-primary truncate">
                  {getBranchDisplayName(branch)}
                </div>
                {subtitle && (
                  <div className="text-[10px] theme-text-secondary font-mono truncate mt-0.5">
                    {subtitle}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {badgeText && (
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-lg uppercase tracking-wider border-0 ${BADGE_CLASS_MAP[badgeVariant]}`}
                  >
                    {badgeText}
                  </span>
                )}
                {isSelected && (
                  <span className="w-5 h-5 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shadow-xs shrink-0">
                    <CheckIcon className="w-3 h-3" />
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default BranchSummaryGrid;
