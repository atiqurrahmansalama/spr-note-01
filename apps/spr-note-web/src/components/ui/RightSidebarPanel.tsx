import React, { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { CloseIcon } from './Icons';
import PanelResizer from './PanelResizer';
import IconButton from './IconButton';
import NavigationBackButton from './NavigationBackButton';
import { resolveRouteMeta } from '../layout/routeMeta';
import { useTranslation } from '@/i18n';

/**
 * Standard Width Presets for Right Sidebar Drawer (in pixels)
 * - sm (Small): 440px -> Quick filters, lightweight forms, confirmation screens
 * - md (Medium): 580px -> Standard forms, event/schedule creation, entity profiles
 * - lg (Big / Large): 760px -> Multi-column forms, detailed logs, complex matrices
 * - xl (Extra Large / Full): 960px -> Wide matrices, deep analytics
 */
export const RIGHT_SIDEBAR_SIZES: Record<string, number> = {
  sm: 440,
  small: 440,
  md: 580,
  medium: 580,
  lg: 760,
  big: 760,
  large: 760,
  xl: 960,
};

/**
 * Resolves a size string or numeric width to a pixel value
 */
export function resolveSidebarWidth(sizeOrWidth?: string | number): number {
  if (typeof sizeOrWidth === 'number' && sizeOrWidth > 0) return sizeOrWidth;
  if (typeof sizeOrWidth === 'string') {
    const key = sizeOrWidth.toLowerCase();
    if (RIGHT_SIDEBAR_SIZES[key]) {
      return RIGHT_SIDEBAR_SIZES[key];
    }
    const parsed = parseInt(sizeOrWidth, 10);
    if (!isNaN(parsed) && parsed > 0) return parsed;
  }
  return RIGHT_SIDEBAR_SIZES.md;
}

export interface RightSidebarPanelProps {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  category?: string;
  icon?: React.ComponentType<{ className?: string }>;
  size?: 'sm' | 'small' | 'md' | 'medium' | 'lg' | 'big' | 'large' | 'xl' | string;
  width?: string | number;
  isResizing?: boolean;
  onStartResize?: (e: React.MouseEvent) => void;
  onResetResize?: () => void;
  onClose?: () => void;
  onBack?: () => void;
  showCloseButton?: boolean;
  headerRight?: React.ReactNode;
  footer?: React.ReactNode;
  formId?: string;
  onSave?: () => void;
  onCancel?: () => void;
  saveLabel?: string;
  cancelLabel?: string;
  isSubmitting?: boolean;
  isSaveDisabled?: boolean;
  children?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}

/**
 * Reusable RightSidebarPanel Component
 * Handles the complete right sidebar drawer with responsive header,
 * clean back button, swipe-to-back mobile gesture, and scrollable body.
 */
export default function RightSidebarPanel({
  title,
  subtitle,
  category,
  icon: Icon,
  size = 'md',
  width,
  isResizing = false,
  onStartResize,
  onResetResize,
  onClose,
  onBack,
  showCloseButton = true,
  headerRight,
  footer,
  formId,
  onSave,
  onCancel,
  saveLabel = 'SAVE',
  cancelLabel = 'Cancel',
  isSubmitting = false,
  isSaveDisabled = false,
  children,
  className = '',
  bodyClassName = '',
}: RightSidebarPanelProps) {
  const location = useLocation();
  const { t } = useTranslation('navigation');
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const touchStartTimeRef = useRef<number | null>(null);

  // Resolve active parent route title reactively for the drawer's NavigationBackButton history menu
  const parentRouteMeta = resolveRouteMeta(location.pathname, location.search);
  const rawParentTitle = parentRouteMeta?.title || 'Parent View';
  const parentRouteTitle = t(`routeLabels.${rawParentTitle}`, rawParentTitle === 'Parent View' ? t('drawerParentView', 'Parent View') : rawParentTitle);
  const localizedTitle =
    typeof title === 'string'
      ? t(`routeLabels.${title.trim()}`, title)
      : title;

  // ESC key listener to close drawer
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onClose) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Mobile Swipe-to-Back touch gesture handling (Swipe Left-to-Right to dismiss / go back)
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches && e.touches.length === 1) {
      const touch = e.touches[0];
      touchStartXRef.current = touch.clientX;
      touchStartYRef.current = touch.clientY;
      touchStartTimeRef.current = Date.now();
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || touchStartYRef.current === null) return;
    if (e.changedTouches && e.changedTouches.length === 1) {
      const touch = e.changedTouches[0];
      const deltaX = touch.clientX - touchStartXRef.current;
      const deltaY = touch.clientY - touchStartYRef.current;
      const deltaTime = Date.now() - (touchStartTimeRef.current || 0);

      // Check if horizontal movement to the right is dominant
      const isDominantHorizontal = Math.abs(deltaX) > Math.abs(deltaY) * 1.25;
      const isSufficientSwipe = deltaX > 70;
      const isFastFlick = deltaX > 40 && deltaTime < 280;

      if (isDominantHorizontal && (isSufficientSwipe || isFastFlick)) {
        if (onBack) {
          onBack();
        } else if (onClose) {
          onClose();
        }
      }
    }

    touchStartXRef.current = null;
    touchStartYRef.current = null;
    touchStartTimeRef.current = null;
  };

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      style={{
        fontFamily: 'var(--font-active, var(--font-sans, inherit))',
        ...(width ? { width: typeof width === 'number' ? `${width}px` : width } : {}),
      }}
      className={`w-full h-full flex flex-col theme-bg-app text-left overflow-visible relative shrink-0 @container max-w-full shadow-[0_-8px_24px_-6px_rgba(15,23,42,0.12),-8px_0_24px_-12px_rgba(15,23,42,0.10)] dark:shadow-[0_-10px_28px_-6px_rgba(0,0,0,0.55),-10px_0_28px_-12px_rgba(0,0,0,0.45)] z-30 ${className}`}
      role="region"
      aria-label={typeof localizedTitle === 'string' ? localizedTitle : t('drawerRegionLabel', 'Right Sidebar Panel')}
    >
      {/* Universal Left Drag Resizer Handle */}
      {onStartResize && (
        <PanelResizer
          onStartResize={onStartResize}
          onResetResize={onResetResize}
          isResizing={isResizing}
          position="left"
        />
      )}

      {/* ─── Top Header Bar (Subtle elevation clearly separating from project header) ─── */}
      <div className="theme-bg-surface border-0 px-3 @sm:px-5 py-2 @sm:py-2.5 flex items-center justify-between shrink-0 gap-2 h-[48px] @sm:h-[52px] relative z-10 shadow-[inset_0_1px_0_rgba(15,23,42,0.06),0_4px_14px_-4px_rgba(15,23,42,0.10)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_6px_18px_-4px_rgba(0,0,0,0.45)]">
        {/* Left: Clean Icon Back Button (with Long-Press History Menu) + Current Title only */}
        <div className="flex items-center gap-2 @sm:gap-2.5 min-w-0 flex-1">
          {/* Back Button with Long-Press history support */}
          {(onBack || onClose) && (
            <NavigationBackButton
              onBack={onBack}
              onClose={onClose}
              parentTitle={parentRouteTitle}
            />
          )}

          {Icon && (
            <div className="w-7 h-7 rounded-xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0 border-0 shadow-2xs">
              <Icon className="w-3.5 h-3.5" />
            </div>
          )}

          {/* Current Page Name Only (No category, No subtitle) */}
          <div className="flex items-center gap-1.5 min-w-0 truncate">
            <span className="text-xs @sm:text-sm font-bold theme-text-primary truncate">
              {localizedTitle}
            </span>
          </div>
        </div>

        {/* Right: Custom Header Actions + Close Button */}
        <div className="flex items-center gap-1.5 shrink-0">
          {headerRight}

          {/* Close Button */}
          {onClose && showCloseButton && (
            <IconButton
              icon={CloseIcon}
              size="sm"
              variant="sub"
              onClick={() => onClose && onClose()}
              ariaLabel={t('drawerClosePanel', 'Close Panel')}
              title={t('drawerClosePanelShortcut', 'Close Panel (Esc)')}
              className="hover:!text-rose-400 dark:hover:!text-rose-400/90 hover:!border-rose-400/20 hover:!bg-rose-500/[0.08] active:!bg-rose-500/[0.14]"
            />
          )}
        </div>
      </div>

      {/* ─── Main Scrollable Body ───────────────────────────────────── */}
      <div
        className={`right-drawer-body sidebar-screen-container flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 @md:p-5 custom-scrollbar ${bodyClassName}`}
      >
        <div className="w-full max-w-full min-w-0 min-h-full flex flex-col animate-fade-in">
          <div className="w-full flex-1 flex flex-col min-w-0">
            {children}
          </div>
          {/* Guaranteed bottom breathing space in both short and tall scrollable drawers */}
          <div className="h-12 sm:h-16 shrink-0" aria-hidden="true" />
        </div>
      </div>

      {/* ─── Sticky Footer ────────────────────────────────────────── */}
      {(footer || onSave || formId) && (
        <div className="theme-bg-surface border-0 shadow-[0_-4px_14px_-6px_rgba(15,23,42,0.08)] dark:shadow-[0_-6px_18px_-6px_rgba(0,0,0,0.38)] p-3.5 sm:p-4 pb-6 sm:pb-8 shrink-0">
          {footer ? (
            footer
          ) : (
            <div className="flex items-center justify-end gap-2">
              {onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  className="px-4 py-2 text-xs font-semibold rounded-xl border-0 theme-bg-app theme-text-secondary hover:theme-text-primary hover:theme-bg-elevated/50 transition-colors cursor-pointer"
                >
                  {cancelLabel === 'Cancel' ? t('drawerCancel', 'Cancel') : cancelLabel}
                </button>
              )}
              <button
                type={formId ? 'submit' : 'button'}
                form={formId}
                onClick={!formId ? onSave : undefined}
                disabled={isSaveDisabled || isSubmitting}
                className="px-4 py-2 text-xs font-bold rounded-xl theme-bg-accent text-white hover:opacity-90 disabled:opacity-50 transition-all shadow-xs cursor-pointer disabled:cursor-not-allowed flex items-center gap-1.5"
              >
                {isSubmitting ? t('drawerSaving', 'Saving...') : (saveLabel === 'SAVE' ? t('drawerSave', 'SAVE') : saveLabel)}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
