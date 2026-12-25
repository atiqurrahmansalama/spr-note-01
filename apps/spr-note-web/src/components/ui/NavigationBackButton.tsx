import React, { useMemo, useRef, useState, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  ArrowLeftIcon,
  HistoryIcon,
  DashboardIcon,
  BookOpenIcon,
  SessionsIcon,
  AcademicCapIcon,
  BanknotesIcon,
  TeacherIcon,
  StudentIcon,
  BuildingOfficeIcon,
  DepartmentIcon,
  HomeIcon,
  BellIcon,
  SettingsIcon,
  PrinterIcon,
  ShortcutsIcon,
  AppGuideIcon,
  InfoIcon,
} from './Icons';

/**
 * Resolves a distinct project module icon for Navigation History entries
 * based on canonical route path and category.
 */
function resolveHistoryModuleIcon(
  path: string,
  category?: string
): React.ComponentType<{ className?: string }> {
  const p = String(path || '').toLowerCase();
  const c = String(category || '').toLowerCase();

  if (p === '/' || p.startsWith('/dashboard') || c.includes('dashboard')) return DashboardIcon;
  if (p.includes('progress') || p.includes('studies') || p.includes('lesson') || p.includes('recitation') || p.includes('homework') || c.includes('daily classroom')) return BookOpenIcon;
  if (p.includes('exam') || p.includes('mark') || p.includes('tabulation') || p.includes('transcript') || p.includes('admit') || p.includes('seat-plan') || p.includes('grading') || c.includes('examination')) return AcademicCapIcon;
  if (p.includes('finance') || p.includes('billing') || p.includes('payroll') || p.includes('ledger') || c.includes('finance')) return BanknotesIcon;
  if (p.includes('staff') || p.includes('teacher') || c.includes('staff')) return TeacherIcon;
  if (p.includes('admission') || p.includes('student') || c.includes('student')) return StudentIcon;
  if (p.includes('campus') || p.includes('branch') || p.includes('institution') || p.includes('academic-year') || p.includes('calendar') || c.includes('institution')) return BuildingOfficeIcon;
  if (p.includes('residential') || p.includes('dormitory') || c.includes('residential') || c.includes('hostel')) return HomeIcon;
  if (p.includes('classes') || p.includes('department') || p.includes('section') || p.includes('group') || p.includes('period') || c.includes('academic')) return DepartmentIcon;
  if (p.includes('print') || c.includes('doclab')) return PrinterIcon;
  if (p.includes('notification') || p.includes('announcement') || p.includes('approval') || p.includes('helpdesk') || p.includes('communication') || p.includes('bug') || c.includes('helpdesk')) return BellIcon;
  if (p.includes('shortcut')) return ShortcutsIcon;
  if (p.includes('guide')) return AppGuideIcon;
  if (p.includes('about')) return InfoIcon;
  if (p.includes('setting') || p.includes('preference') || p.includes('appearance') || p.includes('language') || p.includes('role') || p.includes('user-management') || p.includes('section-control') || p.includes('backup') || p.includes('trash') || c.includes('setting') || c.includes('app management')) return SettingsIcon;
  return SessionsIcon;
}
import IconButton, { IconButtonSize, IconButtonVariant } from './IconButton';
import ActionMenu, { ActionMenuHeader, ActionMenuItem } from './ActionMenu';
import { useRightSidebar } from '../../context/RightSidebarContext';
import {
  getRouteHistoryStack,
  getRouteHistoryScreenKey,
} from '../../utils/navigationHistory';
import { resolveRouteMeta } from '../layout/routeMeta';
import { useTranslation } from '@/i18n';

export interface NavigationHistoryCustomItem {
  title: string;
  subtitle?: string;
  icon?: React.ComponentType<{ className?: string }>;
  onClick: () => void;
  isAccent?: boolean;
  dividerAbove?: boolean;
}

export interface NavigationBackButtonProps {
  /**
   * Primary back action triggered on click/tap.
   * If omitted:
   * - If a right sidebar/drawer is open, dismisses it first.
   * - Otherwise navigates back via React Router navigate(-1) with fallback to /dashboard.
   */
  onBack?: () => void;

  /**
   * Optional close action for drawer panels.
   */
  onClose?: () => void;

  /**
   * Current view / parent route title to display in drawer context.
   */
  parentTitle?: string;

  /**
   * Optional custom history items (used by multi-step views).
   * If omitted or empty, automatically resolves recent history from the session stack.
   */
  customHistoryItems?: NavigationHistoryCustomItem[];

  /**
   * Tooltip / Title for the button.
   */
  title?: string;

  /**
   * Aria label for accessibility.
   */
  ariaLabel?: string;

  /**
   * IconButton size. Default: 'sm'
   */
  size?: IconButtonSize;

  /**
   * IconButton variant. Default: 'ghost'
   */
  variant?: IconButtonVariant;

  /**
   * Additional className for the wrapper container.
   */
  className?: string;

  /**
   * Menu popover placement. Default: 'bottom-left'
   */
  menuPlacement?: 'bottom-left' | 'bottom-right';
}

/**
 * Enterprise Navigation Back Button with Long-Press History Mechanism
 * =====================================================================
 * Reusable across Main Page Views (SidebarScreenBlockView) and Right Sidebar Drawers (RightSidebarPanel).
 *
 * Features:
 * - Single Short Click/Tap: Standard back navigation or custom onBack/onClose handler.
 * - Press & Hold (Long-press >= 380ms) or Right-Click (onContextMenu): Opens History Menu.
 * - Reuses the project's ActionMenu portal with single-line items (zero sub-lines).
 * - Deduplicates session history entries by canonical screen identity.
 * - Desktop Mouse & Mobile Touch compatible.
 */
export const NavigationBackButton: React.FC<NavigationBackButtonProps> = ({
  onBack,
  onClose,
  parentTitle,
  customHistoryItems,
  title = 'Back (Press & hold for history)',
  ariaLabel = 'Back to previous page',
  size = 'sm',
  variant = 'ghost',
  className = '',
  menuPlacement = 'bottom-left',
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation('navigation');
  const { isRightSidebarOpen, closeRightSidebar } = useRightSidebar();
  const resolvedTitle =
    title === 'Back (Press & hold for history)'
      ? t('topNavBackTooltip', 'Go back to previous page (Press & hold for history)')
      : title;
  const resolvedAriaLabel =
    ariaLabel === 'Back to previous page'
      ? t('topNavBackAria', 'Go back to previous page')
      : ariaLabel;

  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isLongPressRef = useRef(false);

  // Start long-press timer
  const startPressTimer = useCallback(() => {
    isLongPressRef.current = false;
    longPressTimerRef.current = setTimeout(() => {
      isLongPressRef.current = true;
      setIsHistoryOpen(true);
    }, 380);
  }, []);

  // Cancel long-press timer
  const cancelPressTimer = useCallback(() => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  // Primary short click handler
  const handleButtonClick = useCallback(() => {
    if (isLongPressRef.current) {
      isLongPressRef.current = false;
      return;
    }

    if (onBack) {
      onBack();
    } else if (isRightSidebarOpen) {
      closeRightSidebar();
    } else if (onClose) {
      onClose();
    } else if (typeof window !== 'undefined' && window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/dashboard');
    }
  }, [onBack, isRightSidebarOpen, closeRightSidebar, onClose, navigate]);

  // Desktop right-click context menu opens history directly
  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsHistoryOpen(true);
  }, []);

  // Navigate to a historical route cleanly, dismissing any open right drawer without popstate race
  const navigateToHistoryPath = useCallback(
    (targetPath: string) => {
      if (isRightSidebarOpen) {
        closeRightSidebar(true);
      } else if (onClose) {
        onClose();
      }
      navigate(targetPath);
    },
    [isRightSidebarOpen, closeRightSidebar, onClose, navigate]
  );

  // Build single-line ActionMenu items shared across Main View and Right Drawer
  const historyMenuItems = useMemo<ActionMenuItem[]>(() => {
    if (!isHistoryOpen) return [];

    // Mode A: Explicit custom history items (single-line only, no subtitle)
    if (customHistoryItems && customHistoryItems.length > 0) {
      const items: ActionMenuItem[] = [];
      customHistoryItems.forEach((item, idx) => {
        if (item.dividerAbove && items.length > 0) {
          items.push({ key: `custom-div-${idx}`, divider: true });
        }
        items.push({
          key: `custom-hist-${idx}`,
          label: item.title,
          icon: item.icon || ArrowLeftIcon,
          active: Boolean(item.isAccent),
          onClick: item.onClick,
        });
      });
      return items;
    }

    const currentPathWithSearch = `${location.pathname}${location.search || ''}`;
    const currentMeta = resolveRouteMeta(location.pathname, location.search || '');
    const currentScreenKey = getRouteHistoryScreenKey({
      path: currentPathWithSearch,
      title: currentMeta.title,
      category: currentMeta.category,
      subCategory: currentMeta.subCategory,
    });

    // Exclude the active screen (by path or canonical identity) so no active/duplicate entries show
    const pastRoutes = getRouteHistoryStack().filter(
      (item) =>
        item.path !== currentPathWithSearch &&
        item.path !== location.pathname &&
        getRouteHistoryScreenKey(item) !== currentScreenKey
    );

    const items: ActionMenuItem[] = [];

    // Drawer context items when used inside RightSidebarPanel
    if (parentTitle) {
      if (onBack) {
        items.push({
          key: 'drawer-prev-step',
          label: t('historyPrevStep', 'Previous Step'),
          icon: HistoryIcon,
          onClick: () => onBack(),
        });
      }

      items.push({
        key: 'drawer-parent-view',
        label: parentTitle,
        icon: resolveHistoryModuleIcon(location.pathname, currentMeta.category),
        active: true,
        onClick: () => {
          if (onClose) onClose();
          else if (onBack) onBack();
          else if (isRightSidebarOpen) closeRightSidebar();
        },
      });
    }

    // Session visited routes (unique, deduplicated, single-line with module icons)
    if (pastRoutes.length > 0) {
      pastRoutes.slice(0, 6).forEach((item, idx) => {
        items.push({
          key: `hist-route-${idx}-${item.path}`,
          label: t(`routeLabels.${item.title}`, item.title),
          icon: resolveHistoryModuleIcon(item.path, item.category),
          onClick: () => navigateToHistoryPath(item.path),
        });
      });
    } else if (!parentTitle) {
      items.push({
        key: 'hist-prev-fallback',
        label: t('historyPrevPage', 'Previous Page'),
        icon: ArrowLeftIcon,
        onClick: () => {
          if (typeof window !== 'undefined' && window.history.length > 1) {
            navigate(-1);
          } else {
            navigate('/dashboard');
          }
        },
      });
    }

    // Dashboard quick access (omit divider if list empty; skip if parent is already Dashboard)
    const isCurrentDashboard =
      currentMeta.isDashboard ||
      location.pathname === '/' ||
      location.pathname.startsWith('/dashboard');

    if (!isCurrentDashboard) {
      if (items.length > 0) {
        items.push({ key: 'hist-divider-dashboard', divider: true });
      }
      items.push({
        key: 'hist-dashboard',
        label: t('dashboard', 'Dashboard'),
        icon: DashboardIcon,
        onClick: () => navigateToHistoryPath('/dashboard'),
      });
    }

    return items;
  }, [
    isHistoryOpen,
    customHistoryItems,
    location.pathname,
    location.search,
    parentTitle,
    onBack,
    onClose,
    isRightSidebarOpen,
    closeRightSidebar,
    navigate,
    navigateToHistoryPath,
    t,
  ]);

  return (
    <div ref={containerRef} className={`relative shrink-0 select-none ${className}`}>
      {/* Universal Back Navigation Icon Button */}
      <IconButton
        icon={ArrowLeftIcon}
        size={size}
        variant={variant}
        onClick={handleButtonClick}
        onMouseDown={startPressTimer}
        onMouseUp={cancelPressTimer}
        onMouseLeave={cancelPressTimer}
        onTouchStart={startPressTimer}
        onTouchEnd={(e: React.TouchEvent) => {
          cancelPressTimer();
          if (isLongPressRef.current) {
            e.preventDefault();
            isLongPressRef.current = false;
          }
        }}
        onContextMenu={handleContextMenu}
        title={resolvedTitle}
        ariaLabel={resolvedAriaLabel}
      />

      {/* Project ActionMenu Portal Reused for Both Main View & Right Drawer */}
      <ActionMenu
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        anchorRef={containerRef}
        headless
        borderless
        align={menuPlacement === 'bottom-right' ? 'right' : 'left'}
        menuClassName="min-w-[230px] max-w-[310px]"
        ariaLabel={t('historyTitle', 'Navigation History')}
        header={
          <ActionMenuHeader
            title={t('historyTitle', 'Navigation History')}
            icon={HistoryIcon}
          />
        }
        items={historyMenuItems}
      />
    </div>
  );
};

export default NavigationBackButton;
