import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from '@/i18n/useTranslation';
import {
  AlertCircleIcon,
  CloudCheckIcon,
  LockClosedIcon,
  RefreshIcon,
} from './Icons';

export type AutoSaveStatus = 'saved' | 'saving' | 'unsaved' | 'error' | 'locked' | string;
export type AutoSaveBadgeVariant = 'badge' | 'text' | 'icon-only';
export type AutoSaveBadgeSize = 'sm' | 'md';

export interface AutoSaveBadgeProps {
  status?: AutoSaveStatus;
  lastSavedAt?: string | null;
  variant?: AutoSaveBadgeVariant;
  size?: AutoSaveBadgeSize;
  show?: boolean;
  visible?: boolean;
  showTimestamp?: boolean;
  autoHideSaved?: boolean;
  hideDelayMs?: number;
  idleContent?: React.ReactNode;
  className?: string;
}

const SIZE_CLASSES: Record<AutoSaveBadgeSize, string> = {
  sm: 'text-xs py-0.5 px-2.5 gap-1.5 h-6',
  md: 'text-sm py-1 px-3 gap-2 h-7',
};

const ICON_SIZES: Record<AutoSaveBadgeSize, string> = {
  sm: 'w-3.5 h-3.5 shrink-0',
  md: 'w-4 h-4 shrink-0',
};

/**
 * Universal borderless Auto-Save Status Indicator with optional auto-hide,
 * design-token soft surfaces, and full 4-language / RTL localization.
 */
export default function AutoSaveBadge({
  status = 'saved',
  lastSavedAt = null,
  variant = 'badge',
  size = 'sm',
  show = true,
  visible = true,
  showTimestamp = true,
  autoHideSaved = false,
  hideDelayMs = 2500,
  idleContent = null,
  className = '',
}: AutoSaveBadgeProps): React.ReactElement | null {
  const { t, isRTL } = useTranslation('common');
  const isEnabled = Boolean(show && visible);
  const [isSavedVisible, setIsSavedVisible] = useState<boolean>(!autoHideSaved);
  const prevStatusRef = useRef<AutoSaveStatus>(status);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!autoHideSaved) {
      setIsSavedVisible(true);
      return;
    }

    if (status === 'saved') {
      if (prevStatusRef.current === 'saving' || prevStatusRef.current === 'unsaved') {
        setIsSavedVisible(true);
        if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
        hideTimerRef.current = setTimeout(() => {
          setIsSavedVisible(false);
        }, hideDelayMs);
      }
    } else {
      setIsSavedVisible(true);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    }

    prevStatusRef.current = status;

    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, [status, autoHideSaved, hideDelayMs]);

  if (!isEnabled) {
    return (idleContent as React.ReactElement) || null;
  }

  if (autoHideSaved && status === 'saved' && !isSavedVisible) {
    return (idleContent as React.ReactElement) || null;
  }

  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.sm;
  const iconClass = ICON_SIZES[size] || ICON_SIZES.sm;
  const dir = isRTL ? 'rtl' : 'ltr';

  if (status === 'locked') {
    const label = t('locked', 'Locked');
    const hint = t('lockedHint', 'Locked / Read Only');
    if (variant === 'icon-only') {
      return (
        <span dir={dir} className={`inline-flex items-center shrink-0 theme-text-secondary ${className}`} title={hint} aria-label={hint}>
          <LockClosedIcon className={iconClass} />
        </span>
      );
    }
    if (variant === 'text') {
      return (
        <span dir={dir} className={`inline-flex items-center shrink-0 gap-1.5 text-xs theme-text-secondary ${className}`}>
          <LockClosedIcon className={`${iconClass} theme-accent`} />
          <span>{label}</span>
        </span>
      );
    }
    return (
      <span
        dir={dir}
        className={`inline-flex items-center shrink-0 font-medium rounded-full border-0 theme-bg-sub theme-text-secondary select-none shadow-2xs ${sizeClass} ${className}`}
      >
        <LockClosedIcon className={`${iconClass} theme-accent`} />
        <span>{label}</span>
      </span>
    );
  }

  if (status === 'saving') {
    const label = t('saving', 'Saving...');
    const hint = t('autoSavingHint', 'Auto-saving in background...');
    if (variant === 'icon-only') {
      return (
        <span dir={dir} className={`inline-flex items-center shrink-0 theme-accent ${className}`} title={hint} aria-label={hint}>
          <RefreshIcon className={`${iconClass} animate-spin`} />
        </span>
      );
    }
    if (variant === 'text') {
      return (
        <span dir={dir} className={`inline-flex items-center shrink-0 gap-1.5 text-xs theme-text-secondary ${className}`}>
          <RefreshIcon className={`${iconClass} animate-spin theme-accent`} />
          <span>{label}</span>
        </span>
      );
    }
    return (
      <span
        dir={dir}
        className={`inline-flex items-center shrink-0 font-medium rounded-full border-0 theme-bg-sub theme-text-secondary select-none shadow-2xs ${sizeClass} ${className}`}
      >
        <RefreshIcon className={`${iconClass} animate-spin theme-accent`} />
        <span>{label}</span>
      </span>
    );
  }

  if (status === 'error') {
    const label = t('saveFailed', 'Save failed');
    if (variant === 'icon-only') {
      return (
        <span dir={dir} className={`inline-flex items-center shrink-0 theme-danger ${className}`} title={label} aria-label={label}>
          <AlertCircleIcon className={iconClass} />
        </span>
      );
    }
    if (variant === 'text') {
      return (
        <span dir={dir} className={`inline-flex items-center shrink-0 gap-1.5 text-xs theme-danger ${className}`}>
          <AlertCircleIcon className={iconClass} />
          <span>{label}</span>
        </span>
      );
    }
    return (
      <span
        dir={dir}
        role="status"
        className={`inline-flex items-center shrink-0 font-medium rounded-full border-0 theme-bg-danger-soft theme-danger select-none shadow-2xs ${sizeClass} ${className}`}
      >
        <AlertCircleIcon className={iconClass} />
        <span>{label}</span>
      </span>
    );
  }

  if (status === 'unsaved') {
    const label = t('unsavedChanges', 'Unsaved changes');
    const hint = t('unsavedPending', 'Unsaved changes pending...');
    if (variant === 'icon-only') {
      return (
        <span dir={dir} className={`inline-flex items-center shrink-0 theme-text-secondary ${className}`} title={hint} aria-label={hint}>
          <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
        </span>
      );
    }
    if (variant === 'text') {
      return (
        <span dir={dir} className={`inline-flex items-center shrink-0 gap-1.5 text-xs theme-text-secondary ${className}`}>
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
          <span>{label}</span>
        </span>
      );
    }
    return (
      <span
        dir={dir}
        className={`inline-flex items-center shrink-0 font-medium rounded-full border-0 theme-bg-sub theme-text-secondary select-none shadow-2xs ${sizeClass} ${className}`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
        <span>{label}</span>
      </span>
    );
  }

  const shortLabel = t('autoSaved', 'Auto-saved');
  const fullLabel =
    lastSavedAt && showTimestamp
      ? t('autoSavedAt', 'Auto-saved at {{time}}', { time: lastSavedAt })
      : shortLabel;
  const hasTimestamp = Boolean(lastSavedAt && showTimestamp);

  if (variant === 'icon-only') {
    return (
      <span dir={dir} className={`inline-flex items-center shrink-0 theme-accent ${className}`} title={fullLabel} aria-label={fullLabel}>
        <CloudCheckIcon className={iconClass} />
      </span>
    );
  }

  if (variant === 'text') {
    return (
      <span
        dir={dir}
        title={fullLabel}
        className={`inline-flex items-center shrink-0 gap-1.5 text-xs theme-text-secondary whitespace-nowrap ${className}`}
      >
        <CloudCheckIcon className={`${iconClass} theme-accent`} />
        {hasTimestamp ? (
          <>
            <span className="sm:hidden">{shortLabel}</span>
            <span className="hidden sm:inline">{fullLabel}</span>
          </>
        ) : (
          <span>{shortLabel}</span>
        )}
      </span>
    );
  }

  return (
    <span
      dir={dir}
      role="status"
      title={fullLabel}
      className={`inline-flex items-center shrink-0 font-medium rounded-full border-0 theme-bg-accent-soft theme-accent select-none shadow-2xs whitespace-nowrap ${sizeClass} ${className}`}
    >
      <CloudCheckIcon className={iconClass} />
      {hasTimestamp ? (
        <>
          <span className="sm:hidden">{shortLabel}</span>
          <span className="hidden sm:inline">{fullLabel}</span>
        </>
      ) : (
        <span>{shortLabel}</span>
      )}
    </span>
  );
}
