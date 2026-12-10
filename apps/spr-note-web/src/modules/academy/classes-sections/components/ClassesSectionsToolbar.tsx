import React, { useMemo } from 'react';
import FilterBox, { type FilterBoxScopeItem } from '@/components/ui/FilterBox';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import IconButton from '@/components/ui/IconButton';
import ViewModeToggle from '@/components/ui/ViewModeToggle';
import { BookOpenIcon, RefreshIcon } from '@/components/ui/Icons';
import { ClassSelect, DepartmentSelect, SectionSelect } from '@/components/selectors';
import { useClassesSectionsTranslation } from '../locales';
import type { AcademicClass, AcademicDepartment, AcademicSection } from '../types';

export interface ClassesSectionsToolbarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  searchPlaceholder?: string;
  searchLabel?: string;
  viewMode: 'table' | 'grid' | 'card';
  onViewModeChange: (mode: 'table' | 'card') => void;
  trackingFilter?: {
    value: string;
    onChange: (preset: string) => void;
  };
  departmentFilter?: {
    value: string;
    onChange: (deptId: string) => void;
    departments?: AcademicDepartment[];
  };
  classFilter?: {
    value: string;
    onChange: (classId: string) => void;
    classes?: AcademicClass[];
  };
  sectionFilter?: {
    value: string;
    onChange: (sectionId: string) => void;
    sections?: AcademicSection[];
    classId?: string | null;
  };
  onRefresh?: () => void;
  loading?: boolean;
  onResetFilters?: () => void;
  totalCount: number;
  entityName: string;
}

/**
 * ClassesSectionsToolbar
 * Container-responsive FilterBox + Search + Cascade Selectors + ViewModeToggle + Refresh toolbar
 * shared across Departments, Classes, Sections, and Groups tabs.
 */
export default function ClassesSectionsToolbar({
  searchQuery,
  onSearchChange,
  searchPlaceholder,
  searchLabel,
  viewMode,
  onViewModeChange,
  trackingFilter,
  departmentFilter,
  classFilter,
  sectionFilter,
  onRefresh,
  loading = false,
  onResetFilters,
  totalCount,
  entityName,
}: ClassesSectionsToolbarProps) {
  const { t, formatNumber } = useClassesSectionsTranslation();

  const filterCount =
    1 + // Search field is always present in the primary grid
    (trackingFilter ? 1 : 0) +
    (departmentFilter ? 1 : 0) +
    (classFilter ? 1 : 0) +
    (sectionFilter ? 1 : 0);

  const primaryGridClass =
    filterCount >= 4
      ? 'grid-cols-1 @[480px]:grid-cols-2 @[920px]:grid-cols-4'
      : filterCount === 3
        ? 'grid-cols-1 @[520px]:grid-cols-2 @[860px]:grid-cols-3'
        : filterCount === 2
          ? 'grid-cols-1 @[520px]:grid-cols-2'
          : 'grid-cols-1';

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (searchQuery.trim()) count += 1;
    if (trackingFilter && trackingFilter.value !== 'ALL') count += 1;
    if (departmentFilter && departmentFilter.value !== 'ALL') count += 1;
    if (classFilter && classFilter.value !== 'ALL') count += 1;
    if (sectionFilter && sectionFilter.value !== 'ALL') count += 1;
    return count;
  }, [searchQuery, trackingFilter, departmentFilter, classFilter, sectionFilter]);

  const hasActiveFilters = activeFilterCount > 0;

  const scopeItems = useMemo<FilterBoxScopeItem[]>(() => {
    const items: FilterBoxScopeItem[] = [];
    if (searchQuery.trim()) {
      items.push({ label: t('searchLabel', 'Search'), value: `"${searchQuery.trim()}"` });
    }
    if (trackingFilter && trackingFilter.value !== 'ALL') {
      items.push({
        label: t('trackingPreset', 'Tracking'),
        value:
          trackingFilter.value === 'PROGRESS'
            ? t('progressAssessment', 'Progress Assessment')
            : t('classAssessment', 'Class Assessment'),
      });
    }
    if (departmentFilter && departmentFilter.value !== 'ALL') {
      const matched = departmentFilter.departments?.find(
        (d) => String(d.id) === String(departmentFilter.value)
      );
      if (matched) items.push({ label: t('department', 'Department'), value: matched.name });
    }
    if (classFilter && classFilter.value !== 'ALL') {
      const matched = classFilter.classes?.find(
        (c) => String(c.id) === String(classFilter.value)
      );
      if (matched) items.push({ label: t('class', 'Class'), value: matched.name });
    }
    if (sectionFilter && sectionFilter.value !== 'ALL') {
      const matched = sectionFilter.sections?.find(
        (s) => String(s.id) === String(sectionFilter.value)
      );
      if (matched) {
        items.push({
          label: t('section', 'Section'),
          value: matched.section_name || matched.name,
        });
      }
    }
    return items;
  }, [searchQuery, trackingFilter, departmentFilter, classFilter, sectionFilter, t]);

  const trackingOptions = useMemo(
    () => [
      { value: 'ALL', label: t('allTrackingPresets', 'All Presets') },
      { value: 'PROGRESS', label: t('progressAssessment', 'Progress Assessment') },
      { value: 'CLASS', label: t('classAssessment', 'Class Assessment') },
    ],
    [t]
  );

  const normalizedViewMode: 'table' | 'grid' =
    viewMode === 'card' || viewMode === 'grid' ? 'grid' : 'table';

  const resolvedSearchLabel = searchLabel || t('searchRecords', `Search ${entityName}`);

  return (
    <FilterBox
      variant="card"
      showCardWrapper={true}
      collapsible={false}
      hasActiveFilters={hasActiveFilters}
      activeFilterCount={activeFilterCount}
      onResetFilters={onResetFilters}
      resetLabel={t('resetFilters', 'Reset')}
      scopeItems={scopeItems}
      className="!rounded-3xl p-3 @[520px]:p-4"
      primaryRow={
        <div className={`grid ${primaryGridClass} gap-2.5 w-full items-end`}>
          <div className="min-w-0 w-full">
            <CustomInput
              label={resolvedSearchLabel}
              type="search"
              size="md"
              variant="app"
              value={searchQuery}
              onChange={onSearchChange}
              placeholder={searchPlaceholder}
              clearable={true}
            />
          </div>

          {trackingFilter && (
            <div className="min-w-0 w-full">
              <CustomSelect
                label={t('trackingPreset', 'Tracking Preset')}
                value={trackingFilter.value}
                onChange={(val: string) => trackingFilter.onChange(val || 'ALL')}
                options={trackingOptions}
                icon={BookOpenIcon}
                size="md"
              />
            </div>
          )}

          {departmentFilter && (
            <div className="min-w-0 w-full">
              <DepartmentSelect
                label={t('department', 'Department')}
                placeholder={t('allDepartments', 'All Departments')}
                departments={departmentFilter.departments}
                value={departmentFilter.value}
                onChange={(val: string) => departmentFilter.onChange(val)}
                allowAll={true}
                allLabel={t('allDepartments', 'All Departments')}
                allValue="ALL"
                size="md"
              />
            </div>
          )}

          {classFilter && (
            <div className="min-w-0 w-full">
              <ClassSelect
                label={t('class', 'Class')}
                placeholder={t('allClasses', 'All Classes')}
                classes={classFilter.classes}
                value={classFilter.value}
                onChange={(val: string) => classFilter.onChange(val)}
                allowAll={true}
                allLabel={t('allClasses', 'All Classes')}
                allValue="ALL"
                size="md"
              />
            </div>
          )}

          {sectionFilter && (
            <div className="min-w-0 w-full">
              <SectionSelect
                label={t('section', 'Section')}
                placeholder={t('allSections', 'All Sections')}
                sections={sectionFilter.sections}
                classId={sectionFilter.classId}
                value={sectionFilter.value}
                onChange={(val: string) => sectionFilter.onChange(val)}
                allowAll={true}
                allLabel={t('allSections', 'All Sections')}
                allValue="ALL"
                size="md"
              />
            </div>
          )}
        </div>
      }
    >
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

        <div className="flex items-center gap-2 ml-auto shrink-0">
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

          <ViewModeToggle
            viewMode={normalizedViewMode}
            onChange={(mode) => onViewModeChange(mode === 'grid' ? 'card' : 'table')}
            tableLabel={t('tableView', 'Table View')}
            cardsLabel={t('cardsView', 'Cards View')}
          />
        </div>
      </div>
    </FilterBox>
  );
}
