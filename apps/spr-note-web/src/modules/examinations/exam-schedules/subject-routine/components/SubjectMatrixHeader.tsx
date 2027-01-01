import React, { useMemo } from 'react';
import CustomSelect from '../../../../../components/ui/CustomSelect';
import CustomButton from '../../../../../components/ui/CustomButton';
import ActionMenu from '../../../../../components/ui/ActionMenu';
import FilterBox, {
  FILTER_GRID_4COL_CLASS,
  FILTER_GRID_COMPACT_CLASS,
} from '../../../../../components/ui/FilterBox';
import { DepartmentSelect, ClassSelect, TeacherSelect } from '../../../../../components/selectors';
import TimetableLensSelector, { LENS_MODES } from '../../../../../components/common/TimetableMatrixGrid/TimetableLensSelector';
import {
  SparklesIcon,
  CalendarIcon,
  UserCheckIcon,
  TrashIcon,
  Squares2X2Icon,
  TableIcon,
} from '../../../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../../../locales';
import { SubjectMatrixHeaderProps, ActionMenuItem } from '../types';

/**
 * SubjectMatrixHeader
 * Modern Borderless Soft-Surface FilterBox header for Subject Exam Routine Matrix,
 * Routine Studio, and Invigilation Schedule.
 * - Zero local search bars (delegated to Global Search Ctrl+K)
 * - Strictly borderless & container-query responsive (Rule 14 & Rule 17)
 */
export default function SubjectMatrixHeader({
  examOptions = [],
  selectedExamId = '',
  setSelectedExamId,
  viewMode = 'table',
  onToggleViewMode,
  onViewModeChange,
  onAutoPopulate,
  autoPopulateLabel,
  autoPopulateTitle,
  actionMenuItems,
  rightActions,
  setSearchQuery,
  showDepartmentFilter = true,
  filterDepartmentId = 'ALL',
  setFilterDepartmentId,
  showClassFilter = true,
  filterClassId = 'ALL',
  setFilterClassId,
  showExamDateFilter = true,
  filterExamDate = 'ALL',
  setFilterExamDate,
  showTeacherFilter = true,
  teacherLabel,
  filterTeacherId = 'ALL',
  setFilterTeacherId,
  dateFilterOptions = [],
  allAvailableClasses = [],
  selectedCount = 0,
  onBulkDelete,
  inlineSessionSelector = true,
  activeLens = LENS_MODES.ALL,
  setActiveLens,
}: SubjectMatrixHeaderProps) {
  const { t, formatNumber } = useExamSchedulesTranslation();
  const isTableMode = viewMode === 'table';

  const resolvedTeacherLabel = teacherLabel || t('examiner', 'Examiner');

  const menuItems = useMemo<ActionMenuItem[]>(() => {
    if (actionMenuItems && actionMenuItems.length > 0) {
      return actionMenuItems;
    }
    return [];
  }, [actionMenuItems]);

  const isFilterActive = isTableMode
    ? Boolean(
        (showDepartmentFilter && filterDepartmentId && filterDepartmentId !== 'ALL') ||
        (showClassFilter && filterClassId && filterClassId !== 'ALL') ||
        (showExamDateFilter && filterExamDate && filterExamDate !== 'ALL') ||
        (showTeacherFilter && filterTeacherId && filterTeacherId !== 'ALL')
      )
    : Boolean(
        (filterDepartmentId && filterDepartmentId !== 'ALL') ||
        (filterClassId && filterClassId !== 'ALL')
      );

  const activeFilterCount = [
    Boolean(showDepartmentFilter && filterDepartmentId && filterDepartmentId !== 'ALL'),
    Boolean(showClassFilter && filterClassId && filterClassId !== 'ALL'),
    Boolean(showExamDateFilter && filterExamDate && filterExamDate !== 'ALL' && isTableMode),
    Boolean(showTeacherFilter && filterTeacherId && filterTeacherId !== 'ALL' && isTableMode),
  ].filter(Boolean).length;

  const visibleFilterCount = [
    inlineSessionSelector,
    showDepartmentFilter,
    showClassFilter,
    isTableMode && showExamDateFilter,
    isTableMode && showTeacherFilter,
  ].filter(Boolean).length;

  const handleResetFilters = () => {
    if (setSearchQuery) setSearchQuery('');
    if (setFilterDepartmentId) setFilterDepartmentId('ALL');
    if (setFilterClassId) setFilterClassId('ALL');
    if (setFilterExamDate) setFilterExamDate('ALL');
    if (setFilterTeacherId) setFilterTeacherId('ALL');
  };

  const sessionSelector = (
    <CustomSelect
      label={t('activeExamSession', 'Active Examination Session')}
      options={examOptions}
      value={selectedExamId}
      onChange={(val: string) => setSelectedExamId?.(val)}
      placeholder={t('selectExamSession', 'Select Examination Session...')}
      size="md"
      required
    />
  );

  const filterControls = (
    <>
      {showDepartmentFilter && (
        <DepartmentSelect
          label={t('department', 'Department')}
          value={filterDepartmentId}
          allowAll={true}
          allValue="ALL"
          allLabel={t('allDepartments', 'All Departments')}
          placeholder={t('allDepartments', 'All Departments')}
          size="md"
          onChange={(val: string) => setFilterDepartmentId?.(val || 'ALL')}
        />
      )}

      {showClassFilter && (
        <ClassSelect
          label={t('classLabel', 'Class')}
          value={filterClassId}
          departmentId={filterDepartmentId !== 'ALL' ? filterDepartmentId : ''}
          classes={allAvailableClasses}
          allowAll={true}
          allValue="ALL"
          allLabel={t('allClasses', 'All Classes')}
          placeholder={t('allClasses', 'All Classes')}
          size="md"
          onChange={(val: string) => setFilterClassId?.(val || 'ALL')}
        />
      )}

      {isTableMode && showExamDateFilter && (
        <CustomSelect
          label={t('examDate', 'Exam Date')}
          value={filterExamDate}
          options={dateFilterOptions}
          icon={CalendarIcon}
          placeholder={t('allExamDates', 'All Exam Dates')}
          size="md"
          onChange={(val: string) => setFilterExamDate?.(val || 'ALL')}
        />
      )}

      {isTableMode && showTeacherFilter && (
        <TeacherSelect
          label={resolvedTeacherLabel}
          value={filterTeacherId}
          allowAll={true}
          allValue="ALL"
          allLabel={
            resolvedTeacherLabel === t('invigilator', 'Invigilator')
              ? t('allInvigilators', 'All Invigilators')
              : t('allExaminers', 'All Examiners')
          }
          placeholder={
            resolvedTeacherLabel === t('invigilator', 'Invigilator')
              ? t('allInvigilators', 'All Invigilators')
              : t('allExaminers', 'All Examiners')
          }
          icon={UserCheckIcon}
          size="md"
          onChange={(val: string) => setFilterTeacherId?.(val || 'ALL')}
        />
      )}
    </>
  );

  const footerLeftControls = (
    <>
      {!isTableMode && setActiveLens && (
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] font-bold uppercase tracking-wider theme-text-secondary shrink-0">
            {t('routineDisplayLabel', 'Show:')}
          </span>
          <TimetableLensSelector
            activeLens={activeLens}
            onChange={setActiveLens}
          />
        </div>
      )}

      {selectedCount > 0 && isTableMode && (
        <div className="flex items-center gap-2 px-2.5 py-1 rounded-xl theme-bg-danger-soft border-0 theme-danger animate-fade-in text-xs font-semibold shadow-2xs">
          <span className="font-bold font-mono">
            {t('selectedCount', '{count} selected', { count: formatNumber(selectedCount) })}
          </span>
          <button
            type="button"
            onClick={onBulkDelete}
            className="p-1 rounded-lg hover:bg-black/10 theme-danger border-0 transition-colors cursor-pointer"
            title={t('deleteSelectedRoutines', 'Delete Selected Subject Routines')}
          >
            <TrashIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </>
  );

  const footerRightControls = (
    <>
      {onAutoPopulate && (
        <CustomButton
          type="button"
          variant="app"
          size="sm"
          icon={SparklesIcon}
          onClick={onAutoPopulate}
          title={autoPopulateTitle || t('autoPopulate', 'Auto-Populate')}
          className="border-0 ring-0"
        >
          {autoPopulateLabel || t('autoPopulate', 'Auto-Populate')}
        </CustomButton>
      )}

      {onViewModeChange ? (
        <div className="inline-flex items-center p-0.5 rounded-xl theme-bg-app border-0 gap-0.5">
          {[
            { id: 'table' as const, label: t('routineViewTable', 'List View'), icon: TableIcon },
            { id: 'studio' as const, label: t('routineViewMatrix', 'Board View'), icon: Squares2X2Icon },
            { id: 'timeline' as const, label: t('routineViewTimeline', 'Daily View'), icon: CalendarIcon },
          ].map((mode) => {
            const Icon = mode.icon;
            const isActive = viewMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => onViewModeChange(mode.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border-0 transition-all cursor-pointer ${
                  isActive
                    ? 'theme-bg-surface theme-accent shadow-2xs'
                    : 'bg-transparent theme-text-secondary hover:theme-text-primary'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{mode.label}</span>
              </button>
            );
          })}
        </div>
      ) : onToggleViewMode ? (
        <CustomButton
          type="button"
          variant="app"
          size="sm"
          icon={!isTableMode ? TableIcon : Squares2X2Icon}
          onClick={onToggleViewMode}
          className="border-0 ring-0"
        >
          {!isTableMode
            ? t('matrixTable', 'List View')
            : t('routineGenerator', 'Board View')}
        </CustomButton>
      ) : null}

      {rightActions}
    </>
  );

  const hasLeftControls =
    Boolean(!isTableMode && setActiveLens) || Boolean(selectedCount > 0 && isTableMode);

  const hasRightControls =
    Boolean(onAutoPopulate) ||
    Boolean(onViewModeChange) ||
    Boolean(onToggleViewMode) ||
    Boolean(rightActions);

  return (
    <FilterBox
      className="print:hidden"
      inlineActions={false}
      hasActiveFilters={isFilterActive}
      activeFilterCount={activeFilterCount}
      onResetFilters={handleResetFilters}
      resetLabel={t('reset', 'Reset')}
      footerActions={hasLeftControls ? footerLeftControls : undefined}
      footerRightActions={hasRightControls ? footerRightControls : undefined}
      actionMenu={
        menuItems.length > 0 ? (
          <ActionMenu
            items={menuItems}
            align="right"
            size="sm"
            variant="ghost"
            ariaLabel={t('moreOptions', 'More Options')}
            menuClassName="w-48"
          />
        ) : undefined
      }
      primaryRow={
        <div className="space-y-3 w-full">
          {!inlineSessionSelector && (
            <div className="w-full @[640px]:max-w-sm">
              {sessionSelector}
            </div>
          )}

          <div
            className={
              visibleFilterCount <= 2
                ? FILTER_GRID_COMPACT_CLASS
                : visibleFilterCount === 3
                ? 'grid grid-cols-2 @[760px]:grid-cols-3 gap-3 w-full items-end'
                : visibleFilterCount >= 5
                ? 'grid grid-cols-2 @[760px]:grid-cols-3 @[1020px]:grid-cols-5 gap-3 w-full items-end'
                : FILTER_GRID_4COL_CLASS
            }
          >
            {inlineSessionSelector && sessionSelector}
            {filterControls}
          </div>
        </div>
      }
    />
  );
}
