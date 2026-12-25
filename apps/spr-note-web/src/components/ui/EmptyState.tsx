import React, { isValidElement } from 'react';
import CustomButton from './CustomButton';

export type EmptyStateVariant =
  | 'dashed'
  | 'card'
  | 'sub'
  | 'flat'
  | 'minimal'
  | 'bordered';

export type EmptyStateSize = 'sm' | 'md' | 'lg' | 'compact';

export type EmptyStateIconVariant =
  | 'default'
  | 'accent'
  | 'sub'
  | 'muted'
  | 'surface'
  | 'glow'
  | 'danger'
  | 'warning'
  | 'success';

export type EmptyStateIconSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface EmptyStateAction {
  label: string;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  icon?: React.ComponentType<{ className?: string }> | React.ReactNode;
  iconRight?: React.ComponentType<{ className?: string }> | React.ReactNode;
  variant?: 'primary' | 'secondary' | 'sub' | 'surface' | 'outline' | 'soft' | 'danger' | 'ghost' | string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | string;
  disabled?: boolean;
  className?: string;
  title?: string;
}

export interface EmptyStateProps {
  /** Main icon component or React element */
  icon?: React.ComponentType<{ className?: string }> | React.ReactNode;
  /** Visual style variant of the icon container */
  iconVariant?: EmptyStateIconVariant;
  /** Sizing of the icon box */
  iconSize?: EmptyStateIconSize;
  /** Additional custom class for icon container */
  iconClassName?: string;
  /** Primary headline/title */
  title?: React.ReactNode;
  /** Custom class for title */
  titleClassName?: string;
  /** Explanatory description */
  description?: React.ReactNode;
  /** Custom class for description */
  descriptionClassName?: string;
  /** Primary action button configuration or custom React node */
  action?: EmptyStateAction | React.ReactNode;
  /** Optional secondary action button configuration or custom React node */
  secondaryAction?: EmptyStateAction | React.ReactNode;
  /** Multiple action buttons configuration or custom React nodes (rendered in order) */
  actions?: (EmptyStateAction | React.ReactNode)[];
  /** Visual container style variant */
  variant?: EmptyStateVariant;
  /** Sizing & density profile */
  size?: EmptyStateSize;
  /** Optional pill badge displayed above title */
  badge?: React.ReactNode;
  /** Apply micro-interaction animation (default: true) */
  animate?: boolean;
  /** Stretch width 100% */
  fullWidth?: boolean;
  /** Custom inline min-height */
  minHeight?: string | number;
  /** Custom wrapper classes */
  className?: string;
  /** Additional custom slot elements */
  children?: React.ReactNode;
}

/**
 * EmptyState / EmptyData
 * ======================
 * Enterprise-grade, highly customizable empty state placeholder component.
 * Provides unified theme styling, responsive scaling, icon containers, and flexible action slots.
 */
export function EmptyState({
  icon,
  iconVariant = 'default',
  iconSize,
  iconClassName = '',
  title,
  titleClassName = '',
  description,
  descriptionClassName = '',
  action,
  secondaryAction,
  actions,
  variant = 'dashed',
  size = 'md',
  badge,
  animate = true,
  fullWidth = true,
  minHeight,
  className = '',
  children,
}: EmptyStateProps) {
  // ── Sizing Definitions ──
  const isCompact = size === 'sm' || size === 'compact';
  const isLarge = size === 'lg';

  const containerPadding = isCompact
    ? 'px-4 py-6 @[480px]:px-6 @[480px]:py-7 space-y-2.5'
    : isLarge
    ? 'px-6 py-12 @[480px]:px-10 @[480px]:py-16 space-y-4'
    : 'px-5 py-9 @[480px]:px-8 @[480px]:py-12 space-y-3';

  // ── Container Style Variants (Borderless Soft-Surface Standard) ──
  const variantClasses: Record<EmptyStateVariant, string> = {
    dashed: 'border-0 ring-0 theme-radius-card theme-bg-surface/80 shadow-xs',
    card: 'border-0 ring-0 theme-radius-card theme-bg-surface shadow-xs',
    sub: 'border-0 ring-0 theme-radius-card theme-bg-app',
    flat: 'border-0 ring-0 theme-radius-card theme-bg-sub/60',
    minimal: 'bg-transparent border-0 ring-0',
    bordered: 'border-0 ring-0 theme-radius-card theme-bg-surface shadow-xs',
  };

  // ── Icon Box Variant Classes (Soft Borderless Icon Medallions) ──
  const iconVariantClasses: Record<EmptyStateIconVariant, string> = {
    default: 'bg-[color-mix(in_srgb,var(--text-secondary)_10%,transparent)] theme-text-secondary',
    accent: 'bg-[var(--accent-main)]/12 dark:bg-[var(--accent-main)]/20 theme-accent',
    sub: 'theme-bg-app theme-text-secondary',
    muted: 'bg-[color-mix(in_srgb,var(--text-secondary)_8%,transparent)] theme-text-secondary/75',
    surface: 'theme-bg-surface theme-text-primary shadow-xs',
    glow: 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 theme-accent shadow-xs',
    danger: 'bg-[var(--color-danger-soft)] text-[var(--color-danger-text)]',
    warning: 'bg-[var(--color-warning-soft)] text-[var(--color-warning-text)]',
    success: 'bg-[var(--color-success-soft)] text-[var(--color-success-text)]',
  };

  // ── Icon Box Size Classes ──
  const resolvedIconSize =
    iconSize || (isCompact ? 'sm' : isLarge ? 'xl' : 'lg');

  const iconBoxSizeClasses: Record<EmptyStateIconSize, { box: string; icon: string }> = {
    xs: { box: 'w-8 h-8 rounded-xl', icon: 'w-4 h-4' },
    sm: { box: 'w-10 h-10 rounded-2xl', icon: 'w-5 h-5' },
    md: { box: 'w-12 h-12 rounded-2xl', icon: 'w-5 h-5' },
    lg: { box: 'w-14 h-14 rounded-3xl', icon: 'w-6 h-6' },
    xl: { box: 'w-16 h-16 rounded-3xl', icon: 'w-7 h-7' },
  };

  const currentIconSize = iconBoxSizeClasses[resolvedIconSize] || iconBoxSizeClasses.md;

  // ── Helper to Render Action ──
  const renderActionNode = (
    act: EmptyStateAction | React.ReactNode,
    isSecondary = false
  ) => {
    if (!act) return null;
    if (isValidElement(act)) return act;

    const actionObj = act as EmptyStateAction;
    if (!actionObj.label) return null;

    const btnVariant =
      actionObj.variant || (isSecondary ? 'sub' : 'primary');
    const btnSize = actionObj.size || (isCompact ? 'xs' : 'sm');

    return (
      <CustomButton
        type="button"
        variant={btnVariant as any}
        size={btnSize as any}
        onClick={actionObj.onClick}
        icon={actionObj.icon as any}
        iconRight={actionObj.iconRight as any}
        disabled={actionObj.disabled}
        className={actionObj.className}
        title={actionObj.title}
      >
        {actionObj.label}
      </CustomButton>
    );
  };

  return (
    <div
      style={minHeight ? { minHeight } : undefined}
      className={`
        @container flex flex-col items-center justify-center text-center select-none
        ${fullWidth ? 'w-full' : ''}
        ${containerPadding}
        ${variantClasses[variant] || variantClasses.dashed}
        ${animate ? 'animate-fade-in' : ''}
        ${className}
      `.trim()}
    >
      {/* Optional Badge */}
      {badge && (
        <div className="mb-0.5">
          {typeof badge === 'string' ? (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[var(--accent-main)]/12 theme-accent border-0 tracking-wide uppercase">
              {badge}
            </span>
          ) : (
            badge
          )}
        </div>
      )}

      {/* Soft Layered Icon Container */}
      {icon && (
        <div
          className={`
            relative flex items-center justify-center shrink-0 border-0 ring-0 transition-transform duration-200
            ${currentIconSize.box}
            ${iconVariantClasses[iconVariant] || iconVariantClasses.default}
            ${iconClassName}
          `}
        >
          {isValidElement(icon) ? (
            icon
          ) : typeof icon === 'function' ? (
            React.createElement(icon as React.ComponentType<{ className?: string }>, {
              className: currentIconSize.icon,
            })
          ) : null}
        </div>
      )}

      {/* Text Hierarchy */}
      {(title || description) && (
        <div className="space-y-1.5 max-w-md px-2">
          {title && (
            <div
              className={`
                font-bold theme-text-primary tracking-tight
                ${
                  titleClassName ||
                  (isCompact ? 'text-[13px]' : isLarge ? 'text-base @[480px]:text-lg' : 'text-sm @[480px]:text-[15px]')
                }
              `}
            >
              {title}
            </div>
          )}
          {description && (
            <div
              className={`
                theme-text-secondary leading-relaxed
                ${
                  descriptionClassName ||
                  (isCompact ? 'text-[11px] max-w-xs mx-auto' : 'text-xs max-w-sm mx-auto')
                }
              `}
            >
              {description}
            </div>
          )}
        </div>
      )}

      {/* Action Slots */}
      {((actions && actions.length > 0) || action || secondaryAction) && (
        <div className="pt-2 flex items-center justify-center gap-2 flex-wrap">
          {actions && actions.length > 0
            ? actions.map((act, idx) => (
                <React.Fragment key={idx}>
                  {renderActionNode(act, idx > 0)}
                </React.Fragment>
              ))
            : (
                <>
                  {renderActionNode(action, false)}
                  {renderActionNode(secondaryAction, true)}
                </>
              )}
        </div>
      )}

      {/* Additional Custom Child Content */}
      {children}
    </div>
  );
}

export { EmptyState as EmptyData };
export default EmptyState;
