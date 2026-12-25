import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import CustomButton from './CustomButton';
import { CheckIcon, UndoIcon } from './Icons';

export interface FloatingActionDockProps {
  /**
   * Whether the dock is visible. Defaults to true.
   */
  visible?: boolean;
  /**
   * Primary status/title text or node (e.g. "3 unsaved changes" or "Customize Workspace Layout")
   */
  title?: React.ReactNode;
  /**
   * Secondary description text or node
   */
  subtitle?: React.ReactNode;
  /**
   * Whether to show a live pulsating indicator dot. Defaults to true.
   */
  showPulseDot?: boolean;
  /**
   * Tailwind class for pulse dot color. Defaults to accent main color.
   */
  pulseDotColor?: string;
  /**
   * Primary action handler (e.g. Save Changes / Done)
   */
  onPrimaryClick?: () => void;
  primaryLabel?: string;
  primaryIcon?: React.ComponentType<{ className?: string }>;
  isPrimaryLoading?: boolean;
  primaryLoadingText?: string;
  isPrimaryDisabled?: boolean;
  /**
   * Secondary action handler (e.g. Discard / Cancel)
   */
  onSecondaryClick?: () => void;
  secondaryLabel?: string;
  secondaryIcon?: React.ComponentType<{ className?: string }>;
  isSecondaryLoading?: boolean;
  isSecondaryDisabled?: boolean;
  /**
   * Extra action buttons or custom elements rendered before primary/secondary buttons
   */
  extraActions?: React.ReactNode;
  /**
   * Maximum width utility class. Defaults to 'max-w-xl'.
   */
  maxWidthClass?: string;
  /**
   * Positioning strategy: 'fixed' (viewport centered) or 'sticky' (page container centered).
   * Defaults to 'fixed'.
   */
  positioning?: 'fixed' | 'sticky';
  /**
   * Border radius utility class. Defaults to 'rounded-2xl'. Can use 'rounded-full' for capsule docks.
   */
  roundedClass?: string;
  /**
   * Custom additional container className
   */
  className?: string;
  /**
   * Custom inner card className
   */
  innerClassName?: string;
  /**
   * Custom children overriding default inner content
   */
  children?: React.ReactNode;
}

/**
 * FloatingActionDock
 * Enterprise reusable floating action dock (sticky or fixed bottom center pill).
 * Follows Rule 14 (borderless, soft-surface, ring-0, Apple/Linear minimalist aesthetics).
 * Used across Feature & Module Control, Workspace Customizer, Table Bulk Actions, etc.
 */
export const FloatingActionDock: React.FC<FloatingActionDockProps> = ({
  visible = true,
  title,
  subtitle,
  showPulseDot = true,
  pulseDotColor = 'bg-[var(--accent-main)]',
  onPrimaryClick,
  primaryLabel = 'Save Changes',
  primaryIcon = CheckIcon,
  isPrimaryLoading = false,
  primaryLoadingText,
  isPrimaryDisabled = false,
  onSecondaryClick,
  secondaryLabel = 'Discard',
  secondaryIcon = UndoIcon,
  isSecondaryLoading = false,
  isSecondaryDisabled = false,
  extraActions,
  maxWidthClass = 'max-w-2xl',
  positioning = 'fixed',
  roundedClass = 'rounded-[20px]',
  className = '',
  innerClassName = '',
  children,
}) => {
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (positioning !== 'sticky' || typeof document === 'undefined') {
      setPortalTarget(null);
      return;
    }
    const resolveTarget = () => {
      const scrollParent =
        document.querySelector('.workspace-scroll-container') ||
        document.querySelector('.sidebar-screen-container');
      const target = (scrollParent?.parentElement as HTMLElement) || null;
      setPortalTarget(target);
      return Boolean(target);
    };
    if (!resolveTarget()) {
      const raf = window.requestAnimationFrame(() => {
        resolveTarget();
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [positioning, visible]);

  if (!visible) return null;

  const innerContent = children ? (
    children
  ) : (
    <>
      {/* Status / Title Section */}
      <div className="flex items-center gap-3 min-w-0 flex-1">
        {showPulseDot && (
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            <span
              className={`animate-ping absolute inline-flex h-full w-full rounded-full ${pulseDotColor} opacity-60`}
            />
            <span
              className={`relative inline-flex rounded-full h-2.5 w-2.5 ${pulseDotColor}`}
            />
          </span>
        )}
        <div className="min-w-0 flex-1">
          {title && (
            <div className="text-xs @[440px]:text-sm font-bold tracking-tight theme-text-primary truncate leading-snug">
              {title}
            </div>
          )}
          {subtitle && (
            <div className="text-[11px] theme-text-secondary truncate hidden @[440px]:block mt-0.5 leading-tight opacity-85">
              {subtitle}
            </div>
          )}
        </div>
      </div>

      {/* Actions Section */}
      <div className="flex items-center gap-2 shrink-0 w-full @[520px]:w-auto justify-end flex-wrap @[520px]:flex-nowrap">
        {extraActions}

        {onSecondaryClick && (
          <CustomButton
            size="sm"
            variant="app"
            disabled={isSecondaryDisabled || isSecondaryLoading}
            loading={isSecondaryLoading}
            icon={secondaryIcon}
            onClick={onSecondaryClick}
            className="rounded-xl px-3.5 border-0 ring-0"
          >
            {secondaryLabel}
          </CustomButton>
        )}

        {onPrimaryClick && (
          <CustomButton
            size="sm"
            variant="primary"
            disabled={isPrimaryDisabled || isPrimaryLoading}
            loading={isPrimaryLoading}
            loadingText={primaryLoadingText}
            icon={primaryIcon}
            onClick={onPrimaryClick}
            className="rounded-xl px-4 border-0 ring-0 shadow-xs"
          >
            {primaryLabel}
          </CustomButton>
        )}
      </div>
    </>
  );

  const surfaceClasses = `pointer-events-auto @container px-3.5 py-2.5 sm:px-5 sm:py-3 ${roundedClass} theme-bg-surface/95 backdrop-blur-xl shadow-[0_18px_42px_-8px_rgba(15,23,42,0.18),0_4px_14px_-2px_rgba(15,23,42,0.08)] dark:shadow-[0_20px_46px_-8px_rgba(0,0,0,0.68),0_4px_16px_-2px_rgba(0,0,0,0.42)] border-0 ring-0 flex flex-col @[520px]:flex-row @[520px]:items-center justify-between gap-2.5 @[520px]:gap-4 ${innerClassName}`;

  // If container-sticky mode and portal target found, mount directly in page container
  if (portalTarget && positioning === 'sticky') {
    return createPortal(
      <div
        className={`absolute bottom-[max(1rem,env(safe-area-inset-bottom))] sm:bottom-6 inset-x-0 z-[55] flex justify-center pointer-events-none px-3 sm:px-4 animate-in fade-in slide-in-from-bottom-4 duration-200 select-none ${className}`}
      >
        <div className={`pointer-events-auto w-full ${maxWidthClass}`}>
          <div className={surfaceClasses}>
            {innerContent}
          </div>
        </div>
      </div>,
      portalTarget
    );
  }

  const positionClasses =
    positioning === 'sticky'
      ? `sticky bottom-[max(1rem,env(safe-area-inset-bottom))] sm:bottom-6 z-[55] mx-auto w-full px-3 sm:px-4 ${maxWidthClass}`
      : `fixed bottom-[max(1rem,env(safe-area-inset-bottom))] sm:bottom-6 left-1/2 -translate-x-1/2 z-[55] w-[calc(100%-1.5rem)] sm:w-[calc(100%-2rem)] ${maxWidthClass}`;

  return (
    <div
      className={`${positionClasses} pointer-events-none animate-in fade-in slide-in-from-bottom-4 duration-200 select-none ${className}`}
    >
      <div className={surfaceClasses}>
        {innerContent}
      </div>
    </div>
  );
};

export default FloatingActionDock;
