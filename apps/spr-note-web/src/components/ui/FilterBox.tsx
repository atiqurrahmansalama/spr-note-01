import React, { useState } from 'react';
import { ChevronIcon, CloseIcon } from './Icons';
import { useGlobalRefreshListener } from '../../hooks/useGlobalRefresh';
import { useTranslation } from '../../i18n/useTranslation';

export interface FilterBoxScopeItem {
  label: string;
  value?: React.ReactNode;
}

/**
 * Canonical global FilterBox 4-column responsive container grid.
 * Displays 2 filters per row on compact containers and 4 per row on wide containers (>= 760px).
 */
export const FILTER_GRID_4COL_CLASS =
  'grid grid-cols-2 @[760px]:grid-cols-4 gap-3 w-full items-end';

/**
 * Canonical compact FilterBox grid when fewer than 3 filters exist.
 * Keeps inputs at natural 2-column width on wide containers rather than stretching full width.
 */
export const FILTER_GRID_COMPACT_CLASS =
  'grid grid-cols-2 gap-3 w-full @[760px]:w-auto @[760px]:flex-1 @[760px]:max-w-xl items-end';

/**
 * Formats multi-selected scope values into compact FilterBox chip text
 * (e.g. "Class 1, Class 2 +3").
 */
export function formatFilterScopeValue(
  labels: Array<string | null | undefined>,
  maxVisible = 2
): string {
  const clean = labels.map((l) => String(l || '').trim()).filter(Boolean);
  if (clean.length === 0) return '';
  if (clean.length <= maxVisible) return clean.join(', ');
  return `${clean.slice(0, maxVisible).join(', ')} +${clean.length - maxVisible}`;
}

export interface FilterScopeChipsProps {
  items: FilterBoxScopeItem[];
  scopeLabel?: string;
  chipClassName?: string;
  emptyFallback?: React.ReactNode;
  className?: string;
}

/**
 * Centralized FilterBox Scope / Hidden-Filter Chip List.
 * Reused across FilterBox collapsed summary lines and Attendance Details drawers.
 */
export function FilterScopeChips({
  items,
  scopeLabel = '',
  chipClassName = '',
  emptyFallback = null,
  className = '',
}: FilterScopeChipsProps) {
  const validItems = Array.isArray(items)
    ? items.filter((item) => item && Boolean(item.value))
    : [];

  if (validItems.length === 0) {
    return emptyFallback ? <>{emptyFallback}</> : null;
  }

  return (
    <div className={`flex items-center gap-x-2 gap-y-1 flex-wrap min-w-0 ${className}`}>
      {scopeLabel && (
        <span className="text-[10px] font-bold uppercase tracking-wider opacity-60">
          {scopeLabel}
        </span>
      )}
      {validItems.map((item, idx) => (
        <span
          key={`${item.label}-${idx}`}
          className={`inline-flex items-center gap-1 border-0 bg-transparent text-[11px] font-normal theme-text-secondary ${chipClassName}`}
        >
          {idx > 0 && (
            <span aria-hidden="true" className="opacity-35 me-1 select-none">
              ·
            </span>
          )}
          <span>{item.label}:</span>
          <strong className="theme-text-primary font-semibold">{item.value}</strong>
        </span>
      ))}
    </div>
  );
}

export interface FilterBoxRenderProps {
  moreButton: React.ReactNode;
  isExpanded: boolean;
  hasVisibleScope: boolean;
}

export interface FilterBoxProps {
  /**
   * Layout presentation variant:
   * - 'card' (default): Full multi-column responsive card container with primary/secondary rows & collapsible drawer.
   * - 'bar': Single-line inline flex row for compact table toolbars with optional one-click Reset button.
   */
  variant?: 'card' | 'bar';

  /** Optional container class overrides */
  className?: string;

  /** Whether to wrap in a theme surface card border in 'card' mode (default: true) */
  showCardWrapper?: boolean;

  /** Primary row controls (always visible, typically a responsive grid of primary search/date/status fields) */
  primaryRow?: React.ReactNode;

  /** Secondary row controls (expanded/collapsed via More button) */
  secondaryRow?: React.ReactNode;

  /** Collapsible behavior configuration */
  collapsible?: boolean;
  defaultExpanded?: boolean;
  expanded?: boolean;
  onToggleExpanded?: (nextExpanded: boolean) => void;
  storageKey?: string;
  moreLabel?: string;
  hideMoreLabel?: string;

  /** Scope summary displayed in the footer bar when collapsed */
  scopeSummary?: React.ReactNode;
  scopeItems?: FilterBoxScopeItem[];
  scopeLabel?: string;

  /** Optional Reset All Filters button */
  hasActiveFilters?: boolean;
  onResetFilters?: () => void;
  onReset?: () => void;
  activeFilterCount?: number;
  activeCount?: number;
  resetLabel?: string;

  /** Optional Refresh Action button */
  onRefresh?: () => void;
  isRefreshing?: boolean;
  refreshLabel?: string;

  /** Primary left-aligned action controls rendered before the Reset button */
  footerActions?: React.ReactNode;

  /** Right-aligned action controls rendered in the footer before More/ActionMenu */
  footerRightActions?: React.ReactNode;

  /** Overflow 3-dot ActionMenu rendered strictly as the rightmost control in the footer toolbar */
  actionMenu?: React.ReactNode;

  /**
   * When true, renders footerActions / Reset / More / ActionMenu inline on the same row as primaryRow
   * on wide containers (>= 760px), ideal when fewer than 4 filters are present.
   */
  inlineActions?: boolean;

  /** Bottom content slot (e.g. Table action toolbars, result metrics, batch controls, or inline items if in 'bar' mode) */
  children?: React.ReactNode | ((props: FilterBoxRenderProps) => React.ReactNode);
}

/**
 * Enterprise Reusable FilterBox & FilterBar
 * Universal UI container for any module's filter controls.
 * Supports:
 * 1. 'card' variant: Multi-row container with primary row, collapsible drawer, scope summary, and bottom slot.
 * 2. 'bar' variant: Compact single-row flex layout with inline reset button for table headers.
 */
export default function FilterBox({
  variant = 'card',
  className = '',
  showCardWrapper = true,
  primaryRow,
  secondaryRow,
  collapsible = true,
  defaultExpanded = false,
  expanded: controlledExpanded,
  onToggleExpanded,
  storageKey,
  moreLabel,
  hideMoreLabel,
  scopeSummary,
  scopeItems = [],
  scopeLabel = '',
  hasActiveFilters = false,
  onResetFilters,
  onReset,
  activeFilterCount,
  activeCount,
  resetLabel,
  onRefresh,
  isRefreshing = false,
  refreshLabel,
  footerActions,
  footerRightActions,
  actionMenu,
  inlineActions = false,
  children,
}: FilterBoxProps) {
  const { t } = useTranslation('common');
  const resolvedMoreLabel = moreLabel ?? t('more', 'More');
  const resolvedHideMoreLabel = hideMoreLabel ?? t('hideMore', 'Hide More');
  const resolvedResetLabel = resetLabel ?? t('reset', 'Reset');
  const resolvedResetTitle = t('resetFilters', 'Reset active filters');
  void refreshLabel;

  const [internalExpanded, setInternalExpanded] = useState<boolean>(() => {
    if (storageKey && typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(storageKey);
        if (saved !== null) {
          return saved === 'true';
        }
      } catch {}
    }
    return defaultExpanded;
  });
  const isExpanded = controlledExpanded !== undefined ? controlledExpanded : internalExpanded;

  const effectiveReset = onResetFilters || onReset;
  const effectiveCount = activeFilterCount ?? activeCount ?? 0;

  // Automatically wire every FilterBox's existing onRefresh handler to the top Global Refresh button
  useGlobalRefreshListener(onRefresh);

  // ── 1. Inline Toolbar Bar Variant ('bar') ──
  if (variant === 'bar') {
    const barChildren = typeof children === 'function' ? children({ moreButton: null, isExpanded: false, hasVisibleScope: false }) : children;
    return (
      <div
        data-component="filter-box"
        className={`flex items-center gap-2 py-0.5 min-w-0 max-w-full flex-1 flex-wrap ${className}`}
      >
        <div className="flex items-center gap-2 flex-1 min-w-0 flex-wrap">
          {primaryRow || barChildren}
        </div>

        {hasActiveFilters && effectiveReset && (
          <button
            type="button"
            onClick={effectiveReset}
            className="px-2.5 py-1.5 rounded-xl text-xs font-semibold theme-bg-sub border-0 ring-0 theme-text-secondary hover:theme-text-primary transition flex items-center gap-1.5 cursor-pointer shrink-0 hover:theme-bg-elevated select-none outline-none"
            title={resolvedResetTitle}
          >
            <CloseIcon className="w-3 h-3 theme-accent" />
            <span>{resolvedResetLabel}</span>
            {effectiveCount > 0 && (
              <span className="w-4 h-4 rounded-full theme-bg-accent theme-accent-text text-[9px] font-bold flex items-center justify-center">
                {effectiveCount}
              </span>
            )}
          </button>
        )}
      </div>
    );
  }

  // ── 2. Full Multi-Row Card Box Variant ('card') ──
  const handleToggle = () => {
    const next = !isExpanded;
    if (storageKey && typeof window !== 'undefined') {
      try {
        localStorage.setItem(storageKey, String(next));
      } catch {}
    }
    if (onToggleExpanded) {
      onToggleExpanded(next);
    } else {
      setInternalExpanded(next);
    }
  };

  const hasSecondary = Boolean(secondaryRow);
  const hasActiveScopeItems =
    Array.isArray(scopeItems) && scopeItems.some((item) => item && Boolean(item.value));
  const hasVisibleScope = !isExpanded && (Boolean(scopeSummary) || hasActiveScopeItems);

  const renderMoreButton = (customClass = '') => {
    if (!collapsible || !hasSecondary) return null;
    return (
      <button
        type="button"
        onClick={handleToggle}
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl theme-bg-sub hover:theme-bg-elevated theme-text-secondary hover:theme-text-primary border-0 ring-0 transition-colors cursor-pointer active:scale-95 text-xs font-semibold select-none outline-none ${customClass}`}
        title={isExpanded ? resolvedHideMoreLabel : resolvedMoreLabel}
      >
        <span>{isExpanded ? resolvedHideMoreLabel : resolvedMoreLabel}</span>
        <ChevronIcon isOpen={isExpanded} className="w-3 h-3 theme-text-secondary" />
      </button>
    );
  };

  const renderResetButton = () => {
    const resolvedHasActiveFilters = hasActiveFilters || effectiveCount > 0;
    if (!resolvedHasActiveFilters || !effectiveReset) return null;
    return (
      <button
        type="button"
        onClick={effectiveReset}
        className="flex items-center gap-1 px-2.5 py-1 rounded-xl theme-bg-sub hover:theme-bg-elevated theme-text-secondary hover:theme-text-primary border-0 ring-0 transition-colors cursor-pointer text-xs font-semibold select-none outline-none"
        title={resolvedResetTitle}
      >
        <CloseIcon className="w-3 h-3 theme-accent" />
        <span>{resolvedResetLabel}</span>
        {effectiveCount > 0 && (
          <span className="w-4 h-4 rounded-full theme-bg-accent theme-accent-text text-[9px] font-bold flex items-center justify-center">
            {effectiveCount}
          </span>
        )}
      </button>
    );
  };

  const renderedChildren =
    typeof children === 'function'
      ? children({
          moreButton: renderMoreButton(),
          isExpanded,
          hasVisibleScope,
        })
      : children;

  const hasFooterControls =
    (collapsible && hasSecondary) ||
    Boolean(footerActions) ||
    Boolean(footerRightActions) ||
    Boolean(actionMenu) ||
    ((hasActiveFilters || effectiveCount > 0) && Boolean(effectiveReset));

  const content = (
    <>
      {/* 1. Primary Row (supports inline trailing actions when < 4 filters on wide containers) */}
      {primaryRow && inlineActions && !children && hasFooterControls ? (
        <div className="flex flex-col @[760px]:flex-row @[760px]:items-end @[760px]:justify-between gap-3 w-full min-w-0">
          <div className="w-full min-w-0 @[760px]:flex-1">{primaryRow}</div>
          <div className="flex items-center justify-between @[760px]:justify-end gap-2 shrink-0 flex-wrap select-none">
            <div className="flex items-center gap-2 flex-wrap">
              {footerActions}
              {renderResetButton()}
            </div>
            <div className="flex items-center gap-2 flex-wrap ms-auto @[760px]:ms-0">
              {footerRightActions}
              {renderMoreButton()}
              {actionMenu}
            </div>
          </div>
        </div>
      ) : (
        primaryRow && (
          <div className="w-full min-w-0">
            {primaryRow}
          </div>
        )
      )}

      {/* 2. Secondary Collapsible Row (Clean grid flow, zero border line separating primary and secondary) */}
      {hasSecondary && (!collapsible || isExpanded) && (
        <div className="w-full min-w-0 animate-fade-in">
          {secondaryRow}
        </div>
      )}

      {/* 3. Scope Summary Line (Visible ONLY when collapsed AND active scope items exist) */}
      {hasVisibleScope && (
        <div className="pt-1 flex items-center gap-1.5 flex-wrap min-w-0 text-xs font-medium theme-text-secondary animate-fade-in select-none">
          {scopeSummary ? (
            scopeSummary
          ) : (
            <FilterScopeChips items={scopeItems} scopeLabel={scopeLabel} />
          )}
        </div>
      )}

      {/* 4. Bottom Content / Children (Toolbars, Metrics, Routine Periods, etc.) */}
      {renderedChildren}

      {/* 5. Unified Action Bar: Left = [footerActions + Reset] | Right = [More Filters -> 3-Dot ActionMenu] */}
      {!children && !inlineActions && hasFooterControls && (
        <div className="pt-1.5 flex items-center justify-between gap-2 flex-wrap text-xs select-none animate-fade-in">
          <div className="flex items-center gap-2 flex-wrap">
            {footerActions}
            {renderResetButton()}
          </div>
          <div className="flex items-center gap-2 flex-wrap ms-auto">
            {footerRightActions}
            {renderMoreButton()}
            {actionMenu}
          </div>
        </div>
      )}
    </>
  );

  if (showCardWrapper) {
    return (
      <div
        data-component="filter-box"
        className={`@container p-3 sm:p-4 theme-radius-card theme-bg-surface theme-border-surface shadow-xs space-y-3 w-full min-w-0 ${className}`}
      >
        {content}
      </div>
    );
  }

  return (
    <div
      data-component="filter-box"
      className={`@container w-full min-w-0 space-y-3 ${className}`}
    >
      {content}
    </div>
  );
}

/**
 * Enterprise Reusable FilterBar
 * Inline toolbar variant powered by FilterBox
 */
export function FilterBar(props: FilterBoxProps) {
  return <FilterBox variant="bar" {...props} />;
}
