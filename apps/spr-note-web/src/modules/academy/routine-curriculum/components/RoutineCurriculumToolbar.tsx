import React from 'react';
import FilterBox, { type FilterBoxScopeItem } from '@/components/ui/FilterBox';
import CustomInput from '@/components/ui/custom-input';
import IconButton from '@/components/ui/IconButton';
import ViewModeToggle from '@/components/ui/ViewModeToggle';
import { RefreshIcon } from '@/components/ui/Icons';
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
  searchQuery = '',
  onSearchChange,
  showSearch = true,
  searchLabel,
  searchPlaceholder = 'Search...',
  primaryFilters,
  secondaryFilters,
  primaryGridClassName = 'grid-cols-1 @[520px]:grid-cols-2 @[880px]:grid-cols-4',
  secondaryGridClassName = 'grid-cols-1 @[520px]:grid-cols-2 @[880px]:grid-cols-3',
  scopeItems = [],
  hasActiveFilters = false,
  activeFilterCount = 0,
  onResetFilters,
  viewMode,
  onViewModeChange,
  onRefresh,
  loading = false,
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
      storageKey={storageKey}
      hasActiveFilters={hasActiveFilters}
      activeFilterCount={activeFilterCount}
      onResetFilters={onResetFilters}
      resetLabel={t('resetFilters', 'Reset')}
      scopeItems={scopeItems}
      className="!rounded-3xl p-3 @[520px]:p-4"
      primaryRow={
        <div className={`grid ${primaryGridClassName} gap-2.5 w-full items-end`}>
          {showSearch && onSearchChange && (
            <div className="min-w-0 w-full">
              <CustomInput
                label={searchLabel || t('searchLabel', 'Search')}
                type="search"
                size="md"
                variant="app"
                value={searchQuery}
                onChange={onSearchChange}
                placeholder={searchPlaceholder}
                clearable={true}
              />
            </div>
          )}
          {primaryFilters}
        </div>
      }
      secondaryRow={
        secondaryFilters ? (
          <div className={`grid ${secondaryGridClassName} gap-2.5 w-full items-end pt-1`}>
            {secondaryFilters}
          </div>
        ) : undefined
      }
    >
      {({ moreButton }) => (
        <div className="pt-1 flex flex-wrap items-center justify-between gap-2.5 w-full min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold theme-text-secondary">
            <span>
              {t('showing', 'Showing')}{' '}
              <strong className="theme-text-primary font-bold font-mono">
                {formatNumber(totalCount)}
              </strong>{' '}
              {entityName}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 ml-auto shrink-0">
            {moreButton}
            {rightActions}

            {onRefresh && (
              <IconButton
                icon={RefreshIcon}
                size="md"
                variant="sub"
                loading={loading}
                disabled={loading}
                onClick={onRefresh}
                title={t('refreshData', 'Refresh Data')}
                ariaLabel={t('refreshData', 'Refresh Data')}
                className="shrink-0"
              />
            )}

            {onViewModeChange && (
              <ViewModeToggle
                viewMode={normalizedViewMode}
                onChange={onViewModeChange}
                tableLabel={t('tableView', 'Table View')}
                cardsLabel={t('cardsView', 'Cards View')}
              />
            )}
          </div>
        </div>
      )}
    </FilterBox>
  );
}
