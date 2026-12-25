import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import {
  PinIcon,
  PinSolidIcon,
  UndoIcon,
  RedoIcon,
  ChevronRightIcon,
  ChevronUpIcon,
} from '../ui/Icons';
import IconButton from '../ui/IconButton';
import CustomButton from '../ui/CustomButton';
import { useUndoRedo } from '../../context/useUndoRedo';
import { useTenant } from '../../context/TenantContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useTranslation } from '../../i18n';
import {
  quickDeskStore,
  QUICK_DESK_UPDATE_EVENT,
} from '../../modules/dashboard/components/widgets/executive-kpi/quickDeskStore';
import { resolveRouteMeta } from '../layout/routeMeta';

export interface QuickAccessDockProps {
  className?: string;
}

const SCROLL_SHOW_THRESHOLD = 180;

function findActiveScrollContainer(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const candidates = [
    document.querySelector('.workspace-scroll-container') as HTMLElement | null,
    document.querySelector('.sidebar-screen-container') as HTMLElement | null,
    document.querySelector('main') as HTMLElement | null,
  ];
  for (const el of candidates) {
    if (el && el.scrollHeight > el.clientHeight + 20) {
      return el;
    }
  }
  return null;
}

/**
 * Enterprise Screen-Edge Floating Quick Access & Tools
 * -----------------------------------------------------
 * Collapsed state: Ultra-sleek minimal edge tab tucked cleanly at the bottom-right.
 * Expanded state: Opens inline along the same horizontal bar with Undo, Redo,
 * Pin/Unpin Page, and a dynamic Scroll-to-Top button (only visible when scrolled down).
 */
export const QuickAccessDock: React.FC<QuickAccessDockProps> = ({ className = '' }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const activeScrollTargetRef = useRef<HTMLElement | Window | null>(null);
  const location = useLocation();
  const { activeTenantId } = useTenant();
  const { user } = useAuth();
  const { showToast } = useToast();
  const { canUndo, canRedo, undoTitle, redoTitle, undo, redo } = useUndoRedo();
  const { t } = useTranslation('navigation');

  const dockRef = useRef<HTMLDivElement>(null);
  const userId = user?.id ? String(user.id) : undefined;

  const routeMeta = useMemo(() => {
    return resolveRouteMeta(location.pathname, location.search);
  }, [location.pathname, location.search]);

  const [isCurrentPinned, setIsCurrentPinned] = useState(() => {
    return quickDeskStore.isPagePinned(activeTenantId, location.pathname, userId);
  });

  useEffect(() => {
    const handleSync = () => {
      setIsCurrentPinned(quickDeskStore.isPagePinned(activeTenantId, location.pathname, userId));
    };
    handleSync();
    window.addEventListener(QUICK_DESK_UPDATE_EVENT, handleSync);
    return () => window.removeEventListener(QUICK_DESK_UPDATE_EVENT, handleSync);
  }, [activeTenantId, userId, location.pathname]);

  // Monitor scroll position across primary scroll containers (.workspace-scroll-container, .sidebar-screen-container, main, window)
  useEffect(() => {
    const checkScroll = (target?: EventTarget | null) => {
      if (target && target instanceof HTMLElement) {
        if (
          target.classList.contains('workspace-scroll-container') ||
          target.classList.contains('sidebar-screen-container') ||
          target.tagName === 'MAIN' ||
          (target.scrollHeight > target.clientHeight + 200 && target.scrollTop > 0)
        ) {
          activeScrollTargetRef.current = target;
          setShowScrollTop(target.scrollTop > SCROLL_SHOW_THRESHOLD);
          return;
        }
      }
      const primary = findActiveScrollContainer();
      if (primary) {
        activeScrollTargetRef.current = primary;
        setShowScrollTop(primary.scrollTop > SCROLL_SHOW_THRESHOLD);
        return;
      }
      activeScrollTargetRef.current = window;
      setShowScrollTop(window.scrollY > SCROLL_SHOW_THRESHOLD);
    };

    const handleScroll = (ev: Event) => checkScroll(ev.target);
    checkScroll();
    window.addEventListener('scroll', handleScroll, { capture: true, passive: true });
    return () => window.removeEventListener('scroll', handleScroll, { capture: true });
  }, [location.pathname]);

  const handleScrollToTop = useCallback(() => {
    const target = activeScrollTargetRef.current || findActiveScrollContainer() || window;
    if (target instanceof HTMLElement) {
      target.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    setShowScrollTop(false);
    setIsOpen(false);
  }, []);

  // Close panel on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  // Automatically record visited page in recents
  useEffect(() => {
    const isDashboardRoute =
      Boolean(routeMeta?.isDashboard) ||
      location.pathname === '/' ||
      location.pathname.startsWith('/dashboard');
    if (location.pathname && routeMeta && !routeMeta.isDashboard && !isDashboardRoute) {
      quickDeskStore.recordVisitedPage(
        activeTenantId,
        {
          path: location.pathname,
          title: routeMeta.title,
          category: routeMeta.category,
          subCategory: routeMeta.subCategory,
        },
        userId
      );
    }
  }, [location.pathname, routeMeta, activeTenantId, userId]);

  const handleTogglePinCurrentPage = () => {
    const localizedTitle = t(`routeLabels.${routeMeta.title}`, routeMeta.title);
    if (isCurrentPinned) {
      quickDeskStore.removePinnedPage(activeTenantId, location.pathname, userId);
      showToast(
        t('quickDockUnpinnedToast', 'Removed "{title}" from Quick Access', { title: localizedTitle }),
        'info'
      );
    } else {
      quickDeskStore.addPinnedPage(
        activeTenantId,
        {
          path: location.pathname,
          title: routeMeta.title,
          category: routeMeta.category,
          subCategory: routeMeta.subCategory,
          color: 'accent',
        },
        userId
      );
      showToast(
        t('quickDockPinnedToast', 'Pinned "{title}" to Quick Access', { title: localizedTitle }),
        'success'
      );
    }
  };

  const isDashboard =
    Boolean(routeMeta?.isDashboard) ||
    location.pathname === '/' ||
    location.pathname.startsWith('/dashboard');

  return (
    <aside
      ref={dockRef}
      role="region"
      aria-label={t('quickDockRegionLabel', 'Quick Access and History Tool')}
      className={`fixed end-0 bottom-[max(2rem,env(safe-area-inset-bottom))] z-50 select-none flex items-center ${className}`}
    >
      {/* Collapsed State: Auto-reveal ONLY the Scroll-to-Top button when scrolled down */}
      {!isOpen && showScrollTop && (
        <div className="me-3 animate-in fade-in slide-in-from-right-3 duration-200">
          <IconButton
            icon={ChevronUpIcon}
            variant="card"
            size="md"
            shape="circle"
            onClick={handleScrollToTop}
            title={t('quickDockScrollToTop', 'Scroll to top')}
            ariaLabel={t('quickDockScrollToTop', 'Scroll to top')}
            className="border-0 ring-0 theme-bg-surface/95 backdrop-blur-xl theme-text-primary hover:theme-bg-accent hover:theme-accent-text shadow-[0_8px_24px_-6px_rgba(15,23,42,0.22)] dark:shadow-[0_10px_28px_-6px_rgba(0,0,0,0.65)]"
          />
        </div>
      )}

      {/* Collapsed Minimal Borderless Edge Handle (shown only when near top) */}
      {!isOpen && !showScrollTop && (
        <CustomButton
          variant="card"
          size="xs"
          onClick={() => setIsOpen(true)}
          className="!p-0 !gap-0 flex items-center justify-center w-3.5 hover:w-4.5 h-12 !rounded-s-xl !rounded-e-none theme-bg-surface/90 backdrop-blur-md border-0 ring-0 shadow-[0_4px_14px_-2px_rgba(15,23,42,0.16)] dark:shadow-[0_6px_18px_-2px_rgba(0,0,0,0.55)] opacity-75 hover:opacity-100 transition-all duration-200"
          title={t('quickDockOpenTitle', 'Open Quick Access & Tools')}
          aria-label={t('quickDockOpenTitle', 'Open Quick Access & Tools')}
        >
          <span className="block w-0.5 h-5 rounded-full bg-current theme-text-secondary opacity-60" />
        </CustomButton>
      )}

      {/* Expanded Borderless Soft-Surface Horizontal Bar */}
      {isOpen && (
        <div className="h-12 ps-2 pe-1.5 rounded-s-2xl rounded-e-none theme-bg-surface/95 backdrop-blur-xl border-0 ring-0 shadow-[0_14px_34px_-8px_rgba(15,23,42,0.22)] dark:shadow-[0_16px_38px_-8px_rgba(0,0,0,0.68)] animate-in fade-in slide-in-from-right-3 duration-200 flex items-center gap-1.5">
          {/* Dynamic Scroll-to-Top Action (Visible ONLY when scrolled down; auto-closes dock) */}
          {showScrollTop && (
            <>
              <CustomButton
                variant="primary"
                size="xs"
                icon={ChevronUpIcon}
                onClick={handleScrollToTop}
                title={t('quickDockScrollToTop', 'Scroll to top')}
                aria-label={t('quickDockScrollToTop', 'Scroll to top')}
                className="h-8 px-2.5 rounded-xl border-0 ring-0 shadow-xs"
              >
                {t('quickDockTop', 'Top')}
              </CustomButton>
              <div className="w-px h-4 theme-bg-elevated mx-0.5 opacity-60" />
            </>
          )}

          {/* Undo Action */}
          <IconButton
            icon={UndoIcon}
            variant="app"
            size="sm"
            shape="circle"
            disabled={!canUndo}
            onClick={undo}
            title={
              canUndo
                ? undoTitle
                  ? t('quickDockUndoNamed', 'Undo: {title}', { title: undoTitle })
                  : t('quickDockUndo', 'Undo')
                : t('quickDockNothingToUndo', 'Nothing to undo')
            }
            ariaLabel={t('quickDockUndo', 'Undo')}
            className="border-0 ring-0"
          />

          {/* Redo Action */}
          <IconButton
            icon={RedoIcon}
            variant="app"
            size="sm"
            shape="circle"
            disabled={!canRedo}
            onClick={redo}
            title={
              canRedo
                ? redoTitle
                  ? t('quickDockRedoNamed', 'Redo: {title}', { title: redoTitle })
                  : t('quickDockRedo', 'Redo')
                : t('quickDockNothingToRedo', 'Nothing to redo')
            }
            ariaLabel={t('quickDockRedo', 'Redo')}
            className="border-0 ring-0"
          />

          <div className="w-px h-4 theme-bg-elevated mx-0.5 opacity-60" />

          {/* Pin Current Page */}
          {!isDashboard ? (
            <CustomButton
              variant={isCurrentPinned ? 'soft' : 'app'}
              size="xs"
              icon={isCurrentPinned ? PinSolidIcon : PinIcon}
              onClick={handleTogglePinCurrentPage}
              title={
                isCurrentPinned
                  ? t('quickDockUnpinTooltip', 'Unpin page from Quick Access')
                  : t('quickDockPinTooltip', 'Pin page to Quick Access')
              }
              className="h-8 px-3 rounded-xl border-0 ring-0 whitespace-nowrap"
            >
              {isCurrentPinned ? t('quickDockPinned', 'Pinned') : t('quickDockPinPage', 'Pin Page')}
            </CustomButton>
          ) : (
            <span className="text-[10px] theme-text-secondary px-2 italic select-none whitespace-nowrap">
              {t('dashboard', 'Dashboard')}
            </span>
          )}

          <div className="w-px h-4 theme-bg-elevated mx-0.5 opacity-60" />

          {/* Collapse Button */}
          <IconButton
            icon={<ChevronRightIcon className="w-3.5 h-3.5 rtl:rotate-180" />}
            variant="ghost"
            size="sm"
            shape="circle"
            onClick={() => setIsOpen(false)}
            title={t('quickDockCollapseTitle', 'Collapse Quick Tools')}
            ariaLabel={t('quickDockCollapseTitle', 'Collapse Quick Tools')}
            className="border-0 ring-0"
          />
        </div>
      )}
    </aside>
  );
};

export default QuickAccessDock;
