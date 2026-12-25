import React from 'react';
import FilterBox, {
  FILTER_GRID_4COL_CLASS,
  type FilterBoxScopeItem,
} from '@/components/ui/FilterBox';
import ViewModeToggle from '@/components/ui/ViewModeToggle';
import { useRoutineCurriculumTranslation } from '../locales';

export interface RoutineCurriculumToolbarProps {
  searchQuery?: string;
  onSearchChange?: (val: string) => void;
  showSearch?: boolean;
  searchLabel?: string;
  searchPlaceholder?: string;
  primaryFilters?: React.ReactNode;
  secondaryFilters?: React.ReactNode;
  primaryGridClassName?: string;
  secondaryGridClassName?: string;
  scopeItems?: FilterBoxScopeItem[];
  hasActiveFilters?: boolean;
  activeFilterCount?: number;
  onResetFilters?: () => void;
  viewMode?: 'table' | 'grid' | 'card';
  onViewModeChange?: (mode: 'table' | 'grid') => void;
  onRefresh?: () => void;
  loading?: boolean;
  totalCount: number;
  entityName: string;
  storageKey?: string;
  rightActions?: React.ReactNode;
}

/**
 * Container-responsive FilterBox + ViewModeToggle + Refresh toolbar
 * shared across Curriculum & Subjects, Period Slots, and Class Routines.
 */
export default function RoutineCurriculumToolbar({
  primaryFilters,
  secondaryFilters,
  primaryGridClassName = FILTER_GRID_4COL_CLASS,
  secondaryGridClassName = FILTER_GRID_4COL_CLASS,
  scopeItems = [],
  hasActiveFilters = false,
  activeFilterCount = 0,
  onResetFilters,
  viewMode,
  onViewModeChange,
  totalCount,
  entityName,
  storageKey,
  rightActions,
}: RoutineCurriculumToolbarProps) {
  const { t, formatNumber } = useRoutineCurriculumTranslation();

  const normalizedViewMode: 'table' | 'grid' =
    viewMode === 'table' ? 'table' : 'grid';

  return (
    <FilterBox
      variant="card"
      showCardWrapper={true}
      collapsible={Boolean(secondaryFilters)}
      defaultExpanded={false}
      inlineActions={!secondaryFilters && !rightActions}
      storageKey={storageKey}
      hasActiveFilters={hasActiveFilters}
      activeFilterCount={activeFilterCount}
      onResetFilters={onResetFilters}
      resetLabel={t('resetFilters', 'Reset')}
      moreLabel={t('moreFilters', 'More Filters')}
      hideMoreLabel={t('hideFilters', 'Hide Filters')}
      scopeItems={scopeItems}
      className="!rounded-3xl p-3 @[520px]:p-4"
      primaryRow={
        <div className={primaryGridClassName}>
          {primaryFilters}
        </div>
      }
      secondaryRow={
        secondaryFilters ? (
          <div className={`${secondaryGridClassName} pt-1`}>
            {secondaryFilters}
          </div>
        ) : undefined
      }
      footerActions={
        <div className="flex flex-wrap items-center gap-2">
          {rightActions}
          {onViewModeChange && (
            <ViewModeToggle
              viewMode={normalizedViewMode}
              onChange={onViewModeChange}
              tableLabel={t('tableView', 'Table View')}
              cardsLabel={t('cardsView', 'Cards View')}
            />
          )}
        </div>
      }
    />
  );
}
