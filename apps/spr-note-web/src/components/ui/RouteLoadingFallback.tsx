import React from 'react';
import { useTranslation } from '@/i18n';

export interface RouteLoadingFallbackProps {
  title?: string;
  subtitle?: string;
  className?: string;
  variant?: 'page' | 'inline' | 'compact';
}

/**
 * Project Boot Loader (TypeScript)
 * Transparent, background-free dual orbital rings and gliding bar.
 * Strictly reserved for initial application boot; individual modules render
 * tailored content skeletons matching their own layouts.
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
      ? 'min-h-[160px] py-6'
      : variant === 'inline'
      ? 'min-h-[30vh] py-10'
      : 'min-h-[54vh] py-12';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`@container flex flex-col items-center justify-center w-full px-4 bg-transparent ${wrapperHeight} ${className}`}
    >
      <div className="w-full max-w-xs @[420px]:max-w-sm p-4 flex flex-col items-center gap-3.5 animate-fade-in">
        {/* Dual Orbital Progress Emblem (Zero Background Box) */}
        <div className="relative w-12 h-12 flex items-center justify-center shrink-0">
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
        <div className="w-28 @[420px]:w-36 h-1 rounded-full bg-current/10 overflow-hidden relative">
          <div
            className="absolute inset-y-0 w-1/2 rounded-full spr-loader-bar"
            style={{ backgroundColor: 'var(--accent-main)' }}
          />
        </div>
      </div>
    </div>
  );
}
