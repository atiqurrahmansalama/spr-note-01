import React, { useMemo } from 'react';
import CustomSelect from '../../../../../components/ui/CustomSelect';
import CustomButton from '../../../../../components/ui/CustomButton';
import CustomCheckbox from '../../../../../components/ui/CustomCheckbox';
import EmptyState from '../../../../../components/ui/EmptyState';
import { DrawerSection } from '../../../../../components/layout';
import {
  AcademicCapIcon,
  AlertCircleIcon,
  BuildingLibraryIcon,
  CheckIcon,
  CalendarIcon,
  DepartmentIcon,
  RefreshIcon,
} from '../../../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../../../locales';
import { countDateSpanDays } from '../../utils/examScheduleUtils';
import { ExamClassesSectionProps } from '../types';
import { ExamFormToggleCard } from './ExamFormToggleCard';
import ExamShiftsAndDatesFields from './ExamShiftsAndDatesFields';

/**
 * ExamClassesSection
 * Step 2: Live Scope Summary, Target Departments, Classes with department context,
 * and independent Multi-Department Date Windows.
 */
export default function ExamClassesSection({
  departmentOptions = [],
  departmentId = 'ALL',
  onDepartmentChange,
  visibleClasses = [],
  targetClassIds = [],
  onClassToggle,
  onSelectAllClasses,
  isMultiDepartmentSchedule = false,
  onMultiDepartmentScheduleToggle,
  departmentSchedules = [],
  onDepartmentScheduleToggleEnabled,
  onDepartmentScheduleChange,
  onDepartmentAddShift,
  onDepartmentRemoveShift,
  onDepartmentShiftChange,
  onDepartmentReset,
  weekendDayIndexes = [],
  globalStartDate = '',
  globalEndDate = '',
  globalPrepStartDate = '',
  globalPrepEndDate = '',
  globalShifts = [],
  errorMessage,
  departmentScheduleErrors,
}: ExamClassesSectionProps) {
  const { t, formatNumber } = useExamSchedulesTranslation();

  const visibleSelectedCount = visibleClasses.filter((c) =>
    targetClassIds.some((id) => String(id) === String(c.value))
  ).length;
  const allVisibleSelected =
    visibleClasses.length > 0 && visibleSelectedCount === visibleClasses.length;

  const selectedDepartmentsCount = useMemo(() => {
    const arr = Array.isArray(departmentId) ? departmentId : [departmentId];
    if (arr.includes('ALL') || arr.length === 0) {
      return departmentOptions.filter((d) => d.value && d.value !== 'ALL').length;
    }
    return arr.length;
  }, [departmentId, departmentOptions]);

  const distinctDeptCountInClasses = useMemo(() => {
    const set = new Set(visibleClasses.map((c) => c.departmentName).filter(Boolean));
    return set.size;
  }, [visibleClasses]);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Scope Quick Summary Strip */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="p-3 rounded-2xl theme-bg-surface border-0 shadow-2xs text-start">
          <div className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary">
            {t('examFormScopeDeptsLabel', 'Departments')}
          </div>
          <div className="text-sm font-bold theme-text-primary mt-0.5 font-mono">
            {formatNumber(selectedDepartmentsCount, { useGrouping: false })}
          </div>
        </div>
        <div className="p-3 rounded-2xl theme-bg-surface border-0 shadow-2xs text-start">
          <div className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary">
            {t('examFormScopeClassesLabel', 'Classes')}
          </div>
          <div className="text-sm font-bold theme-accent mt-0.5 font-mono">
            {formatNumber(visibleSelectedCount, { useGrouping: false })} /{' '}
            {formatNumber(visibleClasses.length, { useGrouping: false })}
          </div>
        </div>
      </div>

      {/* Sub-Section 1: Target Department Scope */}
      <DrawerSection
        icon={BuildingLibraryIcon}
        title={t('examFormDeptScopeTitle', 'Target Department Scope')}
        className="!pt-0"
      >
        <CustomSelect
          label={false}
          options={departmentOptions}
          value={departmentId}
          onChange={onDepartmentChange}
          multiple={true}
          placeholder={t('examFormDeptScopePlaceholder', 'Select departments...')}
        />
      </DrawerSection>

      {/* Sub-Section 2: Participating Classes Selection */}
      <DrawerSection
        icon={AcademicCapIcon}
        title={t('examFormClassesTitle', 'Participating Classes')}
        badge={t('examFormClassesSelectedCount', '{selected} / {total} Selected', {
          selected: formatNumber(visibleSelectedCount, { useGrouping: false }),
          total: formatNumber(visibleClasses.length, { useGrouping: false }),
        })}
        headerRight={
          visibleClasses.length > 0 ? (
            <CustomButton
              type="button"
              variant="app"
              size="xs"
              onClick={onSelectAllClasses}
            >
              {allVisibleSelected
                ? t('examFormDeselectAll', 'Deselect All')
                : t('examFormSelectAll', 'Select All')}
            </CustomButton>
          ) : undefined
        }
      >

        {errorMessage && (
          <div className="p-3 rounded-2xl theme-bg-danger-soft theme-danger text-xs font-medium flex items-center gap-2">
            <AlertCircleIcon className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {visibleClasses.length === 0 ? (
          <EmptyState
            icon={AcademicCapIcon}
            iconVariant="default"
            title={t('examFormNoClassesTitle', 'No Academy Classes Found')}
            description={t(
              'examFormNoClassesDesc',
              'Please configure classes in the Academy module first.'
            )}
            variant="minimal"
            size="sm"
            className="rounded-3xl theme-bg-surface"
          />
        ) : (
          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pe-1">
            {visibleClasses.map((c) => {
              const isSelected = targetClassIds.some(
                (id) => String(id) === String(c.value)
              );
              return (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => onClassToggle(c.value)}
                  className={`group p-3.5 rounded-2xl border-0 ring-0 transition-all duration-150 cursor-pointer flex items-center justify-between gap-2.5 select-none text-start active:scale-[0.98] ${
                    isSelected
                      ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25'
                      : 'theme-bg-surface hover:theme-bg-elevated/40 shadow-2xs'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                        isSelected
                          ? 'theme-bg-surface theme-accent'
                          : 'theme-bg-app theme-text-secondary'
                      }`}
                    >
                      <AcademicCapIcon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span
                        className={`text-xs font-bold truncate block transition-colors ${
                          isSelected
                            ? 'theme-text-primary'
                            : 'theme-text-secondary group-hover:theme-text-primary'
                        }`}
                      >
                        {c.label}
                      </span>
                      {distinctDeptCountInClasses > 1 && c.departmentName && (
                        <span className="text-[10px] theme-text-secondary truncate block mt-0.5">
                          {c.departmentName}
                        </span>
                      )}
                    </div>
                  </div>

                  {isSelected ? (
                    <span className="w-5 h-5 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shadow-xs shrink-0">
                      <CheckIcon className="w-3 h-3 stroke-[2.75]" />
                    </span>
                  ) : (
                    <span className="w-5 h-5 rounded-full theme-bg-app shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </DrawerSection>

      {/* Sub-Section 3: Multi-Department Date Windows */}
      <DrawerSection
        icon={CalendarIcon}
        title={t('examFormDeptWindowsTitle', 'Department Exam Date Windows')}
        subtitle={t(
          'examFormDeptWindowsSub',
          'Assign independent start and end dates for each department'
        )}
      >

        <ExamFormToggleCard
          title={t(
            'examFormDeptWindowsToggleTitle',
            'Enable Department-Specific Date Windows'
          )}
          description={t(
            'examFormDeptWindowsToggleDesc',
            'Override the main term dates for individual departments when needed.'
          )}
          checked={isMultiDepartmentSchedule}
          onChange={onMultiDepartmentScheduleToggle}
        />

        {isMultiDepartmentSchedule && (
          <div className="space-y-2.5 pt-1 animate-fade-in">
            {departmentSchedules.length === 0 ? (
              <EmptyState
                icon={DepartmentIcon}
                description={t(
                  'examFormNoDeptsSelected',
                  'No departments selected. Select departments or participating classes above.'
                )}
                variant="minimal"
                size="compact"
                className="rounded-3xl theme-bg-surface"
              />
            ) : (
              departmentSchedules.map((ds) => {
                const isEnabled = Boolean(ds.enabled);
                const effStart = ds.startDate || globalStartDate;
                const effEnd = ds.endDate || globalEndDate;
                const effPrepStart = ds.prepStartDate ?? globalPrepStartDate ?? '';
                const effPrepEnd = ds.prepEndDate ?? globalPrepEndDate ?? '';
                const effShifts =
                  Array.isArray(ds.shifts) && ds.shifts.length > 0 ? ds.shifts : globalShifts;
                const effScheduleDays = Array.isArray(ds.scheduleDays) ? ds.scheduleDays : [];
                const deptDays = countDateSpanDays(effStart, effEnd);

                return (
                  <div
                    key={ds.departmentId}
                    className={`rounded-3xl border-0 transition-all duration-150 ${
                      isEnabled
                        ? 'theme-bg-surface shadow-xs p-4 space-y-4'
                        : 'theme-bg-surface hover:theme-bg-elevated/40 px-4 py-3 shadow-2xs'
                    }`}
                  >
                    {/* Header: Department Name with Checkbox */}
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <CustomCheckbox
                        checked={isEnabled}
                        onChange={(checked) =>
                          onDepartmentScheduleToggleEnabled(ds.departmentId, checked)
                        }
                        label={
                          <span className="text-xs font-bold theme-text-primary">
                            {ds.departmentName}
                          </span>
                        }
                      />

                      {isEnabled && (
                        <div className="flex items-center gap-2 shrink-0">
                          {deptDays > 0 && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full theme-bg-accent-soft theme-accent shrink-0">
                              {t('examFormDurationDays', '{days} days', {
                                days: formatNumber(deptDays, { useGrouping: false }),
                              })}
                            </span>
                          )}
                          <CustomButton
                            type="button"
                            variant="ghost"
                            size="xs"
                            icon={RefreshIcon}
                            onClick={() => onDepartmentReset(ds.departmentId)}
                            className="theme-accent shrink-0"
                          >
                            {t('examFormResetTermDates', 'Reset to Term Dates')}
                          </CustomButton>
                        </div>
                      )}
                    </div>

                    {/* Expanded only when checked: reuse exact 4 Step-1 Examination Shifts & Dates controls */}
                    {isEnabled && (
                      <div className="pt-1 space-y-3 animate-fade-in">
                        {departmentScheduleErrors?.[ds.departmentId] && (
                          <div className="p-3 rounded-2xl theme-bg-danger-soft theme-danger text-xs font-medium flex items-center gap-2">
                            <AlertCircleIcon className="w-4 h-4 shrink-0" />
                            <span>{departmentScheduleErrors[ds.departmentId]}</span>
                          </div>
                        )}
                        <ExamShiftsAndDatesFields
                          startDate={effStart}
                          endDate={effEnd}
                          onExamDateRangeSelect={(start: string, end: string) =>
                            onDepartmentScheduleChange(ds.departmentId, {
                              startDate: start,
                              endDate: end,
                            })
                          }
                          prepStartDate={effPrepStart}
                          prepEndDate={effPrepEnd}
                          onPrepDateRangeSelect={(start: string, end: string) =>
                            onDepartmentScheduleChange(ds.departmentId, {
                              prepStartDate: start,
                              prepEndDate: end,
                            })
                          }
                          weekendDayIndexes={weekendDayIndexes}
                          shifts={effShifts}
                          onAddShift={() => onDepartmentAddShift(ds.departmentId)}
                          onRemoveShift={(shiftIdx) =>
                            onDepartmentRemoveShift(ds.departmentId, shiftIdx)
                          }
                          onShiftChange={(shiftIdx, field, val) =>
                            onDepartmentShiftChange(ds.departmentId, shiftIdx, field, val)
                          }
                          scheduleDays={effScheduleDays}
                          onScheduleDaysChange={(days) =>
                            onDepartmentScheduleChange(ds.departmentId, {
                              scheduleDays: days,
                            })
                          }
                          defaultShiftsExpanded={false}
                          defaultScheduleExpanded={false}
                          nestedInSurface={true}
                        />
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </DrawerSection>
    </div>
  );
}
