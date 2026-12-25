import React, { useState, useRef, useEffect, useContext, createContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '../../../i18n';
import type { DashboardBreakpoint, DashboardLayoutItem, DashboardRole, WidgetColSpan } from '../types';
import { WIDGET_REGISTRY, isWidgetFeaturePermitted } from '../widgetRegistry';
import { useFeatureControl } from '../../../context/FeatureControlContext';
import { normalizeRoleCode } from '../../../utils/roleUtils';
import DeferredWidgetMount from './DeferredWidgetMount';
import { useDashboardTasksSync } from '../hooks/useDashboardTasksSync';
import {
  GripVerticalIcon,
  ArrowUpIcon,
  ArrowDownIcon,
  Squares2X2Icon,
  ShieldCheckIcon,
} from '../../../components/ui/Icons';

/**
 * Provides the active edit-mode preview breakpoint ('desktop' | 'tablet' | 'mobile')
 * from DashboardHubView down to DashboardGridEngine without prop-drilling through all role views.
 */
export const DashboardPreviewBreakpointContext = createContext<DashboardBreakpoint | null>(null);

export interface DashboardGridEngineProps {
  items: DashboardLayoutItem[];
  role: DashboardRole;
  isEditMode: boolean;
  onUpdateItems: (newItems: DashboardLayoutItem[]) => void;
  onOpenWidgetCatalog?: () => void;
  widgetPropsMap?: Record<string, any>;
  isFeatureEnabled?: (featureKey?: string) => boolean;
  isSuperAdmin?: boolean;
}

const MASONRY_ROW_UNIT = 4;
const MIN_GRID_COLS = 2;
const MAX_GRID_COLS = 12;

const WIDTH_CYCLE_STEPS = [3, 4, 6, 8, 9, 12];

// Static Tailwind safelist maps for all 12 columns across Mobile, Tablet & Desktop
const MOBILE_COL_CLASS_MAP: Record<number, string> = {
  2: 'col-span-2',
  3: 'col-span-3',
  4: 'col-span-4',
  5: 'col-span-5',
  6: 'col-span-6',
  7: 'col-span-7',
  8: 'col-span-8',
  9: 'col-span-9',
  10: 'col-span-10',
  11: 'col-span-11',
  12: 'col-span-12',
};

const TABLET_COL_CLASS_MAP: Record<number, string> = {
  2: '@[640px]:col-span-2',
  3: '@[640px]:col-span-3',
  4: '@[640px]:col-span-4',
  5: '@[640px]:col-span-5',
  6: '@[640px]:col-span-6',
  7: '@[640px]:col-span-7',
  8: '@[640px]:col-span-8',
  9: '@[640px]:col-span-9',
  10: '@[640px]:col-span-10',
  11: '@[640px]:col-span-11',
  12: '@[640px]:col-span-12',
};

const DESKTOP_COL_CLASS_MAP: Record<number, string> = {
  2: '@[1024px]:col-span-2',
  3: '@[1024px]:col-span-3',
  4: '@[1024px]:col-span-4',
  5: '@[1024px]:col-span-5',
  6: '@[1024px]:col-span-6',
  7: '@[1024px]:col-span-7',
  8: '@[1024px]:col-span-8',
  9: '@[1024px]:col-span-9',
  10: '@[1024px]:col-span-10',
  11: '@[1024px]:col-span-11',
  12: '@[1024px]:col-span-12',
};

function clampCols(raw: number): number {
  return Math.max(MIN_GRID_COLS, Math.min(MAX_GRID_COLS, Math.round(raw)));
}

function resolveBreakpointGridCols(
  item: DashboardLayoutItem,
  bp: DashboardBreakpoint,
  defaultSpan: WidgetColSpan = 2
): number {
  if (bp === 'desktop') {
    const raw =
      item.responsive?.desktop?.gridCols ??
      (typeof item.gridCols === 'number' && item.gridCols >= MIN_GRID_COLS
        ? item.gridCols
        : (item.responsive?.desktop?.colSpan ?? item.colSpan ?? defaultSpan) * 3);
    return clampCols(raw);
  }

  if (bp === 'tablet') {
    const tabletOverride = item.responsive?.tablet?.gridCols;
    if (typeof tabletOverride === 'number' && tabletOverride >= MIN_GRID_COLS) {
      return clampCols(tabletOverride);
    }
    if (item.responsive?.tablet?.colSpan) {
      return clampCols(item.responsive.tablet.colSpan * 3);
    }
    const desktopCols = resolveBreakpointGridCols(item, 'desktop', defaultSpan);
    return desktopCols >= 7 ? 12 : 6;
  }

  // mobile: defaults to full-width (12/12), fully resizable down to 2/12 just like desktop
  const mobileOverride = item.responsive?.mobile?.gridCols;
  if (typeof mobileOverride === 'number' && mobileOverride >= MIN_GRID_COLS) {
    return clampCols(mobileOverride);
  }
  if (item.responsive?.mobile?.colSpan) {
    return clampCols(item.responsive.mobile.colSpan * 3);
  }
  return 12;
}

function resolveResponsiveGridClass(
  item: DashboardLayoutItem,
  desktopCols: number,
  previewBp: DashboardBreakpoint | null
): string {
  const mobileCols = resolveBreakpointGridCols(item, 'mobile');
  const tabletCols = resolveBreakpointGridCols(item, 'tablet');

  // When previewing a specific breakpoint in Edit Mode, apply that breakpoint's exact 12-col span
  if (previewBp === 'mobile') {
    return MOBILE_COL_CLASS_MAP[mobileCols] || MOBILE_COL_CLASS_MAP[12];
  }
  if (previewBp === 'tablet') {
    return MOBILE_COL_CLASS_MAP[tabletCols] || MOBILE_COL_CLASS_MAP[6];
  }

  const mobileClass = MOBILE_COL_CLASS_MAP[mobileCols] || MOBILE_COL_CLASS_MAP[12];
  const tabletClass = TABLET_COL_CLASS_MAP[tabletCols] || TABLET_COL_CLASS_MAP[6];
  const desktopClass = DESKTOP_COL_CLASS_MAP[desktopCols] || DESKTOP_COL_CLASS_MAP[6];

  const visibilityClasses: string[] = [];
  if (item.responsive?.mobile?.isVisible === false) {
    visibilityClasses.push('hidden @[640px]:block');
  }
  if (item.responsive?.tablet?.isVisible === false) {
    visibilityClasses.push('@[640px]:hidden @[1024px]:block');
  }
  if (item.responsive?.desktop?.isVisible === false) {
    visibilityClasses.push('@[1024px]:hidden');
  }

  return [mobileClass, tabletClass, desktopClass, ...visibilityClasses].join(' ');
}

function getWidgetHeightBounds(minHeight?: number, maxHeight?: number) {
  const minH = Math.max(96, minHeight ?? 160);
  const maxH = Math.max(minH + 120, maxHeight ?? 960);
  return { minH, maxH };
}

interface WidgetErrorBoundaryProps {
  widgetTitle: string;
  unavailableText: string;
  children: React.ReactNode;
}

interface WidgetErrorBoundaryState {
  hasError: boolean;
}

/**
 * Enterprise Widget Error Boundary (Rule 13)
 * Guarantees that any unexpected property read or parsing error in an isolated widget
 * never crashes the entire dashboard view.
 */
class WidgetErrorBoundary extends React.Component<WidgetErrorBoundaryProps, WidgetErrorBoundaryState> {
  constructor(props: WidgetErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): WidgetErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.warn(`Dashboard [${this.props.widgetTitle}] render issue:`, error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-5 rounded-2xl theme-bg-surface shadow-xs flex flex-col items-center justify-center text-center space-y-2 select-none">
          <div className="text-xs font-bold theme-text-primary">
            {this.props.widgetTitle}
          </div>
          <p className="text-[11px] theme-text-secondary max-w-xs leading-relaxed">
            {this.props.unavailableText}
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

interface MasonryGridItemProps {
  id: string;
  widgetId: string;
  colClass: string;
  isMultiCol: boolean;
  draggable: boolean;
  onDragStart: (e: React.DragEvent) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragEnd: () => void;
  onDrop: (e: React.DragEvent) => void;
  style?: React.CSSProperties;
  isResizing?: boolean;
  className?: string;
  children: React.ReactNode;
}

/**
 * Wraps each widget in a fine-grained CSS Grid masonry cell so short widgets
 * hug their own content cleanly without vertical bottom voids or stretched neighbors.
 */
const MasonryGridItem: React.FC<MasonryGridItemProps> = ({
  id,
  widgetId,
  colClass,
  isMultiCol,
  draggable,
  onDragStart,
  onDragOver,
  onDragEnd,
  onDrop,
  style,
  isResizing = false,
  className = '',
  children,
}) => {
  const measureRef = useRef<HTMLDivElement>(null);
  const [rowSpan, setRowSpan] = useState<number>(0);

  useEffect(() => {
    const el = measureRef.current;
    if (!el || !isMultiCol) {
      setRowSpan(0);
      return;
    }

    const updateSpan = () => {
      const h = el.offsetHeight;
      if (h > 0) {
        const nextSpan = Math.max(1, Math.ceil(h / MASONRY_ROW_UNIT));
        setRowSpan((prev) => (prev !== nextSpan ? nextSpan : prev));
      }
    };

    updateSpan();
    const observer = new ResizeObserver(updateSpan);
    observer.observe(el);
    return () => observer.disconnect();
  }, [isMultiCol]);

  return (
    <div
      id={id}
      data-widget-id={widgetId}
      draggable={draggable}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDrop={onDrop}
      style={{
        ...(isMultiCol && rowSpan > 0 ? { gridRowEnd: `span ${rowSpan}` } : undefined),
        ...style,
      }}
      className={`${colClass} min-w-0 ${
        isResizing
          ? 'transition-none'
          : 'transition-[opacity,transform,box-shadow,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]'
      } ${className}`}
    >
      <div ref={measureRef} className="w-full pb-4 @[640px]:pb-5">
        {children}
      </div>
    </div>
  );
};

export default function DashboardGridEngine({
  items,
  role,
  isEditMode,
  onUpdateItems,
  onOpenWidgetCatalog,
  widgetPropsMap = {},
  isFeatureEnabled: isFeatureEnabledOverride,
  isSuperAdmin = false,
}: DashboardGridEngineProps) {
  const navigate = useNavigate();
  useDashboardTasksSync();
  const previewBp = useContext(DashboardPreviewBreakpointContext);
  const gridRef = useRef<HTMLDivElement>(null);
  const [isMultiCol, setIsMultiCol] = useState<boolean>(false);
  const [isDesktopLayout, setIsDesktopLayout] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [draggedWidgetId, setDraggedWidgetId] = useState<string | null>(null);
  const [dragOverWidgetId, setDragOverWidgetId] = useState<string | null>(null);

  // Active breakpoint being rendered & edited (respects Super Admin preview switcher in Edit Mode)
  const activeBreakpoint: DashboardBreakpoint =
    isEditMode && previewBp
      ? previewBp
      : isDesktopLayout
      ? 'desktop'
      : isMultiCol
      ? 'tablet'
      : 'mobile';

  // Track grid container width for masonry row-spanning (>= 640px) and desktop custom sizing (>= 1024px)
  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const syncCols = () => {
      const width = el.clientWidth;
      setIsMultiCol(width >= 640);
      setIsDesktopLayout(width >= 1024);
    };
    syncCols();
    const observer = new ResizeObserver(syncCols);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Ensure transient drag/resize highlight state clears immediately when leaving Edit Mode
  useEffect(() => {
    if (!isEditMode) {
      setDraggedWidgetId(null);
      setDragOverWidgetId(null);
      setResizing(null);
    }
  }, [isEditMode]);

  type ResizeMode = 'HORIZONTAL' | 'VERTICAL' | 'BOTH';

  interface ResizingState {
    widgetId: string;
    mode: ResizeMode;
    startCols: number;
    previewCols: number;
    minHeight: number;
    maxHeight: number;
    startWidth: number;
    startHeight: number;
    previewHeight: number | null;
    aspectRatio: number;
  }

  const [resizing, setResizing] = useState<ResizingState | null>(null);

  /**
   * Computes smooth 12-column width + clamped height cleanly for horizontal, vertical,
   * and aspect-ratio-preserving diagonal resizing (hold Shift on corner for freeform).
   */
  const computeResizeDimensions = (
    dx: number,
    dy: number,
    shiftKey: boolean,
    mode: ResizeMode,
    startCols: number,
    startWidth: number,
    startHeight: number,
    minH: number,
    maxH: number,
    oneColWidth: number,
    aspectRatio: number
  ): { cols: number; height: number } => {
    let nextCols = startCols;
    let nextHeight = startHeight;

    if (mode === 'BOTH' && !shiftKey) {
      const diagLen = Math.hypot(startWidth, startHeight) || 1;
      const ux = startWidth / diagLen;
      const uy = startHeight / diagLen;
      const projection = dx * ux + dy * uy;
      const rawTargetHeight = Math.max(minH, Math.min(maxH, startHeight + projection * uy));
      nextHeight = Math.round(rawTargetHeight / 10) * 10;

      const proportionalWidth = nextHeight / Math.max(0.15, aspectRatio);
      const estimatedCols = Math.round(proportionalWidth / Math.max(20, oneColWidth));
      nextCols = Math.max(MIN_GRID_COLS, Math.min(MAX_GRID_COLS, estimatedCols));
      return { cols: nextCols, height: Math.max(minH, Math.min(maxH, nextHeight)) };
    }

    if (mode === 'HORIZONTAL' || mode === 'BOTH') {
      // Smooth 12-column resizing across Desktop, Tablet, and Mobile alike
      const deltaCols = Math.round(dx / Math.max(20, oneColWidth));
      nextCols = Math.max(MIN_GRID_COLS, Math.min(MAX_GRID_COLS, startCols + deltaCols));
    }

    if (mode === 'VERTICAL' || mode === 'BOTH') {
      const rawHeight = startHeight + dy;
      nextHeight = Math.max(minH, Math.min(maxH, Math.round(rawHeight / 10) * 10));
    }

    return { cols: nextCols, height: nextHeight };
  };

  const applyBreakpointPatch = (
    item: DashboardLayoutItem,
    bp: DashboardBreakpoint,
    patch: { gridCols?: number; height?: number | null }
  ): DashboardLayoutItem => {
    const existingResponsive = item.responsive || {};
    const currentBpOverride = existingResponsive[bp] || {};
    const nextBpOverride = { ...currentBpOverride };

    if (patch.gridCols !== undefined) {
      nextBpOverride.gridCols = patch.gridCols;
      nextBpOverride.colSpan = Math.max(1, Math.min(4, Math.round(patch.gridCols / 3))) as WidgetColSpan;
    }

    if (patch.height === null) {
      delete nextBpOverride.height;
    } else if (patch.height !== undefined) {
      nextBpOverride.height = patch.height;
    }

    const nextItem: DashboardLayoutItem = {
      ...item,
      responsive: {
        ...existingResponsive,
        [bp]: nextBpOverride,
      },
    };

    if (bp === 'desktop') {
      if (patch.gridCols !== undefined) {
        nextItem.gridCols = patch.gridCols;
        nextItem.colSpan = Math.max(1, Math.min(4, Math.round(patch.gridCols / 3))) as WidgetColSpan;
      }
      if (patch.height === null) {
        delete nextItem.height;
      } else if (patch.height !== undefined) {
        nextItem.height = patch.height;
      }
    }

    return nextItem;
  };

  // Interactive pointer drag resize initiator (Width, Height, or Proportional Diagonal)
  const handleResizeStart = (
    e: React.PointerEvent,
    widgetId: string,
    mode: ResizeMode,
    currentCols: number,
    currentHeight: number | undefined,
    widgetMinHeight?: number,
    widgetMaxHeight?: number
  ) => {
    e.preventDefault();
    e.stopPropagation();

    const startX = e.clientX;
    const startY = e.clientY;
    const { minH, maxH } = getWidgetHeightBounds(widgetMinHeight, widgetMaxHeight);

    const bodyEl = document.getElementById(`dashboard-widget-body-${widgetId}`);
    const cardEl = bodyEl || document.getElementById(`dashboard-widget-${widgetId}`);
    const rect = cardEl ? cardEl.getBoundingClientRect() : null;
    const gridWidth = gridRef.current?.clientWidth || 1200;
    const oneColWidth = gridWidth / MAX_GRID_COLS;
    const startWidth = rect?.width ? Math.max(140, Math.round(rect.width)) : oneColWidth * currentCols;
    const measuredHeight = currentHeight || (rect?.height ? Math.round(rect.height) : 320);
    const initialHeight = Math.max(minH, Math.min(maxH, measuredHeight));
    const aspectRatio = initialHeight / Math.max(140, startWidth);

    setResizing({
      widgetId,
      mode,
      startCols: currentCols,
      previewCols: currentCols,
      minHeight: minH,
      maxHeight: maxH,
      startWidth,
      startHeight: initialHeight,
      previewHeight: initialHeight,
      aspectRatio,
    });

    const handlePointerMove = (moveEvent: PointerEvent) => {
      const { cols, height } = computeResizeDimensions(
        moveEvent.clientX - startX,
        moveEvent.clientY - startY,
        moveEvent.shiftKey,
        mode,
        currentCols,
        startWidth,
        initialHeight,
        minH,
        maxH,
        gridRef.current?.clientWidth ? gridRef.current.clientWidth / MAX_GRID_COLS : oneColWidth,
        aspectRatio
      );

      setResizing((prev) => (prev ? { ...prev, previewCols: cols, previewHeight: height } : null));
    };

    const handlePointerUp = (upEvent: PointerEvent) => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);

      const { cols, height } = computeResizeDimensions(
        upEvent.clientX - startX,
        upEvent.clientY - startY,
        upEvent.shiftKey,
        mode,
        currentCols,
        startWidth,
        initialHeight,
        minH,
        maxH,
        gridRef.current?.clientWidth ? gridRef.current.clientWidth / MAX_GRID_COLS : oneColWidth,
        aspectRatio
      );

      onUpdateItems(
        items.map((item) => {
          if (item.widgetId !== widgetId) return item;
          const nextCols =
            mode === 'HORIZONTAL' || mode === 'BOTH'
              ? cols
              : resolveBreakpointGridCols(item, activeBreakpoint);
          return applyBreakpointPatch(item, activeBreakpoint, {
            gridCols: mode === 'HORIZONTAL' || mode === 'BOTH' ? nextCols : undefined,
            height: mode === 'VERTICAL' || mode === 'BOTH' ? height : undefined,
          });
        })
      );

      setResizing(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
  };

  // Drag and drop handlers by unique widgetId (immune to filtered display arrays)
  const handleDragStart = (e: React.DragEvent, widgetId: string) => {
    setDraggedWidgetId(widgetId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', widgetId);
  };

  const handleDragOver = (e: React.DragEvent, widgetId: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverWidgetId !== widgetId) {
      setDragOverWidgetId(widgetId);
    }
  };

  const handleDragEnd = () => {
    setDraggedWidgetId(null);
    setDragOverWidgetId(null);
  };

  const handleDrop = (e: React.DragEvent, targetWidgetId: string) => {
    e.preventDefault();
    if (!draggedWidgetId || draggedWidgetId === targetWidgetId) {
      handleDragEnd();
      return;
    }

    const fromIndex = items.findIndex((item) => item.widgetId === draggedWidgetId);
    const toIndex = items.findIndex((item) => item.widgetId === targetWidgetId);

    if (fromIndex === -1 || toIndex === -1) {
      handleDragEnd();
      return;
    }

    const newItems = [...items];
    const [movedItem] = newItems.splice(fromIndex, 1);
    newItems.splice(toIndex, 0, movedItem);

    const reordered = newItems.map((item, idx) => ({
      ...item,
      order: idx + 1,
    }));

    onUpdateItems(reordered);
    handleDragEnd();
  };

  // Move up/down step helper based on widgetId and displayed sequence
  const handleMoveStep = (widgetId: string, direction: 'UP' | 'DOWN') => {
    const currentDisplayIdx = displayItems.findIndex((i) => i.widgetId === widgetId);
    if (currentDisplayIdx === -1) return;

    const targetDisplayIdx = direction === 'UP' ? currentDisplayIdx - 1 : currentDisplayIdx + 1;
    if (targetDisplayIdx < 0 || targetDisplayIdx >= displayItems.length) return;

    const targetWidgetId = displayItems[targetDisplayIdx].widgetId;
    const fromIndex = items.findIndex((i) => i.widgetId === widgetId);
    const toIndex = items.findIndex((i) => i.widgetId === targetWidgetId);

    if (fromIndex === -1 || toIndex === -1) return;

    const newItems = [...items];
    const temp = newItems[fromIndex];
    newItems[fromIndex] = newItems[toIndex];
    newItems[toIndex] = temp;

    const reordered = newItems.map((item, idx) => ({
      ...item,
      order: idx + 1,
    }));

    onUpdateItems(reordered);
  };

  // Cycle width identically across Desktop, Tablet & Mobile (25% -> 33% -> 50% -> 67% -> 75% -> 100%)
  const handleCycleWidth = (widgetId: string) => {
    const updated = items.map((item) => {
      if (item.widgetId !== widgetId) return item;
      const widgetDef = WIDGET_REGISTRY[widgetId];
      const currentCols = resolveBreakpointGridCols(item, activeBreakpoint, widgetDef?.defaultColSpan);
      const nextStep = WIDTH_CYCLE_STEPS.find((step) => step > currentCols) ?? WIDTH_CYCLE_STEPS[0];
      return applyBreakpointPatch(item, activeBreakpoint, { gridCols: nextStep });
    });
    onUpdateItems(updated);
  };

  // Clear custom height for the active breakpoint so widget hugs its natural content height automatically
  const handleResetHeight = (widgetId: string) => {
    const updated = items.map((item) => {
      if (item.widgetId !== widgetId) return item;
      return applyBreakpointPatch(item, activeBreakpoint, { height: null });
    });
    onUpdateItems(updated);
  };

  const handleReorderWidgetMetrics = (widgetId: string, newOrder: string[]) => {
    const updated = items.map((item) => {
      if (item.widgetId !== widgetId) return item;
      return {
        ...item,
        settings: {
          ...(item.settings || {}),
          metricOrder: newOrder,
        },
      };
    });
    onUpdateItems(updated);
  };

  const { t, formatNumber } = useTranslation('dashboard');
  const { isFeatureEnabled: contextIsFeatureEnabled } = useFeatureControl();
  const effectiveIsFeatureEnabled = isFeatureEnabledOverride || contextIsFeatureEnabled;

  const displayItems = items.filter((item) => {
    const def = WIDGET_REGISTRY[item.widgetId];
    if (!def) return false;
    if (!isWidgetFeaturePermitted(def, effectiveIsFeatureEnabled)) {
      return false;
    }
    if (item.isVisible === false) {
      return false;
    }
    return true;
  });

  return (
    <div className={`space-y-6 w-full min-w-0 ${isEditMode ? 'pb-28 sm:pb-32' : ''}`}>
      {displayItems.length === 0 ? (
        <div className="p-8 sm:p-12 rounded-3xl theme-bg-surface shadow-xs border-0 text-center flex flex-col items-center justify-center space-y-4 max-w-xl mx-auto my-8 animate-fade-in">
          <div className="w-16 h-16 rounded-2xl theme-bg-accent-soft text-[var(--accent-main)] flex items-center justify-center">
            <ShieldCheckIcon className="w-8 h-8" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-base font-bold theme-text-primary">
              {t('noWidgetsPermittedWorkspace', 'No Widgets Permitted for this Workspace')}
            </h3>
            <p className="text-xs theme-text-secondary max-w-md leading-relaxed">
              {t(
                'noWidgetsPermittedWorkspaceDesc',
                'No dashboard widgets are currently enabled for "{role}" under App Management → Feature & Module Control, or all widgets are hidden in Workspace Customizer.',
                { role: (normalizeRoleCode(role) || 'USER').replace(/_/g, ' ') }
              )}
            </p>
          </div>
          {(onOpenWidgetCatalog || isSuperAdmin) && (
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              {onOpenWidgetCatalog && (
                <button
                  type="button"
                  onClick={onOpenWidgetCatalog}
                  className="px-4 py-2 rounded-xl theme-bg-accent theme-accent-text text-xs font-bold shadow-md hover:opacity-90 transition-all cursor-pointer flex items-center gap-2 border-0 ring-0"
                >
                  <Squares2X2Icon className="w-4 h-4" />
                  <span>{t('openWorkspaceCustomizer', 'Open Workspace Customizer')}</span>
                </button>
              )}
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => navigate('/section-control')}
                  className="px-4 py-2 rounded-xl theme-bg-app hover:theme-bg-sub theme-text-primary text-xs font-bold shadow-xs transition-all cursor-pointer flex items-center gap-2 border-0 ring-0"
                >
                  <ShieldCheckIcon className="w-4 h-4" />
                  <span>{t('configureInFeatureControl', 'Configure in Feature Control')}</span>
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        /* Unified 12-Column Responsive Masonry Grid across Desktop, Tablet & Mobile */
        <div
          ref={gridRef}
          style={{ gridAutoRows: `${MASONRY_ROW_UNIT}px` }}
          className="@container grid grid-cols-12 gap-x-2.5 @[640px]:gap-x-4 @[1024px]:gap-x-5 gap-y-0 w-full min-w-0 items-start [grid-auto-flow:dense] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
        >
          {displayItems.map((layoutItem, index) => {
            const widgetDef = WIDGET_REGISTRY[layoutItem.widgetId];
            if (!widgetDef) return null;

            const WidgetComponent = widgetDef.component;
            const widgetProps = {
              ...(widgetPropsMap[layoutItem.widgetId] || {}),
              ...(layoutItem.settings || {}),
              isEditMode,
              onReorderMetrics: (order: string[]) =>
                handleReorderWidgetMetrics(layoutItem.widgetId, order),
            };

            const isDraggingThis = draggedWidgetId === layoutItem.widgetId;
            const isDragOverThis = dragOverWidgetId === layoutItem.widgetId;
            const isResizingThis = resizing?.widgetId === layoutItem.widgetId;

            const desktopCols = resolveBreakpointGridCols(layoutItem, 'desktop', widgetDef.defaultColSpan);
            const currentCols = isResizingThis
              ? resizing.previewCols
              : resolveBreakpointGridCols(layoutItem, activeBreakpoint, widgetDef.defaultColSpan);
            const widthPct = Math.round((currentCols / MAX_GRID_COLS) * 100);
            const colClass = resolveResponsiveGridClass(
              layoutItem,
              activeBreakpoint === 'desktop' ? currentCols : desktopCols,
              isEditMode ? previewBp : null
            );

            const { minH, maxH } = getWidgetHeightBounds(widgetDef.minHeight, widgetDef.maxHeight);
            // Apply custom height per breakpoint (Desktop / Tablet / Mobile); falls back cleanly to Auto Size.
            const breakpointHeight =
              activeBreakpoint === 'desktop'
                ? layoutItem.responsive?.desktop?.height ?? layoutItem.height
                : activeBreakpoint === 'tablet'
                ? layoutItem.responsive?.tablet?.height
                : layoutItem.responsive?.mobile?.height;
            const rawEffectiveHeight =
              isResizingThis && resizing.mode !== 'HORIZONTAL'
                ? resizing.previewHeight || undefined
                : breakpointHeight;
            const effectiveHeight =
              rawEffectiveHeight !== undefined
                ? Math.max(minH, Math.min(maxH, rawEffectiveHeight))
                : undefined;

            return (
              <MasonryGridItem
                key={`${layoutItem.widgetId}-${layoutItem.settings?.displayMode || 'def'}`}
                id={`dashboard-widget-${layoutItem.widgetId}`}
                widgetId={layoutItem.widgetId}
                colClass={colClass}
                isMultiCol={true}
                isResizing={isResizingThis}
                style={
                  isResizingThis
                    ? { gridColumn: `span ${currentCols} / span ${currentCols}` }
                    : undefined
                }
                draggable={isEditMode && !isResizingThis}
                onDragStart={(e) => handleDragStart(e, layoutItem.widgetId)}
                onDragOver={(e) => handleDragOver(e, layoutItem.widgetId)}
                onDragEnd={handleDragEnd}
                onDrop={(e) => handleDrop(e, layoutItem.widgetId)}
                className={`${isDraggingThis ? 'opacity-40 scale-[0.98]' : 'opacity-100'} ${
                  isDragOverThis ? 'bg-[var(--accent-main)]/10 rounded-3xl' : ''
                } ${isResizingThis ? 'z-30' : ''}`}
              >
                {/* Relative @container Widget Shell holding Floating Zero-Offset Edit Bar & True-Border Resize Handles */}
                <div className="@container relative w-full group/card">
                  {/* Floating Zero-Height Responsive Edit Mode Overlay Bar */}
                  {isEditMode && (
                    <div className="absolute top-2 inset-x-2 px-2.5 py-1.5 rounded-2xl theme-bg-surface/95 backdrop-blur-md shadow-md flex flex-wrap @[320px]:flex-nowrap items-center justify-between gap-1.5 z-30 select-none animate-fade-in border-0">
                      <div className="flex items-center gap-1.5 min-w-0 flex-1 cursor-grab active:cursor-grabbing">
                        <GripVerticalIcon className="w-3.5 h-3.5 theme-text-secondary shrink-0" />
                        <span className="text-[11px] font-bold theme-text-primary truncate">
                          {t(`widgetTitle_${widgetDef.id}`, widgetDef.title)}
                        </span>
                        <span
                          className="hidden @[260px]:inline-flex text-[10px] font-mono px-1.5 py-0.5 rounded theme-bg-sub theme-text-secondary shrink-0 whitespace-nowrap"
                        >
                          {`${formatNumber(widthPct)}% • ${effectiveHeight ? `${formatNumber(effectiveHeight)}px` : t('autoHeightShort', 'Auto H')}`}
                        </span>
                        {effectiveHeight !== undefined && !isResizingThis && (
                          <button
                            type="button"
                            onClick={() => handleResetHeight(layoutItem.widgetId)}
                            className="hidden @[300px]:inline-flex text-[10px] font-bold px-1.5 py-0.5 rounded theme-bg-accent-soft theme-accent hover:brightness-105 cursor-pointer border-0 shrink-0 whitespace-nowrap"
                            title={t('resetCustomHeightTitle', 'Reset custom height to automatic content height')}
                          >
                            {t('autoWidthLabel', 'Auto')}
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0 ms-auto">
                        <button
                          type="button"
                          onClick={() => handleCycleWidth(layoutItem.widgetId)}
                          className="px-1.5 py-1 rounded-lg text-[10px] font-bold theme-bg-sub hover:theme-bg-elevated theme-text-primary transition-all cursor-pointer flex items-center gap-1 border-0 whitespace-nowrap"
                          title={t('cycleWidthTitle', 'Cycle Width (25%, 33%, 50%, 67%, 75%, 100%) or drag border')}
                        >
                          <Squares2X2Icon className="w-3 h-3 theme-accent shrink-0" />
                          <span>{formatNumber(widthPct)}%</span>
                        </button>

                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => handleMoveStep(layoutItem.widgetId, 'UP')}
                          className="p-1 rounded-lg theme-bg-sub hover:theme-bg-elevated theme-text-secondary hover:theme-text-primary disabled:opacity-40 cursor-pointer border-0"
                          title={t('moveUp', 'Move Up')}
                        >
                          <ArrowUpIcon className="w-3 h-3" />
                        </button>

                        <button
                          type="button"
                          disabled={index === displayItems.length - 1}
                          onClick={() => handleMoveStep(layoutItem.widgetId, 'DOWN')}
                          className="p-1 rounded-lg theme-bg-sub hover:theme-bg-elevated theme-text-secondary hover:theme-text-primary disabled:opacity-40 cursor-pointer border-0"
                          title={t('moveDown', 'Move Down')}
                        >
                          <ArrowDownIcon className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  )}
                  {/* Right Border Interactive Drag Handle (Desktop, Tablet & Mobile) */}
                  {isEditMode && (
                    <div
                      onPointerDown={(e) =>
                        handleResizeStart(
                          e,
                          layoutItem.widgetId,
                          'HORIZONTAL',
                          currentCols,
                          effectiveHeight,
                          minH,
                          maxH
                        )
                      }
                      className="absolute -right-2 top-0 w-4 h-full cursor-col-resize z-30 flex items-center justify-center group/resize select-none touch-none"
                      title={t('dragHorizResize', 'Drag horizontally to resize width smoothly')}
                    >
                      <div className="w-1.5 h-10 rounded-full theme-bg-surface shadow-md group-hover/resize:theme-bg-accent group-hover/resize:h-14 transition-all" />
                    </div>
                  )}

                  {/* Bottom Border Interactive Drag Handle (Desktop, Tablet & Mobile) */}
                  {isEditMode && (
                    <div
                      onPointerDown={(e) =>
                        handleResizeStart(
                          e,
                          layoutItem.widgetId,
                          'VERTICAL',
                          currentCols,
                          effectiveHeight,
                          minH,
                          maxH
                        )
                      }
                      className="absolute left-0 -bottom-2 w-full h-4 cursor-row-resize z-30 flex items-center justify-center group/resize-bottom select-none touch-none"
                      title={t('dragVertResize', 'Drag vertically to resize height (min {minH}px)', {
                        minH: formatNumber(minH),
                      })}
                    >
                      <div className="h-1.5 w-16 rounded-full theme-bg-surface shadow-md group-hover/resize-bottom:theme-bg-accent group-hover/resize-bottom:w-24 transition-all" />
                    </div>
                  )}

                  {/* Bottom-Right Corner Proportional Diagonal Handle (Desktop, Tablet & Mobile) */}
                  {isEditMode && (
                    <div
                      onPointerDown={(e) =>
                        handleResizeStart(
                          e,
                          layoutItem.widgetId,
                          'BOTH',
                          currentCols,
                          effectiveHeight,
                          minH,
                          maxH
                        )
                      }
                      className="absolute -right-2.5 -bottom-2.5 w-6 h-6 cursor-se-resize z-40 flex items-center justify-center group/resize-corner select-none touch-none"
                      title={t(
                        'dragCornerResize',
                        'Drag corner diagonally to resize proportionally (hold Shift for freeform)'
                      )}
                    >
                      <div className="w-3 h-3 rounded-full theme-bg-accent/70 shadow-md border-0 group-hover/resize-corner:scale-125 group-hover/resize-corner:theme-bg-accent transition-all" />
                    </div>
                  )}

                  {/* Live Dimension & Ratio Floating Indicator while actively dragging */}
                  {isResizingThis && (
                    <div className="pointer-events-none absolute bottom-3 right-3 z-40 px-2.5 py-1 rounded-xl theme-bg-accent theme-accent-text text-[11px] font-mono font-bold shadow-lg">
                      {widthPct}% ({currentCols}/12) • {effectiveHeight ?? resizing.startHeight}px
                      {resizing.mode === 'BOTH' ? ` • ${resizing.aspectRatio.toFixed(2)}:1` : ''}
                    </div>
                  )}

                  {/* Widget Body (Hugs natural content in Auto H to eliminate bottom void; scrolls cleanly when compact) */}
                  <div
                    id={`dashboard-widget-body-${layoutItem.widgetId}`}
                    style={
                      effectiveHeight !== undefined
                        ? { height: `${effectiveHeight}px`, minHeight: `${minH}px` }
                        : undefined
                    }
                    className={`w-full min-w-0 ${
                      isResizingThis
                        ? 'transition-none'
                        : 'transition-[height,min-height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]'
                    } ${
                      effectiveHeight !== undefined
                        ? 'overflow-y-auto overflow-x-hidden rounded-3xl [&>*]:!h-auto [&>*]:min-h-full'
                        : '[&>*]:!h-auto'
                    }`}
                  >
                    <WidgetErrorBoundary
                      widgetTitle={t(`widgetTitle_${widgetDef.id}`, widgetDef.title)}
                      unavailableText={t(
                        'widgetUnavailableDesc',
                        'Widget is temporarily unavailable. Check data configuration or reload view.'
                      )}
                    >
                      <DeferredWidgetMount
                        isImmediate={index < 3 || isEditMode}
                        title={t(`widgetTitle_${widgetDef.id}`, widgetDef.title)}
                      >
                        <WidgetComponent {...widgetProps} />
                      </DeferredWidgetMount>
                    </WidgetErrorBoundary>
                  </div>
                </div>
              </MasonryGridItem>
            );
          })}
        </div>
      )}
    </div>
  );
}
