import React, { useMemo } from 'react';
import FilterBox, {
  FILTER_GRID_4COL_CLASS,
  FILTER_GRID_COMPACT_CLASS,
  type FilterBoxScopeItem,
} from '@/components/ui/FilterBox';
import CustomSelect from '@/components/ui/CustomSelect';
import ViewModeToggle from '@/components/ui/ViewModeToggle';
import { BookOpenIcon } from '@/components/ui/Icons';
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
    (trackingFilter ? 1 : 0) +
    (departmentFilter ? 1 : 0) +
    (classFilter ? 1 : 0) +
    (sectionFilter ? 1 : 0);

  const primaryGridClass =
    filterCount >= 3 ? FILTER_GRID_4COL_CLASS : FILTER_GRID_COMPACT_CLASS;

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

  return (
    <FilterBox
      variant="card"
      showCardWrapper={true}
      collapsible={false}
      inlineActions={filterCount < 4}
      hasActiveFilters={hasActiveFilters}
      activeFilterCount={activeFilterCount}
      onResetFilters={onResetFilters}
      resetLabel={t('resetFilters', 'Reset')}
      scopeItems={scopeItems}
      className="!rounded-3xl p-3 @[520px]:p-4"
      footerActions={
        <ViewModeToggle
          viewMode={normalizedViewMode}
          onChange={(mode) => onViewModeChange(mode === 'grid' ? 'card' : 'table')}
          tableLabel={t('tableView', 'Table View')}
          cardsLabel={t('cardsView', 'Cards View')}
        />
      }
      primaryRow={
        <div className={primaryGridClass}>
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
    />
  );
}
