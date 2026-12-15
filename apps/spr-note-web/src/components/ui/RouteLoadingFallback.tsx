import React from 'react';
import { useTranslation } from '@/i18n';

export interface RouteLoadingFallbackProps {
  title?: string;
  subtitle?: string;
  className?: string;
  variant?: 'page' | 'inline' | 'compact';
}

/**
 * Enterprise Unified System Loader (TypeScript)
 * Borderless soft-surface Apple/Linear aesthetic with theme-driven dual orbital rings
 * and gliding shimmer bar. Reused across routes, hubs, and profile workspaces.
 */
export default function RouteLoadingFallback({
  title,
  subtitle,
  className = '',
  variant = 'page',
}: RouteLoadingFallbackProps = {}): React.JSX.Element {
  const { t } = useTranslation('common');

  const resolvedTitle = title || t('loadingWorkspace', 'Loading...');
  const resolvedSubtitle =
    subtitle || t('loadingSubtitle', 'Please wait while data is being prepared');

  const wrapperHeight =
    variant === 'compact'
      ? 'min-h-[180px] py-6'
      : variant === 'inline'
      ? 'min-h-[32vh] py-10'
      : 'min-h-[54vh] py-12';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`@container flex flex-col items-center justify-center w-full px-4 ${wrapperHeight} ${className}`}
    >
      <div className="w-full max-w-xs @[420px]:max-w-sm p-6 @[420px]:p-7 rounded-3xl border-0 theme-bg-surface shadow-sm flex flex-col items-center gap-4 animate-fade-in">
        {/* Dual Orbital Progress Emblem */}
        <div className="relative w-12 h-12 flex items-center justify-center shrink-0">
          <div className="absolute inset-0 rounded-2xl theme-bg-accent-soft opacity-70 animate-pulse" />
          <div
            className="w-9 h-9 rounded-full border-[2.5px] border-transparent animate-spin"
            style={{
              borderTopColor: 'var(--accent-main)',
              borderRightColor: 'color-mix(in srgb, var(--accent-main) 35%, transparent)',
            }}
          />
          <div
            className="absolute w-4.5 h-4.5 rounded-full border-2 border-transparent animate-spin"
            style={{
              borderBottomColor: 'var(--accent-main)',
              animationDirection: 'reverse',
              animationDuration: '1.15s',
            }}
          />
          <span
            className="absolute w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: 'var(--accent-main)' }}
          />
        </div>

        {/* Status Copy */}
        <div className="text-center space-y-1 min-w-0 w-full">
          <div className="text-xs @[420px]:text-sm font-bold theme-text-primary tracking-tight truncate">
            {resolvedTitle}
          </div>
          {variant !== 'compact' && (
            <div className="text-[11px] @[420px]:text-xs theme-text-secondary leading-relaxed line-clamp-2">
              {resolvedSubtitle}
            </div>
          )}
        </div>

        {/* Sleek Gliding Indeterminate Bar */}
        <div className="w-28 @[420px]:w-36 h-1 rounded-full theme-bg-app overflow-hidden relative">
          <div
            className="absolute inset-y-0 w-1/2 rounded-full spr-loader-bar"
            style={{ backgroundColor: 'var(--accent-main)' }}
          />
        </div>
      </div>
    </div>
  );
}
