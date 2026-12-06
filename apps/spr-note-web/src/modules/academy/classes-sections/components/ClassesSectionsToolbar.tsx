import React from 'react';
import DataViewToolbar from '@/components/ui/DataViewToolbar';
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
  totalCount: number;
  entityName: string;
}

/**
 * ClassesSectionsToolbar
 * Container-responsive filter & search toolbar for Departments, Classes, Sections, and Groups.
 */
export default function ClassesSectionsToolbar({
  searchQuery,
  onSearchChange,
  searchPlaceholder,
  searchLabel,
  viewMode,
  onViewModeChange,
  departmentFilter,
  classFilter,
  sectionFilter,
  totalCount,
  entityName,
}: ClassesSectionsToolbarProps) {
  const { t } = useClassesSectionsTranslation();

  const filterCount =
    (departmentFilter ? 1 : 0) + (classFilter ? 1 : 0) + (sectionFilter ? 1 : 0);

  const filterGridClass =
    filterCount >= 3
      ? 'grid-cols-1 @[480px]:grid-cols-2 @[760px]:grid-cols-3'
      : filterCount === 2
        ? 'grid-cols-1 @[480px]:grid-cols-2'
        : 'grid-cols-1';

  const filterElement =
    filterCount > 0 ? (
      <div className={`grid ${filterGridClass} gap-2.5 w-full items-end`}>
        {departmentFilter && (
          <div className="min-w-[180px] w-full">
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
          <div className="min-w-[180px] w-full">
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
          <div className="min-w-[180px] w-full">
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
    ) : undefined;

  const resolvedSearchLabel = searchLabel || `Search ${entityName || 'Records'}`;

  return (
    <DataViewToolbar
      searchLabel={resolvedSearchLabel}
      searchQuery={searchQuery}
      onSearchChange={onSearchChange}
      searchPlaceholder={searchPlaceholder}
      filterElement={filterElement}
      viewMode={viewMode === 'card' || viewMode === 'grid' ? 'grid' : 'table'}
      onToggleViewMode={(mode) => onViewModeChange(mode === 'grid' ? 'card' : 'table')}
      totalCount={totalCount}
      itemLabel={entityName.toLowerCase()}
    />
  );
}
