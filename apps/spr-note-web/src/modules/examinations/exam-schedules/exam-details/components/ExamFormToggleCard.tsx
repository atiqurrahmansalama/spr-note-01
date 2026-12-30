import React from 'react';

export interface ExamToggleSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel?: string;
  size?: 'sm' | 'md';
  disabled?: boolean;
}

/**
 * Borderless Soft-Surface Toggle Switch for Examination Form Cards.
 * Supports LTR and RTL thumb travel with theme accent tokens.
 */
export const ExamToggleSwitch: React.FC<ExamToggleSwitchProps> = ({
  checked,
  onChange,
  ariaLabel,
  size = 'md',
  disabled = false,
}) => {
  const isSm = size === 'sm';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        if (!disabled) onChange(!checked);
      }}
      className={`relative inline-flex items-center shrink-0 rounded-full border-0 ring-0 transition-colors duration-200 focus:outline-none ${
        disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
      } ${isSm ? 'h-5 w-9' : 'h-6 w-11'} ${
        checked ? 'theme-bg-accent' : 'theme-bg-elevated'
      }`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none inline-block transform rounded-full theme-bg-surface shadow-sm transition-transform duration-200 ${
          isSm
            ? `h-4 w-4 ${
                checked
                  ? 'translate-x-[18px] rtl:-translate-x-[18px]'
                  : 'translate-x-[2px] rtl:-translate-x-[2px]'
              }`
            : `h-5 w-5 ${
                checked
                  ? 'translate-x-[22px] rtl:-translate-x-[22px]'
                  : 'translate-x-[2px] rtl:-translate-x-[2px]'
              }`
        }`}
      />
    </button>
  );
};

export interface ExamFormToggleCardProps {
  title: string;
  description?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  action?: React.ReactNode;
}

/**
 * Reusable borderless toggle row card for enabling/disabling examination policy features.
 */
export const ExamFormToggleCard: React.FC<ExamFormToggleCardProps> = ({
  title,
  description,
  checked,
  onChange,
  action,
}) => {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onChange(!checked)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onChange(!checked);
        }
      }}
      className={`p-3.5 rounded-2xl border-0 ring-0 flex items-center justify-between gap-3 cursor-pointer transition-colors select-none ${
        checked
          ? 'bg-[var(--accent-main)]/12 dark:bg-[var(--accent-main)]/20'
          : 'theme-bg-surface hover:theme-bg-elevated/40 shadow-2xs'
      }`}
    >
      <div className="space-y-0.5 min-w-0 flex-1 text-start">
        <span className="text-xs font-bold theme-text-primary block">{title}</span>
        {description && (
          <span className="text-[11px] theme-text-secondary block leading-relaxed">
            {description}
          </span>
        )}
      </div>

      <div
        className="flex items-center gap-2.5 shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        {action}
        <ExamToggleSwitch checked={checked} onChange={onChange} ariaLabel={title} />
      </div>
    </div>
  );
};
