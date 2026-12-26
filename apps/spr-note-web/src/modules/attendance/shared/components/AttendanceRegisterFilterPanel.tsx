import React, { useMemo, memo } from 'react';
import { CalendarIcon } from '@/components/ui/Icons';
import FilterBox, {
  formatFilterScopeValue,
  type FilterBoxScopeItem,
} from '@/components/ui/FilterBox';
import CustomSelect from '@/components/ui/CustomSelect';
import {
  AcademicYearSelect,
  DepartmentSelect,
  ClassSelect,
  SectionSelect,
  GroupSelect,
  TeacherSelect,
  DateRangePicker,
} from '@/components/selectors';
import { AttendanceDateStepper } from './AttendanceTable';
import { formatClassPeriodShortName } from '../hooks/useStudentRegisterMatrix';
import type { AttendanceSlotItem, StudentRegisterMode } from '../types';

export interface AttendanceRegisterFilterPanelProps {
  mode?: StudentRegisterMode;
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
  compactSlotLabel?: boolean;
  showTeacherFilter?: boolean;
  hideGroupFilter?: boolean;
  onlyTeachers?: boolean;
  hasCustomDateOverride?: boolean;
  academicYearId?: string;
  academicYearLabel?: string;
  isNonDefaultAcademicYear?: boolean;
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
  onAcademicYearChange?: (val: string) => void;
  onDepartmentChange: (val: string | string[]) => void;
  onClassChange: (val: string | string[]) => void;
  onSectionChange: (val: string | string[]) => void;
  onGroupChange: (val: string | string[]) => void;
  onSlotChange: (val: string | string[]) => void;
  onTeacherChange?: (val: string | string[]) => void;
  onRangeSelect: (start: string, end: string) => void;
  onResetDateRange: () => void;
  onResetAllFilters: () => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  footerActions?: React.ReactNode;
  actionMenu?: React.ReactNode;
}

/**
 * Unified borderless @container FilterBox reused by both Residential Attendance
 * and Class Attendance with cascading Department -> Class -> Section -> Group + Slot + optional Teacher.
 */
function AttendanceRegisterFilterPanel({
  mode = 'class',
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
  compactSlotLabel = false,
  showTeacherFilter = false,
  hideGroupFilter = false,
  onlyTeachers = false,
  hasCustomDateOverride = false,
  academicYearId = '',
  academicYearLabel = '',
  isNonDefaultAcademicYear = false,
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
  onAcademicYearChange,
  onDepartmentChange,
  onClassChange,
  onSectionChange,
  onGroupChange,
  onSlotChange,
  onTeacherChange,
  onRangeSelect,
  onResetDateRange,
  onResetAllFilters,
  onRefresh,
  isRefreshing = false,
  footerActions,
  actionMenu,
}: AttendanceRegisterFilterPanelProps): React.JSX.Element {
  const resolvedSlotLabel = slotLabel || t('slotLabel', 'Checkpoint');
  const resolvedAllSlotsLabel = allSlotsLabel || t('allSlots', 'All Checkpoints');

  const parseIds = (raw?: string): string[] =>
    raw && raw !== 'ALL'
      ? String(raw)
          .split(',')
          .map((x) => x.trim())
          .filter((x) => x && x !== 'ALL')
      : [];

  const selectedDeptIds = useMemo(() => parseIds(departmentId), [departmentId]);
  const selectedClassIds = useMemo(() => parseIds(classId), [classId]);
  const selectedSectionIds = useMemo(() => parseIds(sectionId), [sectionId]);
  const selectedGroupIds = useMemo(() => parseIds(groupId), [groupId]);
  const selectedSlotIds = useMemo(() => parseIds(slotId), [slotId]);
  const selectedTeacherIds = useMemo(() => parseIds(teacherId), [teacherId]);

  const formatDisplaySlotName = (s: AttendanceSlotItem) => {
    if (!compactSlotLabel) return s.name;
    return formatClassPeriodShortName(s.name, s.order ?? s.period_order);
  };

  const slotOptions = useMemo(() => {
    if (compactSlotLabel) {
      let scopedSlots = Array.isArray(slots) ? [...slots] : [];
      if (selectedClassIds.length > 0) {
        const clsSet = new Set(selectedClassIds);
        scopedSlots = scopedSlots.filter(
          (s) => !s.student_class || clsSet.has(String(s.student_class))
        );
      }
      if (selectedSectionIds.length > 0) {
        const secSet = new Set(selectedSectionIds);
        scopedSlots = scopedSlots.filter(
          (s) => !s.section || secSet.has(String(s.section))
        );
      }
      scopedSlots.sort(
        (a, b) =>
          (Number(a.order ?? a.period_order) || 99) -
          (Number(b.order ?? b.period_order) || 99)
      );

      const seenLabels = new Set<string>();
      const compactOpts: Array<{ value: string; label: string }> = [];
      for (const s of scopedSlots) {
        const label = formatClassPeriodShortName(s.name, s.order ?? s.period_order);
        const normKey = label.toLowerCase();
        if (seenLabels.has(normKey)) continue;
        seenLabels.add(normKey);
        compactOpts.push({
          value: String(s.id),
          label,
        });
      }
      return [{ value: 'ALL', label: resolvedAllSlotsLabel }, ...compactOpts];
    }

    return [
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
    ];
  }, [slots, resolvedAllSlotsLabel, compactSlotLabel, selectedClassIds, selectedSectionIds]);

  // Filter sections dynamically for active class(es) so empty Section filter hides cleanly
  const availableSections = useMemo(() => {
    let list = Array.isArray(sections) ? sections : [];
    if (selectedClassIds.length > 0) {
      const clsSet = new Set(selectedClassIds);
      list = list.filter((s) => {
        const rawClass =
          s.student_class !== undefined
            ? s.student_class
            : s.student_class_id || s.class_id || s.classId || s.class;
        const secClassId = rawClass
          ? typeof rawClass === 'object'
            ? String(rawClass.id || '')
            : String(rawClass)
          : s.classId
          ? String(s.classId)
          : '';
        return !secClassId || clsSet.has(secClassId);
      });
    }
    return list;
  }, [sections, selectedClassIds]);

  // Filter groups dynamically for active class(es)/section(s) so empty Group filter hides cleanly
  const availableGroups = useMemo(() => {
    let list = Array.isArray(groups) ? groups : [];
    if (selectedClassIds.length > 0) {
      const clsSet = new Set(selectedClassIds);
      list = list.filter((g) => {
        const gClassId =
          g.student_class_id ||
          g.student_class ||
          g.class_id ||
          (typeof g.class === 'object' ? g.class?.id : g.class);
        return !gClassId || clsSet.has(String(gClassId));
      });
    }
    if (selectedSectionIds.length > 0) {
      const secSet = new Set(selectedSectionIds);
      list = list.filter((g) => {
        const gSecId = g.section_id || g.section;
        return !gSecId || secSet.has(String(gSecId));
      });
    }
    return list;
  }, [groups, selectedClassIds, selectedSectionIds]);

  const showSectionFilter = availableSections.length > 0;
  const showGroupFilter = !hideGroupFilter && availableGroups.length > 0;
  const isClassMode = mode === 'class';

  // Hidden/secondary filters shown cleanly inside FilterBox collapsed summary chips
  const scopeItems: FilterBoxScopeItem[] = useMemo(() => {
    const items: FilterBoxScopeItem[] = [];
    if (isNonDefaultAcademicYear && academicYearLabel) {
      items.push({
        label: t('academicYearLabel', 'Academic Year'),
        value: academicYearLabel,
      });
    }
    if (isClassMode && selectedDeptIds.length > 0) {
      const labels = selectedDeptIds.map((id) => {
        const dept = departments.find((d) => String(d.id) === id);
        return dept?.name || dept?.department_name || id;
      });
      items.push({
        label: t('departmentLabel', 'Department'),
        value: formatFilterScopeValue(labels),
      });
    }
    if (!isClassMode && showSectionFilter && selectedSectionIds.length > 0) {
      const labels = selectedSectionIds.map((id) => {
        const sec = availableSections.find((s) => String(s.id) === id);
        return sec?.section_name || sec?.name || id;
      });
      items.push({
        label: t('sectionLabel', 'Section'),
        value: formatFilterScopeValue(labels),
      });
    }
    if (showGroupFilter && selectedGroupIds.length > 0) {
      const labels = selectedGroupIds.map((id) => {
        const grp = availableGroups.find((g) => String(g.id) === id);
        return grp?.name || id;
      });
      items.push({
        label: t('groupLabel', 'Group'),
        value: formatFilterScopeValue(labels),
      });
    }
    if (showTeacherFilter && selectedTeacherIds.length > 0) {
      const labels = selectedTeacherIds.map((id) => {
        const tch = teachers.find((tc) => String(tc.user || tc.id) === id);
        return tch?.user_name || tch?.name || tch?.name_en || id;
      });
      items.push({
        label: t('teacherLabel', 'Teacher'),
        value: formatFilterScopeValue(labels),
      });
    }
    return items;
  }, [
    isClassMode,
    isNonDefaultAcademicYear,
    academicYearLabel,
    selectedDeptIds,
    selectedSectionIds,
    selectedGroupIds,
    selectedTeacherIds,
    showTeacherFilter,
    departments,
    availableSections,
    availableGroups,
    showSectionFilter,
    showGroupFilter,
    teachers,
    t,
  ]);

  const activeFilterCount =
    (isNonDefaultAcademicYear ? 1 : 0) +
    (selectedDeptIds.length > 0 ? 1 : 0) +
    (selectedClassIds.length > 0 ? 1 : 0) +
    (selectedSectionIds.length > 0 ? 1 : 0) +
    (selectedGroupIds.length > 0 ? 1 : 0) +
    (selectedSlotIds.length > 0 ? 1 : 0) +
    (showTeacherFilter && selectedTeacherIds.length > 0 ? 1 : 0) +
    (hasCustomDateOverride ? 1 : 0);

  const primaryRow = isClassMode ? (
    <div className="grid grid-cols-1 @[560px]:grid-cols-2 @[1020px]:grid-cols-4 gap-3 items-end">
      <ClassSelect
        label={t('classLabel', 'Class')}
        classes={classes}
        departmentId={departmentId && departmentId !== 'ALL' ? departmentId : null}
        value={classId}
        onChange={onClassChange}
        multiple={true}
        allowAll={true}
        allLabel={t('allClasses', 'All Classes')}
        allValue="ALL"
      />

      <SectionSelect
        label={t('sectionLabel', 'Section')}
        sections={availableSections}
        classId={classId && classId !== 'ALL' ? classId : null}
        value={sectionId}
        onChange={onSectionChange}
        multiple={true}
        allowAll={true}
        allLabel={t('allSections', 'All Sections')}
        allValue="ALL"
        disabled={!showSectionFilter}
      />

      <CustomSelect
        label={resolvedSlotLabel}
        options={slotOptions}
        value={slotId || 'ALL'}
        onChange={onSlotChange}
        multiple={true}
        placeholder={resolvedAllSlotsLabel}
        searchable={false}
      />

      <DateRangePicker
        label={t('dateRangeLabel', 'Date Range')}
        minDate={minDate}
        maxDate={maxDate}
        startDate={startDate}
        endDate={endDate}
        onRangeSelect={onRangeSelect}
        onReset={onResetDateRange}
        showReset={hasCustomDateOverride}
        isHijriEnabled={isHijriEnabled}
        placeholder={t('fullMonthView', 'Full Month View')}
        allowAllTime={false}
      />
    </div>
  ) : (
    <div className="grid grid-cols-1 @[560px]:grid-cols-2 @[1020px]:grid-cols-4 gap-3 items-end">
      <DepartmentSelect
        label={t('departmentLabel', 'Department')}
        departments={departments}
        value={departmentId}
        onChange={onDepartmentChange}
        multiple={true}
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
        multiple={true}
        allowAll={true}
        allLabel={t('allClasses', 'All Classes')}
        allValue="ALL"
      />

      <CustomSelect
        label={resolvedSlotLabel}
        options={slotOptions}
        value={slotId || 'ALL'}
        onChange={onSlotChange}
        multiple={true}
        placeholder={resolvedAllSlotsLabel}
        searchable={false}
      />

      <DateRangePicker
        label={t('dateRangeLabel', 'Date Range')}
        minDate={minDate}
        maxDate={maxDate}
        startDate={startDate}
        endDate={endDate}
        onRangeSelect={onRangeSelect}
        onReset={onResetDateRange}
        showReset={hasCustomDateOverride}
        isHijriEnabled={isHijriEnabled}
        placeholder={t('fullMonthView', 'Full Month View')}
        allowAllTime={false}
      />
    </div>
  );

  const visibleSecondaryCount = isClassMode
    ? (onAcademicYearChange ? 1 : 0) +
      1 +
      (showGroupFilter ? 1 : 0) +
      (showTeacherFilter && onTeacherChange ? 1 : 0)
    : (onAcademicYearChange ? 1 : 0) +
      (showSectionFilter ? 1 : 0) +
      (showGroupFilter ? 1 : 0);

  const secondaryColsClass =
    visibleSecondaryCount >= 4
      ? '@[560px]:grid-cols-2 @[980px]:grid-cols-4'
      : visibleSecondaryCount === 3
      ? '@[560px]:grid-cols-2 @[920px]:grid-cols-3'
      : visibleSecondaryCount === 2
      ? '@[560px]:grid-cols-2'
      : '';

  const secondaryRow = (
    <div className={`grid grid-cols-1 ${secondaryColsClass} gap-3 items-end pt-1`}>
      {onAcademicYearChange && (
        <AcademicYearSelect
          label={t('academicYearLabel', 'Academic Year')}
          value={academicYearId}
          onChange={(val) => onAcademicYearChange(val)}
          searchable={false}
          size="md"
        />
      )}

      {isClassMode ? (
        <DepartmentSelect
          label={t('departmentLabel', 'Department')}
          departments={departments}
          value={departmentId}
          onChange={onDepartmentChange}
          multiple={true}
          allowAll={true}
          allLabel={t('allDepartments', 'All Departments')}
          allValue="ALL"
          searchable={false}
        />
      ) : (
        showSectionFilter && (
          <SectionSelect
            label={t('sectionLabel', 'Section')}
            sections={availableSections}
            classId={classId && classId !== 'ALL' ? classId : null}
            value={sectionId}
            onChange={onSectionChange}
            multiple={true}
            allowAll={true}
            allLabel={t('allSections', 'All Sections')}
            allValue="ALL"
          />
        )
      )}

      {showGroupFilter && (
        <GroupSelect
          label={t('groupLabel', 'Group')}
          groups={availableGroups}
          classId={classId && classId !== 'ALL' ? classId : null}
          sectionId={sectionId && sectionId !== 'ALL' ? sectionId : null}
          value={groupId || 'ALL'}
          onChange={onGroupChange}
          multiple={true}
          allowAll={true}
          allValue="ALL"
          allLabel={t('allGroups', 'All Groups')}
        />
      )}

      {isClassMode && showTeacherFilter && onTeacherChange && (
        <TeacherSelect
          label={t('teacherLabel', 'Teacher')}
          teachers={teachers}
          value={teacherId}
          onChange={onTeacherChange}
          multiple={true}
          allowAll={true}
          allLabel={t('allTeachers', 'All Teachers')}
          allValue="ALL"
          onlyTeachers={onlyTeachers}
        />
      )}
    </div>
  );

  return (
    <div className="@container rounded-3xl theme-bg-surface border-0 shadow-xs p-4 @[640px]:p-5 space-y-4 print:hidden">
      {/* Period Title & Adaptive Date Stepper (Always single line even on small screens) */}
      <div className="flex flex-row flex-nowrap items-center justify-between gap-2 @[640px]:gap-3 min-w-0">
        <div className="space-y-0.5 min-w-0 flex-1">
          <div className="flex items-center gap-1.5 @[640px]:gap-2 min-w-0">
            <CalendarIcon className="w-4 h-4 theme-accent shrink-0" />
            <h2 className="text-sm @[520px]:text-base @[640px]:text-lg font-bold tracking-tight theme-text-primary truncate">
              {isFullHijriMonth ? hijriTitle : gregorianTitle}
            </h2>
            {isEditing && (
              <span className="hidden @[560px]:inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold theme-bg-accent-soft theme-accent border-0 uppercase tracking-wider animate-pulse shrink-0">
                {t('attendanceMarkingActive', 'Attendance Marking Active')}
              </span>
            )}
          </div>

          {isFullHijriMonth ? (
            <p className="text-[11px] @[520px]:text-xs theme-accent font-medium ps-5.5 @[640px]:ps-6 truncate">
              {t('gregorianRange', 'Gregorian Range')}:{' '}
              <span className="font-semibold">{gregorianTitle}</span>
            </p>
          ) : isHijriEnabled ? (
            <p className="text-[11px] @[520px]:text-xs theme-accent font-medium ps-5.5 @[640px]:ps-6 truncate">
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
        hasActiveFilters={activeFilterCount > 0}
        activeCount={activeFilterCount}
        onReset={onResetAllFilters}
        resetLabel={t('resetFilters', 'Reset')}
        onRefresh={onRefresh}
        isRefreshing={isRefreshing}
        refreshLabel={t('refreshData', 'Refresh Data')}
        footerActions={footerActions}
        actionMenu={actionMenu}
        moreLabel={t('moreFilters', 'More Filters')}
        hideMoreLabel={t('hideFilters', 'Hide Filters')}
      />
    </div>
  );
}

export default memo(AttendanceRegisterFilterPanel);
