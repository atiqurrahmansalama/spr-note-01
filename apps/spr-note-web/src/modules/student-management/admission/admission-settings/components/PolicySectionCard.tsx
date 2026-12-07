import React from 'react';
import type { PolicyBadgeVariant, PolicySectionCardProps } from '../types';

const BADGE_CLASS_MAP: Record<PolicyBadgeVariant, string> = {
  accent: 'bg-[var(--accent-main)]/15 theme-accent',
  sub: 'theme-bg-app theme-text-secondary',
  success: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
  warning: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
  danger: 'bg-rose-500/15 text-rose-600 dark:text-rose-400',
};

export const PolicySectionCard: React.FC<PolicySectionCardProps> = ({
  icon: Icon,
  title,
  description,
  badgeLabel,
  badgeValue,
  badgeVariant = 'accent',
  headerAction,
  children,
}) => {
  return (
    <section className="@container theme-bg-surface border-0 rounded-3xl p-5 @[560px]:p-6 shadow-xs space-y-5">
      <div className="flex flex-col @[580px]:flex-row @[580px]:items-center justify-between gap-3 pb-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[var(--accent-main)]/15 theme-accent flex items-center justify-center border-0 shrink-0">
            <Icon className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm @[560px]:text-base font-bold theme-text-primary truncate">{title}</h3>
            <p className="text-xs theme-text-secondary leading-relaxed">{description}</p>
          </div>
        </div>

        {headerAction ? (
          <div className="shrink-0 self-start @[580px]:self-center">{headerAction}</div>
        ) : (
          badgeValue && (
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl theme-bg-app border-0 text-xs shrink-0 self-start @[580px]:self-center">
              {badgeLabel && (
                <span className="theme-text-secondary font-medium">{badgeLabel}:</span>
              )}
              <span
                className={`font-bold px-2 py-0.5 rounded-lg border-0 ${BADGE_CLASS_MAP[badgeVariant]}`}
              >
                {badgeValue}
              </span>
            </div>
          )
        )}
      </div>

      <div className="space-y-4">{children}</div>
    </section>
  );
};

export default PolicySectionCard;
