import React from 'react';

export interface PageHeaderProps {
  icon?: React.ComponentType<{ className?: string }> | null;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  breadcrumbs?: any[];
  children?: React.ReactNode;
  className?: string;
  [key: string]: any;
}

/**
 * Reusable, container-responsive Page/Module Header component.
 */
export default function PageHeader({
  icon: Icon = null,
  title = '',
  subtitle = null,
  badge = null,
  actions = null,
  children = null,
  className = '',
}: PageHeaderProps): React.JSX.Element {
  const actionContent = actions || children;

  return (
    <div
      className={`flex flex-col @md:flex-row @md:items-center justify-between gap-3 @md:gap-4 pb-1.5 sm:pb-2.5 w-full min-w-0 ${className}`}
    >
      {/* Left: Icon & Title Metadata */}
      <div className="flex items-center gap-3 @[480px]:gap-3.5 min-w-0 flex-1">
        {Icon && (
          <div className="w-9 h-9 @[480px]:w-10 @[480px]:h-10 rounded-2xl theme-bg-accent-soft border-0 flex items-center justify-center theme-accent shrink-0 shadow-xs">
            <Icon className="w-4.5 h-4.5 @[480px]:w-5 @[480px]:h-5" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 @[480px]:gap-2.5 flex-wrap">
            <h1 className="text-lg @[480px]:text-xl @xl:text-2xl font-bold tracking-tight theme-text-primary truncate">
              {title}
            </h1>
            {badge && <span className="shrink-0">{badge}</span>}
          </div>
          {subtitle && (
            <p className="text-xs theme-text-secondary truncate mt-0.5">{subtitle}</p>
          )}
        </div>
      </div>

      {/* Right: Action Buttons / Controls */}
      {actionContent && (
        <div className="flex flex-wrap items-center gap-2 @[480px]:gap-2.5 w-full @md:w-auto shrink-0 justify-start @md:justify-end">
          {actionContent}
        </div>
      )}
    </div>
  );
}
