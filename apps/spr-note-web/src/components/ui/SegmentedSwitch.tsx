import React from 'react';

export interface SegmentedSwitchOption<T extends string = string> {
  value?: T;
  id?: T;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  count?: number | string;
  disabled?: boolean;
  title?: string;
  hideIconOnMobile?: boolean;
}

export interface SegmentedSwitchProps<T extends string = string> {
  options: SegmentedSwitchOption<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
  fullWidth?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  hideIconsOnMobile?: boolean;
}

/**
 * Enterprise Reusable Segmented Switch Component
 * Modern theme-aware pill switch designed for seamless switching between view modes,
 * lenses, or sub-scopes across all devices and viewport sizes.
 */
export default function SegmentedSwitch<T extends string = string>({
  options,
  value,
  onChange,
  size = 'sm',
  className = '',
  fullWidth = false,
  disabled = false,
  ariaLabel = 'View switcher',
  hideIconsOnMobile = false,
}: SegmentedSwitchProps<T>) {
  const sizeClasses = {
    xs: {
      container: 'p-1 theme-radius-sm gap-0.5',
      button: 'py-1 px-2.5 text-[11px] gap-1 theme-radius-xs',
      icon: 'w-3 h-3',
      badge: 'text-[9px] px-1 py-0.2',
    },
    sm: {
      container: 'p-1 theme-radius-md gap-1',
      button: 'py-1.5 px-3 text-xs gap-1.5 theme-radius-sm',
      icon: 'w-3.5 h-3.5',
      badge: 'text-[10px] px-1.5 py-0.5',
    },
    md: {
      container: 'p-1 theme-radius-md gap-1',
      button: 'py-2 px-4 text-xs font-semibold gap-2 theme-radius-sm',
      icon: 'w-4 h-4',
      badge: 'text-[11px] px-2 py-0.5',
    },
  }[size];

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex items-stretch theme-bg-sub border-0 shrink-0 select-none ${sizeClasses.container} ${
        fullWidth ? 'w-full' : ''
      } ${className}`}
    >
      {options.map((opt) => {
        const optValue = (opt.value !== undefined ? opt.value : opt.id) as T;
        const isActive = value === optValue;
        const isDisabled = disabled || opt.disabled;
        const IconComponent = opt.icon;

        return (
          <button
            key={String(optValue || opt.label)}
            role="tab"
            aria-selected={isActive}
            disabled={isDisabled}
            type="button"
            title={opt.title || opt.label}
            onClick={() => !isDisabled && !isActive && onChange(optValue)}
            className={`font-bold leading-none transition-colors duration-150 cursor-pointer flex items-center justify-center self-stretch outline-none focus:outline-none border-0 shadow-none shrink-0 group ${
              sizeClasses.button
            } ${fullWidth ? 'flex-1' : ''} ${
              isDisabled
                ? 'opacity-40 cursor-not-allowed theme-text-secondary'
                : isActive
                ? 'theme-bg-accent theme-accent-text'
                : 'theme-text-secondary hover:theme-text-primary hover:bg-[color-mix(in_srgb,var(--text-primary)_6%,transparent)]'
            }`}
          >
            {IconComponent && (
              <IconComponent
                className={`${sizeClasses.icon} shrink-0 transition-opacity duration-150 ${
                  opt.hideIconOnMobile || hideIconsOnMobile ? 'hidden sm:inline-block' : ''
                } ${
                  isActive ? 'opacity-100' : 'opacity-70 group-hover:opacity-100'
                }`}
              />
            )}
            <span className="whitespace-nowrap">{opt.label}</span>
            {opt.count !== undefined && opt.count !== null && (
              <span
                className={`font-mono font-bold rounded-full transition-colors duration-150 ${sizeClasses.badge} ${
                  isActive
                    ? 'theme-bg-surface/20 theme-accent-text'
                    : 'theme-bg-surface border-0 theme-text-secondary'
                }`}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
