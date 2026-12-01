import React, { useMemo } from 'react';
import { CalendarIcon } from '@/components/ui/Icons';
import FilterBox, { type FilterBoxScopeItem } from '@/components/ui/FilterBox';
import CustomSelect from '@/components/ui/CustomSelect';
import {
  DepartmentSelect,
  ClassSelect,
  SectionSelect,
  GroupSelect,
  TeacherSelect,
  DateRangePicker,
} from '@/components/selectors';
import { AttendanceDateStepper } from '@/components/common/AttendanceTable';
import type { AttendanceSlotItem } from '../types';

export interface AttendanceRegisterFilterPanelProps {
  t: (key: string, fallback: string, params?: Record<string, any>) => string;
  // Title & Stepper
  gregorianTitle: string;
  hijriTitle: string;
  isFullHijriMonth: boolean;
  isHijriEnabled: boolean;
  isEditing: boolean;
  stepLabels: { prev: string; next: string };
  currentPeriodLabel?: string;
  currentPeriodTooltip?: string;
  isCurrentPeriodToday: boolean;
  isAtMinBound: boolean;
  isAtMaxBound: boolean;
  onStepBackward: () => void;
  onStepForward: () => void;
  onGoToToday: () => void;
  // Filter Data & Values
  departments: any[];
  classes: any[];
  sections: any[];
  groups: any[];
  teachers?: any[];
  slots: AttendanceSlotItem[];
  slotLabel?: string;
  allSlotsLabel?: string;
  showTeacherFilter?: boolean;
  departmentId: string;
  classId: string;
  sectionId: string;
  groupId: string;
  slotId: string;
  teacherId?: string;
  startDate: string;
  endDate: string;
  minDate?: string;
  maxDate?: string;
  // Callbacks
  onDepartmentChange: (val: string) => void;
  onClassChange: (val: string) => void;
  onSectionChange: (val: string) => void;
  onGroupChange: (val: string) => void;
  onSlotChange: (val: string) => void;
  onTeacherChange?: (val: string) => void;
  onRangeSelect: (start: string, end: string) => void;
  onResetDateRange: () => void;
  onResetAllFilters: () => void;
}

/**
 * Unified borderless @container FilterBox reused by both Residential Attendance
 * and Class Attendance with cascading Department -> Class -> Section -> Group + Slot + optional Teacher.
 */
export default function AttendanceRegisterFilterPanel({
  t,
  gregorianTitle,
  hijriTitle,
  isFullHijriMonth,
  isHijriEnabled,
  isEditing,
  stepLabels,
  currentPeriodLabel,
  currentPeriodTooltip,
  isCurrentPeriodToday,
  isAtMinBound,
  isAtMaxBound,
  onStepBackward,
  onStepForward,
  onGoToToday,
  departments,
  classes,
  sections,
  groups,
  teachers = [],
  slots,
  slotLabel,
  allSlotsLabel,
  showTeacherFilter = false,
  departmentId,
  classId,
  sectionId,
  groupId,
  slotId,
  teacherId = 'ALL',
  startDate,
  endDate,
  minDate,
  maxDate,
  onDepartmentChange,
  onClassChange,
  onSectionChange,
  onGroupChange,
  onSlotChange,
  onTeacherChange,
  onRangeSelect,
  onResetDateRange,
  onResetAllFilters,
}: AttendanceRegisterFilterPanelProps): React.JSX.Element {
  const resolvedSlotLabel = slotLabel || t('slotLabel', 'Checkpoint');
  const resolvedAllSlotsLabel = allSlotsLabel || t('allSlots', 'All Checkpoints');

  const slotOptions = useMemo(
    () => [
      { value: 'ALL', label: resolvedAllSlotsLabel },
      ...(slots || []).map((s) => {
        const timeStr = s.start_time
          ? `${s.start_time}${s.end_time ? ` - ${s.end_time}` : ''}`
          : s.time || '--:--';
        return {
          value: String(s.id),
          label: `${s.name} (${timeStr})`,
        };
      }),
    ],
    [slots, resolvedAllSlotsLabel]
  );

  // Scope summary items when the secondary filter drawer is collapsed
  const scopeItems: FilterBoxScopeItem[] = useMemo(() => {
    const items: FilterBoxScopeItem[] = [];
    if (departmentId && departmentId !== 'ALL') {
      const dept = departments.find((d) => String(d.id) === String(departmentId));
      items.push({
        label: t('departmentLabel', 'Department'),
        value: dept?.name || dept?.department_name || departmentId,
      });
    }
    if (classId && classId !== 'ALL') {
      const cls = classes.find((c) => String(c.id) === String(classId));
      items.push({ label: t('classLabel', 'Class'), value: cls?.name || classId });
    }
    if (sectionId && sectionId !== 'ALL') {
      const sec = sections.find((s) => String(s.id) === String(sectionId));
      items.push({
        label: t('sectionLabel', 'Section'),
        value: sec?.section_name || sec?.name || sectionId,
      });
    }
    if (groupId && groupId !== 'ALL') {
      const grp = groups.find((g) => String(g.id) === String(groupId));
      items.push({ label: t('groupLabel', 'Group'), value: grp?.name || groupId });
    }
    if (slotId && slotId !== 'ALL') {
      const sl = (slots || []).find((s) => String(s.id) === String(slotId));
      items.push({ label: resolvedSlotLabel, value: sl?.name || slotId });
    }
    if (showTeacherFilter && teacherId && teacherId !== 'ALL') {
      const tch = teachers.find(
        (tc) => String(tc.user || tc.id) === String(teacherId)
      );
      items.push({
        label: t('teacherLabel', 'Teacher'),
        value: tch?.user_name || tch?.name || tch?.name_en || teacherId,
      });
    }
    return items;
  }, [
    departmentId,
    classId,
    sectionId,
    groupId,
    slotId,
    teacherId,
    showTeacherFilter,
    departments,
    classes,
    sections,
    groups,
    slots,
    teachers,
    resolvedSlotLabel,
    t,
  ]);

  const activeFilterCount = scopeItems.length + (startDate && endDate ? 1 : 0);

  const primaryRow = (
    <div className="grid grid-cols-1 @[560px]:grid-cols-2 @[920px]:grid-cols-3 gap-3 items-end">
      <DepartmentSelect
        label={t('departmentLabel', 'Department')}
        departments={departments}
        value={departmentId}
        onChange={onDepartmentChange}
        allowAll={true}
        allLabel={t('allDepartments', 'All Departments')}
        allValue="ALL"
        searchable={false}
      />

      <ClassSelect
        label={t('classLabel', 'Class')}
        classes={classes}
        departmentId={departmentId && departmentId !== 'ALL' ? departmentId : null}
        value={classId}
        onChange={onClassChange}
        allowAll={true}
        allLabel={t('allClasses', 'All Classes')}
        allValue="ALL"
      />

      <DateRangePicker
        label={t('dateRangeLabel', 'Date Range')}
        minDate={minDate}
        maxDate={maxDate}
        startDate={startDate}
        endDate={endDate}
        onRangeSelect={onRangeSelect}
        onReset={onResetDateRange}
        isHijriEnabled={isHijriEnabled}
        placeholder={t('fullMonthView', 'Full Month View')}
      />
    </div>
  );

  const secondaryRow = (
    <div
      className={`grid grid-cols-1 @[560px]:grid-cols-2 ${
        showTeacherFilter ? '@[980px]:grid-cols-4' : '@[920px]:grid-cols-3'
      } gap-3 items-end pt-1`}
    >
      <SectionSelect
        label={t('sectionLabel', 'Section')}
        sections={sections}
        classId={classId && classId !== 'ALL' ? classId : null}
        value={sectionId}
        onChange={onSectionChange}
        allowAll={true}
        allLabel={t('allSections', 'All Sections')}
        allValue="ALL"
      />

      <GroupSelect
        label={t('groupLabel', 'Group')}
        groups={groups}
        classId={classId && classId !== 'ALL' ? classId : null}
        sectionId={sectionId && sectionId !== 'ALL' ? sectionId : null}
        value={groupId === 'ALL' ? '' : groupId}
        onChange={onGroupChange}
        allowAll={true}
        allLabel={t('allGroups', 'All Groups')}
      />

      <CustomSelect
        label={resolvedSlotLabel}
        options={slotOptions}
        value={slotId}
        onChange={onSlotChange}
        placeholder={resolvedAllSlotsLabel}
        searchable={false}
      />

      {showTeacherFilter && onTeacherChange && (
        <TeacherSelect
          label={t('teacherLabel', 'Teacher')}
          teachers={teachers}
          value={teacherId}
          onChange={onTeacherChange}
          allowAll={true}
          allLabel={t('allTeachers', 'All Teachers')}
          allValue="ALL"
        />
      )}
    </div>
  );

  return (
    <div className="@container rounded-3xl theme-bg-surface border-0 shadow-xs p-4 @[640px]:p-5 space-y-4 print:hidden">
      {/* Period Title & Adaptive Date Stepper */}
      <div className="flex flex-col @[720px]:flex-row items-start @[720px]:items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <CalendarIcon className="w-4 h-4 theme-accent shrink-0" />
            <h2 className="text-base @[640px]:text-lg font-bold tracking-tight theme-text-primary">
              {isFullHijriMonth ? hijriTitle : gregorianTitle}
            </h2>
            {isEditing && (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold theme-bg-accent-soft theme-accent border-0 uppercase tracking-wider animate-pulse">
                {t('attendanceMarkingActive', 'Attendance Marking Active')}
              </span>
            )}
          </div>

          {isFullHijriMonth ? (
            <p className="text-xs theme-accent font-medium ps-6">
              {t('gregorianRange', 'Gregorian Range')}:{' '}
              <span className="font-semibold">{gregorianTitle}</span>
            </p>
          ) : isHijriEnabled ? (
            <p className="text-xs theme-accent font-medium ps-6">
              {t('islamicHijri', 'Islamic Hijri')}:{' '}
              <span className="font-semibold">{hijriTitle}</span>
            </p>
          ) : null}
        </div>

        <AttendanceDateStepper
          stepLabels={stepLabels}
          onStepBackward={onStepBackward}
          onStepForward={onStepForward}
          onToday={onGoToToday}
          currentLabel={currentPeriodLabel}
          currentTooltip={currentPeriodTooltip}
          isToday={isCurrentPeriodToday}
          isAtMinBound={isAtMinBound}
          isAtMaxBound={isAtMaxBound}
          size="sm"
        />
      </div>

      {/* Shared Borderless Collapsible FilterBox */}
      <FilterBox
        variant="card"
        showCardWrapper={false}
        primaryRow={primaryRow}
        secondaryRow={secondaryRow}
        scopeItems={scopeItems}
        activeCount={activeFilterCount}
        onReset={onResetAllFilters}
        resetLabel={t('resetFilters', 'Reset')}
        moreLabel={t('moreFilters', 'More Filters')}
        hideMoreLabel={t('hideFilters', 'Hide Filters')}
        scopeLabel={t('scopeLabel', 'Scope')}
      />
    </div>
  );
}
