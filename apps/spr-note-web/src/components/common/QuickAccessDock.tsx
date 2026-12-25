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

  // Monitor scroll position across primary scroll containers (.sidebar-screen-container, main, window)
  useEffect(() => {
    const checkScroll = (target?: EventTarget | null) => {
      if (target && target instanceof HTMLElement) {
        if (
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
      className={`fixed end-0 bottom-8 z-50 select-none flex items-center ${className}`}
    >
      {/* Collapsed Minimal Edge Handle (no arrow, compact radius, subtle light border) */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="flex items-center justify-center w-3 hover:w-4 h-12 rounded-s-lg rounded-e-none theme-bg-surface/90 backdrop-blur-md border border-e-0 border-black/12 dark:border-white/15 ring-0 shadow-sm opacity-65 hover:opacity-100 transition-all duration-200 cursor-pointer focus:outline-hidden"
          title={t('quickDockOpenTitle', 'Open Quick Access & Tools')}
          aria-label={t('quickDockOpenTitle', 'Open Quick Access & Tools')}
        >
          <span className="w-0.5 h-5 rounded-full bg-current theme-text-secondary opacity-50" />
        </button>
      )}

      {/* Expanded Flush Horizontal Bar (aligned directly with collapsed edge handle) */}
      {isOpen && (
        <div className="h-12 ps-2 pe-1.5 rounded-s-xl rounded-e-none theme-bg-surface/95 backdrop-blur-md border border-e-0 border-black/10 dark:border-white/15 ring-0 shadow-xl animate-fade-in flex items-center gap-1">
          {/* Dynamic Scroll-to-Top Switch (Visible ONLY when scrolled down; auto-closes dock) */}
          {showScrollTop && (
            <>
              <button
                type="button"
                onClick={handleScrollToTop}
                title={t('quickDockScrollToTop', 'Scroll to top')}
                aria-label={t('quickDockScrollToTop', 'Scroll to top')}
                className="h-8 px-2.5 rounded-lg flex items-center gap-1 theme-bg-accent theme-accent-text hover:opacity-90 transition-all cursor-pointer border-0 shadow-xs text-[11px] font-bold"
              >
                <ChevronUpIcon className="w-3.5 h-3.5" />
                <span>{t('quickDockTop', 'Top')}</span>
              </button>
              <div className="w-px h-4 theme-bg-elevated mx-0.5" />
            </>
          )}

          {/* Undo Action */}
          <button
            type="button"
            disabled={!canUndo}
            onClick={undo}
            title={
              canUndo
                ? undoTitle
                  ? t('quickDockUndoNamed', 'Undo: {title}', { title: undoTitle })
                  : t('quickDockUndo', 'Undo')
                : t('quickDockNothingToUndo', 'Nothing to undo')
            }
            aria-label={t('quickDockUndo', 'Undo')}
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all border-0 ${
              canUndo
                ? 'theme-bg-app hover:theme-bg-elevated theme-text-primary cursor-pointer'
                : 'opacity-30 theme-text-secondary cursor-default'
            }`}
          >
            <UndoIcon className="w-3.5 h-3.5" />
          </button>

          {/* Redo Action */}
          <button
            type="button"
            disabled={!canRedo}
            onClick={redo}
            title={
              canRedo
                ? redoTitle
                  ? t('quickDockRedoNamed', 'Redo: {title}', { title: redoTitle })
                  : t('quickDockRedo', 'Redo')
                : t('quickDockNothingToRedo', 'Nothing to redo')
            }
            aria-label={t('quickDockRedo', 'Redo')}
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all border-0 ${
              canRedo
                ? 'theme-bg-app hover:theme-bg-elevated theme-text-primary cursor-pointer'
                : 'opacity-30 theme-text-secondary cursor-default'
            }`}
          >
            <RedoIcon className="w-3.5 h-3.5" />
          </button>

          <div className="w-px h-4 theme-bg-elevated mx-0.5" />

          {/* Pin Current Page */}
          {!isDashboard ? (
            <button
              type="button"
              onClick={handleTogglePinCurrentPage}
              title={
                isCurrentPinned
                  ? t('quickDockUnpinTooltip', 'Unpin page from Quick Access')
                  : t('quickDockPinTooltip', 'Pin page to Quick Access')
              }
              className={`h-8 px-3 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 transition-all cursor-pointer border-0 whitespace-nowrap ${
                isCurrentPinned
                  ? 'theme-bg-accent-soft theme-accent hover:opacity-90'
                  : 'theme-bg-app hover:theme-bg-elevated theme-text-primary'
              }`}
            >
              {isCurrentPinned ? (
                <>
                  <PinSolidIcon className="w-3.5 h-3.5 theme-accent" />
                  <span className="font-bold">{t('quickDockPinned', 'Pinned')}</span>
                </>
              ) : (
                <>
                  <PinIcon className="w-3.5 h-3.5 theme-text-secondary" />
                  <span>{t('quickDockPinPage', 'Pin Page')}</span>
                </>
              )}
            </button>
          ) : (
            <span className="text-[10px] theme-text-secondary px-2 italic select-none whitespace-nowrap">
              {t('dashboard', 'Dashboard')}
            </span>
          )}

          <div className="w-px h-4 theme-bg-elevated mx-0.5" />

          {/* Collapse Button */}
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            title={t('quickDockCollapseTitle', 'Collapse Quick Tools')}
            aria-label={t('quickDockCollapseTitle', 'Collapse Quick Tools')}
            className="w-7 h-8 rounded-lg flex items-center justify-center theme-text-secondary hover:theme-text-primary hover:theme-bg-app transition-colors cursor-pointer border-0"
          >
            <ChevronRightIcon className="w-3.5 h-3.5 rtl:rotate-180" />
          </button>
        </div>
      )}
    </aside>
  );
};

export default QuickAccessDock;
