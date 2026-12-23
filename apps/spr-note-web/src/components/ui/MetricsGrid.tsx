import React from 'react';
import { CheckIcon, InfoIcon } from '@/components/ui/Icons';

const COLOR_MAP: Record<string, { icon: string; value: string; badge: string }> = {
  accent: {
    icon: 'theme-bg-accent-soft theme-accent border-0',
    value: 'theme-accent',
    badge: 'theme-bg-accent-soft theme-accent',
  },
  default: {
    icon: 'theme-bg-accent-soft theme-accent border-0',
    value: 'theme-text-primary',
    badge: 'theme-bg-app theme-text-secondary',
  },
  primary: {
    icon: 'theme-bg-accent-soft theme-accent border-0',
    value: 'theme-text-primary',
    badge: 'theme-bg-accent-soft theme-accent',
  },
  sky: {
    icon: 'theme-bg-sky-soft text-sky-600 dark:text-sky-400 border-0',
    value: 'text-sky-600 dark:text-sky-400',
    badge: 'theme-bg-sky-soft text-sky-600 dark:text-sky-400',
  },
  emerald: {
    icon: 'theme-bg-emerald-soft text-emerald-600 dark:text-emerald-400 border-0',
    value: 'text-emerald-600 dark:text-emerald-400',
    badge: 'theme-bg-emerald-soft text-emerald-600 dark:text-emerald-400',
  },
  purple: {
    icon: 'theme-bg-purple-soft text-purple-600 dark:text-purple-400 border-0',
    value: 'text-purple-600 dark:text-purple-400',
    badge: 'theme-bg-purple-soft text-purple-600 dark:text-purple-400',
  },
  amber: {
    icon: 'theme-bg-amber-soft text-amber-600 dark:text-amber-400 border-0',
    value: 'text-amber-600 dark:text-amber-400',
    badge: 'theme-bg-amber-soft text-amber-600 dark:text-amber-400',
  },
  rose: {
    icon: 'theme-bg-rose-soft text-rose-600 dark:text-rose-400 border-0',
    value: 'text-rose-600 dark:text-rose-400',
    badge: 'theme-bg-rose-soft text-rose-600 dark:text-rose-400',
  },
  indigo: {
    icon: 'theme-bg-indigo-soft text-indigo-600 dark:text-indigo-400 border-0',
    value: 'text-indigo-600 dark:text-indigo-400',
    badge: 'theme-bg-indigo-soft text-indigo-600 dark:text-indigo-400',
  },
};

export type MetricCardDensity = 'default' | 'compact' | 'minimal';
export type MetricCardVariant = 'surface' | 'sub' | 'outline' | 'flat' | 'kpi';
export type MetricIconPosition = 'right' | 'left' | 'top';

export interface MetricItem {
  id?: string | number;
  label: string;
  value: string | number | React.ReactNode;
  subLabel?: string;
  badge?: React.ReactNode | string;
  sparkline?: number[];
  footer?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  iconPosition?: MetricIconPosition;
  color?: 'accent' | 'default' | 'primary' | 'sky' | 'emerald' | 'purple' | 'amber' | 'rose' | 'indigo' | string;
  density?: MetricCardDensity;
  variant?: MetricCardVariant;
  active?: boolean;
  onClick?: () => void;
  className?: string;
  title?: string;
  labelClassName?: string;
  valueClassName?: string;
  subLabelClassName?: string;
  iconClassName?: string;
  iconWrapperClassName?: string;
  [key: string]: any;
}

export interface MetricCardProps {
  label: string;
  value: string | number | React.ReactNode;
  subLabel?: string;
  badge?: React.ReactNode | string;
  sparkline?: number[];
  footer?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  iconPosition?: MetricIconPosition;
  color?: string;
  density?: MetricCardDensity;
  variant?: MetricCardVariant;
  active?: boolean;
  onClick?: () => void;
  className?: string;
  title?: string;
  labelClassName?: string;
  valueClassName?: string;
  subLabelClassName?: string;
  iconClassName?: string;
  iconWrapperClassName?: string;
  children?: React.ReactNode;
}

export const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  subLabel,
  badge,
  sparkline,
  footer,
  icon: Icon,
  iconPosition = 'right',
  color = 'default',
  density = 'default',
  variant = 'surface',
  active = false,
  onClick,
  className = '',
  title,
  labelClassName = '',
  valueClassName = '',
  subLabelClassName = '',
  iconClassName = '',
  iconWrapperClassName = '',
  children,
}) => {
  const colorConfig = COLOR_MAP[color] || COLOR_MAP.default;

  // Enterprise KPI Card Variant (Borderless soft surface per Rule 14, clean typography & subtle hover elevation)
  if (variant === 'kpi') {
    const kpiSurfaceClass = active
      ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 border-0 ring-0 shadow-xs'
      : 'theme-bg-surface border-0 ring-0 shadow-xs';
    return (
      <div
        onClick={onClick}
        title={title}
        className={`${kpiSurfaceClass} rounded-2xl @[1100px]:rounded-3xl p-3 @[480px]:p-3.5 @[1100px]:p-4 space-y-2 transition-all duration-200 select-none min-w-0 flex flex-col justify-between ${
          onClick
            ? 'cursor-pointer hover:bg-[var(--accent-main)]/10 hover:shadow-sm active:scale-[0.99]'
            : ''
        } ${className}`}
      >
        {/* 1. Header: Label + Soft Borderless Icon Badge or Selection Check */}
        <div className="flex items-start justify-between gap-2">
          <span
            className={`text-[10px] @[1100px]:text-[11px] font-bold tracking-wider uppercase theme-text-secondary line-clamp-2 pt-0.5 ${labelClassName}`}
          >
            {label}
          </span>
          {active ? (
            <span className="w-6 h-6 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shadow-xs shrink-0">
              <CheckIcon className="w-3.5 h-3.5" />
            </span>
          ) : Icon ? (
            <div
              className={`w-7 h-7 @[1100px]:w-8 @[1100px]:h-8 rounded-xl flex items-center justify-center shrink-0 ${colorConfig.icon} ${iconWrapperClassName}`}
            >
              <Icon className={`w-3.5 h-3.5 @[1100px]:w-4 @[1100px]:h-4 ${iconClassName}`} />
            </div>
          ) : (
            <InfoIcon className="w-3.5 h-3.5 theme-text-secondary opacity-50 shrink-0 mt-0.5" />
          )}
        </div>

        {/* 2. Middle Row: Big Bold Metric + subLabel */}
        <div className="flex items-end justify-between gap-2 @[1100px]:gap-3">
          <div className="space-y-0.5 min-w-0 flex-1">
            <span
              className={`text-lg @[480px]:text-xl @[1100px]:text-2xl font-extrabold tracking-tight font-mono block truncate ${
                color !== 'default' && color !== 'primary' ? colorConfig.value : 'theme-text-primary'
              } ${valueClassName}`}
            >
              {value ?? 0}
            </span>
            {subLabel && (
              <span
                className={`text-[10px] @[1100px]:text-[11px] theme-text-secondary block truncate ${subLabelClassName}`}
                title={subLabel}
              >
                {subLabel}
              </span>
            )}
          </div>
          {children}
        </div>

        {/* 3. Footer: Trend Delta Indicator or Badge */}
        {(badge || footer) && (
          <div className="flex items-center gap-1.5 pt-0.5 text-[10px] @[1100px]:text-[11px] font-medium truncate">
            {footer ||
              (typeof badge === 'string' ? (
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold truncate ${colorConfig.badge}`}>
                  {badge}
                </span>
              ) : (
                badge
              ))}
          </div>
        )}
      </div>
    );
  }

  // Density configurations
  const densityStyles = {
    compact: {
      card: 'p-2.5 @[480px]:p-3 rounded-2xl gap-2',
      label: 'text-[10px] uppercase font-bold tracking-wider',
      value: 'text-sm @[480px]:text-base font-bold',
      subLabel: 'text-[9px]',
      iconBox: 'w-7 h-7 @[480px]:w-8 @[480px]:h-8 rounded-xl',
      icon: 'w-3.5 h-3.5 @[480px]:w-4 @[480px]:h-4',
    },
    minimal: {
      card: 'p-2 rounded-xl gap-1.5',
      label: 'text-[9px] uppercase font-semibold tracking-wide',
      value: 'text-xs @[480px]:text-sm font-bold',
      subLabel: 'text-[8px]',
      iconBox: 'w-6 h-6 rounded-lg',
      icon: 'w-3 h-3',
    },
    default: {
      card: 'p-3.5 @[480px]:p-4 rounded-2xl @[480px]:rounded-3xl gap-2.5',
      label: 'text-[10px] @[480px]:text-[11px] font-semibold',
      value: 'text-base @[480px]:text-lg font-bold font-mono',
      subLabel: 'text-[9px] @[480px]:text-[10px]',
      iconBox: 'w-8 h-8 @[480px]:w-10 @[480px]:h-10 rounded-xl',
      icon: 'w-4 h-4 @[480px]:w-5 @[480px]:h-5',
    },
  }[density];

  // Variant surface styles (100% Borderless soft-surface per Rule 14)
  const variantStyles = {
    surface: 'theme-bg-surface border-0 ring-0 shadow-xs',
    sub: 'theme-bg-app border-0 ring-0',
    outline: 'theme-bg-app/60 border-0 ring-0',
    flat: 'theme-bg-sub/35 border-0 ring-0',
  }[variant];

  const cardHighlight = active
    ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 border-0 ring-0 shadow-xs'
    : variantStyles;

  // Layout arrangement based on iconPosition
  const isLeftIcon = iconPosition === 'left';
  const isTopIcon = iconPosition === 'top';

  return (
    <div
      onClick={onClick}
      title={title}
      className={`transition-all min-w-0 ${cardHighlight} ${densityStyles.card} ${
        isTopIcon
          ? 'flex flex-col'
          : isLeftIcon
          ? 'flex items-center'
          : 'flex items-center justify-between'
      } ${
        onClick ? 'cursor-pointer hover:theme-bg-sub/40 active:scale-98' : ''
      } ${className}`}
    >
      {/* Optional Left Icon */}
      {Icon && isLeftIcon && (
        <div
          className={`flex items-center justify-center shrink-0 shadow-2xs ${densityStyles.iconBox} ${colorConfig.icon} ${iconWrapperClassName}`}
        >
          <Icon className={`${densityStyles.icon} ${iconClassName}`} />
        </div>
      )}

      {/* Top row if Top Icon position */}
      {isTopIcon && (Icon || badge) && (
        <div className="flex items-center justify-between gap-2 w-full">
          {Icon && (
            <div
              className={`flex items-center justify-center shrink-0 shadow-2xs ${densityStyles.iconBox} ${colorConfig.icon} ${iconWrapperClassName}`}
            >
              <Icon className={`${densityStyles.icon} ${iconClassName}`} />
            </div>
          )}
          {badge && (
            <div className="shrink-0 text-[10px] font-bold">
              {badge}
            </div>
          )}
        </div>
      )}

      {/* Text Body */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-1.5">
          <span
            className={`theme-text-secondary block truncate ${densityStyles.label} ${labelClassName}`}
          >
            {label}
          </span>
          {!isTopIcon && badge && (
            <div className="shrink-0 text-[10px] font-bold">
              {badge}
            </div>
          )}
        </div>

        <div
          className={`tracking-tight mt-0.5 truncate ${densityStyles.value} ${colorConfig.value} ${valueClassName}`}
        >
          {value ?? 0}
        </div>

        {subLabel && (
          <span
            className={`theme-text-secondary mt-0.5 block truncate opacity-85 ${densityStyles.subLabel} ${subLabelClassName}`}
          >
            {subLabel}
          </span>
        )}

        {children}
      </div>

      {/* Default Right Icon */}
      {Icon && !isLeftIcon && !isTopIcon && (
        <div
          className={`flex items-center justify-center shrink-0 shadow-xs ${densityStyles.iconBox} ${colorConfig.icon} ${iconWrapperClassName}`}
        >
          <Icon className={`${densityStyles.icon} ${iconClassName}`} />
        </div>
      )}
    </div>
  );
};

export interface MetricsGridProps {
  items?: MetricItem[];
  cols?: number;
  density?: MetricCardDensity;
  variant?: MetricCardVariant;
  iconPosition?: MetricIconPosition;
  gap?: 'xs' | 'sm' | 'md' | 'lg' | string;
  className?: string;
}

export const MetricsGrid: React.FC<MetricsGridProps> = ({
  items = [],
  cols,
  density,
  variant,
  iconPosition,
  gap = 'md',
  className = '',
}) => {
  if (!items || items.length === 0) return null;

  let gridColsClass = 'grid-cols-2 @[520px]:grid-cols-2 @[960px]:grid-cols-4';
  if (variant === 'kpi') {
    if (cols === 1 || items.length === 1) gridColsClass = 'grid-cols-1';
    else if (cols === 2 || items.length === 2) gridColsClass = 'grid-cols-2';
    else if (cols === 3 || items.length === 3) gridColsClass = 'grid-cols-2 @[580px]:grid-cols-3';
    else if (cols === 6 || (!cols && items.length === 6)) gridColsClass = 'grid-cols-2 @[580px]:grid-cols-3 @[1100px]:grid-cols-6';
    else gridColsClass = 'grid-cols-2 @[580px]:grid-cols-4';
  } else {
    if (cols === 1) gridColsClass = 'grid-cols-1';
    else if (cols === 2) gridColsClass = 'grid-cols-2';
    else if (cols === 3) gridColsClass = 'grid-cols-2 @[640px]:grid-cols-2 @[960px]:grid-cols-3';
    else if (cols === 4) gridColsClass = 'grid-cols-2 @[640px]:grid-cols-2 @[960px]:grid-cols-4';
    else if (cols === 5) gridColsClass = 'grid-cols-1 @[480px]:grid-cols-2 @[720px]:grid-cols-3 @[1024px]:grid-cols-5';
    else if (cols === 6) gridColsClass = 'grid-cols-1 @[480px]:grid-cols-2 @[720px]:grid-cols-3 @[1024px]:grid-cols-6';
    else if (items.length === 6) gridColsClass = 'grid-cols-1 @[480px]:grid-cols-2 @[720px]:grid-cols-3 @[1024px]:grid-cols-6';
    else if (items.length === 5) gridColsClass = 'grid-cols-1 @[480px]:grid-cols-2 @[720px]:grid-cols-3 @[1024px]:grid-cols-5';
    else if (items.length === 3) gridColsClass = 'grid-cols-1 @[480px]:grid-cols-2 @[960px]:grid-cols-3';
    else if (items.length === 2) gridColsClass = 'grid-cols-1 @[480px]:grid-cols-2';
  }

  const gapClass = variant === 'kpi'
    ? 'gap-2 @[480px]:gap-2.5 @[1100px]:gap-3.5'
    : ({
        xs: 'gap-1.5 @sm:gap-2',
        sm: 'gap-2 @sm:gap-2.5',
        md: 'gap-2.5 @sm:gap-3.5',
        lg: 'gap-3.5 @sm:gap-5',
      }[gap as 'xs' | 'sm' | 'md' | 'lg'] || gap);

  return (
    <div className={`@container grid ${gridColsClass} ${gapClass} w-full min-w-0 ${className}`}>
      {items.map((item, idx) => (
        <MetricCard
          key={item.id || item.label || idx}
          label={item.label}
          value={item.value}
          subLabel={item.subLabel}
          badge={item.badge}
          sparkline={item.sparkline}
          footer={item.footer}
          icon={item.icon}
          iconPosition={item.iconPosition || iconPosition}
          color={item.color || 'default'}
          density={item.density || density}
          variant={item.variant || variant}
          active={item.active}
          onClick={item.onClick}
          className={item.className}
          title={item.title}
          labelClassName={item.labelClassName}
          valueClassName={item.valueClassName}
          subLabelClassName={item.subLabelClassName}
          iconClassName={item.iconClassName}
          iconWrapperClassName={item.iconWrapperClassName}
        />
      ))}
    </div>
  );
};

export default MetricsGrid;
