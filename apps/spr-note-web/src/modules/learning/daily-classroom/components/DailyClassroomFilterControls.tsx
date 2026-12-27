import React, { useState, useEffect, useMemo } from 'react';
import { FilterBox, FilterBoxScopeItem } from '@/components/ui';
import CustomSelect from '@/components/ui/CustomSelect';
import ReusableCalendar from '@/components/common/ReusableCalendar';
import TeacherSelect from '@/components/selectors/TeacherSelect';
import AcademicHierarchyFilter from '@/components/selectors/AcademicHierarchyFilter';
import ClassPeriodSwitcherBar from './ClassPeriodSwitcherBar';
import { classroomSettings, calendarSettings } from '@/stores';
import { getSystemTimezone } from '@/constants/calendarConstants';
import { useAcademicData } from '@/hooks/useAcademicData';
import { useTranslation } from '@/i18n';
import { useClassroomTimezone } from '../hooks';

export interface DailyClassroomFilterProps {
  showDate?: boolean;
  dateLabel?: string;
  selectedDate?: string;
  onDateChange?: (date: string) => void;
  dateFormat?: string;
  datePlaceholder?: string;

  hasDepartments?: boolean;
  selectedDepartmentId?: string;
  onDepartmentChange?: (val: any) => void;
  departmentSelectOptions?: Array<{ value: string; label: string; [key: string]: any }>;
  departmentLabel?: string;
  departmentPlaceholder?: string;

  allowAllClasses?: boolean;
  selectedClassId?: string;
  onClassChange?: (val: any) => void;
  classSelectOptions?: Array<{ value: string; label: string; [key: string]: any }>;
  classLabel?: string;
  classPlaceholder?: string;

  hasSectionsForClass?: boolean;
  allowAllSections?: boolean;
  selectedSectionId?: string;
  onSectionChange?: (val: any) => void;
  sectionSelectOptions?: Array<{ value: string; label: string; [key: string]: any }>;
  sectionLabel?: string;
  sectionPlaceholder?: string;

  hasGroups?: boolean;
  allowAllGroups?: boolean;
  selectedGroupId?: string;
  onGroupChange?: (val: any) => void;
  groupSelectOptions?: Array<{ value: string; label: string; [key: string]: any }>;
  groupLabel?: string;
  groupPlaceholder?: string;

  layoutMode?: 'progress_collapsible' | 'unified_top';
  hasActiveFilters?: boolean;
  onResetFilters?: () => void;
  activeFilterCount?: number;

  hasTeachers?: boolean;
  allowAllTeachers?: boolean;
  selectedTeacherId?: string;
  onTeacherChange?: (val: any, item?: any) => void;
  teacherSelectOptions?: Array<{ value: string; label: string; [key: string]: any }>;
  teacherLabel?: string;
  teacherPlaceholder?: string;

  showPeriodSwitcher?: boolean;
  periodSwitcherTitle?: string;
  allPeriodFilterOptions?: Array<{ value: string; label: string; [key: string]: any }>;
  activePeriodId?: string;
  onPeriodChange?: (periodId: string) => void;
  getSlotCount?: (periodId: string) => number;
  getPeriodSubtitle?: (periodId: string) => string;

  onBatchHierarchyChange?: (params: { departmentId?: string; classId?: string; sectionId?: string; teacherId?: string }) => void;
  setAcademicFilters?: (params: { departmentId?: string; classId?: string; sectionId?: string; teacherId?: string }) => void;
  maxColumns?: 1 | 2 | 3 | 4 | 5 | 6;
  collapsible?: boolean;
  defaultExpanded?: boolean;
  expanded?: boolean;
  onToggleExpanded?: (nextExpanded: boolean) => void;
  storageKey?: string;
  [key: string]: any;
}

export interface DailyClassroomFilterControlsProps {
  filterProps?: DailyClassroomFilterProps | null;
  showCardWrapper?: boolean;
  wrapGrid?: boolean;
  gridClassName?: string;
  className?: string;
  maxColumns?: 1 | 2 | 3 | 4 | 5 | 6;

  // Collapsible configuration
  collapsible?: boolean;
  defaultExpanded?: boolean;
  expanded?: boolean;
  onToggleExpanded?: (nextExpanded: boolean) => void;
  storageKey?: string;

  // Custom filter extensions
  searchControl?: React.ReactNode;
  studentControl?: React.ReactNode;
  sessionControl?: React.ReactNode;
  customDateComponent?:
    | React.ReactNode
    | ((props: {
        isTimezoneEnabled: boolean;
        effectiveTimezone: string;
        timezoneLink: string;
      }) => React.ReactNode);
  extraFields?: React.ReactNode;
  footerActions?: React.ReactNode;
  children?:
    | React.ReactNode
    | ((props: { moreButton: React.ReactNode; isExpanded: boolean; hasVisibleScope: boolean }) => React.ReactNode);

  // Date configuration
  showDate?: boolean;
  dateLabel?: string;
  selectedDate?: string;
  onDateChange?: (date: string) => void;
  dateFormat?: string;
  datePlaceholder?: string;
  dateActionLabel?: string | null;
  dateActionTo?: string | ((searchTerm: string) => string) | null;
  dateActionTitle?: string | null;
  onDateActionClick?: () => void;
  dateHeaderAction?: React.ReactNode;

  // Department configuration
  hasDepartments?: boolean;
  selectedDepartmentId?: string;
  onDepartmentChange?: (val: any) => void;
  departmentSelectOptions?: Array<{ value: string; label: string; [key: string]: any }>;
  departmentLabel?: string;
  departmentPlaceholder?: string;

  // Class configuration
  allowAllClasses?: boolean;
  selectedClassId?: string;
  onClassChange?: (val: any) => void;
  classSelectOptions?: Array<{ value: string; label: string; [key: string]: any }>;
  classLabel?: string;
  classPlaceholder?: string;

  // Section configuration
  hasSectionsForClass?: boolean;
  allowAllSections?: boolean;
  selectedSectionId?: string;
  onSectionChange?: (val: any) => void;
  sectionSelectOptions?: Array<{ value: string; label: string; [key: string]: any }>;
  sectionLabel?: string;
  sectionPlaceholder?: string;

  // Group configuration
  hasGroups?: boolean;
  allowAllGroups?: boolean;
  selectedGroupId?: string;
  onGroupChange?: (val: any) => void;
  groupSelectOptions?: Array<{ value: string; label: string; [key: string]: any }>;
  groupLabel?: string;
  groupPlaceholder?: string;

  // Unified top mode for Lesson Management
  layoutMode?: 'progress_collapsible' | 'unified_top';
  moveDateToSecondary?: boolean;
  primaryGridClassName?: string;
  includeHierarchyInPrimary?: boolean;
  hasActiveFilters?: boolean;
  onResetFilters?: () => void;
  activeFilterCount?: number;

  // Teacher configuration
  hasTeachers?: boolean;
  allowAllTeachers?: boolean;
  selectedTeacherId?: string;
  onTeacherChange?: (val: any, item?: any) => void;
  teacherSelectOptions?: Array<{ value: string; label: string; [key: string]: any }>;
  teacherLabel?: string;
  teacherPlaceholder?: string;
  teacherControl?: React.ReactNode;

  // Period Switcher Bar configuration
  showPeriodSwitcher?: boolean;
  periodSwitcherTitle?: string;
  allPeriodFilterOptions?: Array<{ value: string; label: string; [key: string]: any }>;
  activePeriodId?: string;
  onPeriodChange?: (periodId: string) => void;
  getSlotCount?: (periodId: string) => number;
  getPeriodSubtitle?: (periodId: string) => string;
}

/**
 * DailyClassroomFilterControls (also LearningFilterControls)
 * Composed on top of the reusable FilterBox UI container.
 * Line 1 (Always Visible): Date | Student | Session
 * Line 2 (Collapsible): Department | Class | Section | Teacher
 * Bottom: Table action toolbars, batch buttons, and routine period switcher bar.
 */
export default function DailyClassroomFilterControls({
  filterProps = null,
  showCardWrapper = true,
  className = '',
  collapsible = filterProps?.collapsible ?? true,
  defaultExpanded = filterProps?.defaultExpanded ?? false,
  expanded: controlledExpanded = filterProps?.expanded,
  onToggleExpanded = filterProps?.onToggleExpanded,
  storageKey = filterProps?.storageKey,

  // Custom extensions
  searchControl,
  studentControl,
  sessionControl,
  customDateComponent,
  extraFields,
  footerActions,
  children,

  // Date
  showDate = filterProps?.showDate ?? true,
  dateLabel = filterProps?.dateLabel ?? 'Delivery Date',
  selectedDate = filterProps?.selectedDate,
  onDateChange = filterProps?.onDateChange,
  dateFormat = filterProps?.dateFormat ?? 'DD/MM/YYYY',
  datePlaceholder = filterProps?.datePlaceholder ?? 'Select Date',
  dateActionLabel = null,
  dateActionTo = null,
  dateActionTitle = null,
  onDateActionClick = null,
  dateHeaderAction = null,

  // Department
  hasDepartments = filterProps?.hasDepartments ?? false,
  selectedDepartmentId = filterProps?.selectedDepartmentId ?? '',
  onDepartmentChange = filterProps?.onDepartmentChange,
  departmentSelectOptions = filterProps?.departmentSelectOptions ?? [],
  departmentLabel = filterProps?.departmentLabel ?? 'Department',
  departmentPlaceholder = filterProps?.departmentPlaceholder ?? 'Select Department...',

  // Class
  allowAllClasses = filterProps?.allowAllClasses ?? true,
  selectedClassId = filterProps?.selectedClassId ?? '',
  onClassChange = filterProps?.onClassChange,
  classSelectOptions = filterProps?.classSelectOptions ?? [],
  classLabel = filterProps?.classLabel ?? 'Class',
  classPlaceholder = filterProps?.classPlaceholder ?? 'Select Class...',

  // Section
  hasSectionsForClass = filterProps?.hasSectionsForClass ?? true,
  allowAllSections = filterProps?.allowAllSections ?? true,
  selectedSectionId = filterProps?.selectedSectionId ?? '',
  onSectionChange = filterProps?.onSectionChange,
  sectionSelectOptions = filterProps?.sectionSelectOptions ?? [],
  sectionLabel = filterProps?.sectionLabel ?? 'Section',
  sectionPlaceholder = filterProps?.sectionPlaceholder ?? 'Select Section...',

  // Group
  hasGroups = filterProps?.hasGroups ?? false,
  allowAllGroups = filterProps?.allowAllGroups ?? true,
  selectedGroupId = filterProps?.selectedGroupId ?? '',
  onGroupChange = filterProps?.onGroupChange,
  groupSelectOptions = filterProps?.groupSelectOptions ?? [],
  groupLabel = filterProps?.groupLabel ?? 'Group',
  groupPlaceholder = filterProps?.groupPlaceholder ?? 'All Groups',

  // Layout mode & reset
  layoutMode = filterProps?.layoutMode ?? 'progress_collapsible',
  moveDateToSecondary = false,
  primaryGridClassName,
  includeHierarchyInPrimary = false,
  hasActiveFilters = filterProps?.hasActiveFilters ?? false,
  onResetFilters = filterProps?.onResetFilters,
  activeFilterCount = filterProps?.activeFilterCount ?? 0,

  // Teacher
  hasTeachers = filterProps?.hasTeachers ?? true,
  allowAllTeachers = filterProps?.allowAllTeachers ?? true,
  selectedTeacherId = filterProps?.selectedTeacherId ?? '',
  onTeacherChange = filterProps?.onTeacherChange,
  teacherSelectOptions = filterProps?.teacherSelectOptions ?? [],
  teacherLabel = filterProps?.teacherLabel ?? 'Teacher',
  teacherPlaceholder = filterProps?.teacherPlaceholder ?? 'Select Teacher...',
  teacherControl,

  // Period Switcher
  showPeriodSwitcher = filterProps?.showPeriodSwitcher ?? false,
  periodSwitcherTitle = filterProps?.periodSwitcherTitle ?? 'CLASS ROUTINE PERIODS',
  allPeriodFilterOptions = filterProps?.allPeriodFilterOptions ?? [],
  activePeriodId = filterProps?.activePeriodId ?? '1',
  onPeriodChange = filterProps?.onPeriodChange,
  getSlotCount = filterProps?.getSlotCount,
  getPeriodSubtitle = filterProps?.getPeriodSubtitle,
}: DailyClassroomFilterControlsProps) {
  const academicData: any = useAcademicData() || {};
  const { t } = useTranslation('progressReports');

  // Unified Classroom Timezone resolution (configured via /admin-tools/classroom-date-timezone)
  const { isTimezoneEnabled, effectiveTimezone, timezoneLink } = useClassroomTimezone();

  // Active labels calculation for collapsed scope badge
  const activeDepartmentLabel = useMemo(() => {
    if (!selectedDepartmentId || selectedDepartmentId === 'ALL') return '';
    const opt = departmentSelectOptions.find((d) => String(d.value) === String(selectedDepartmentId));
    if (opt) return opt.label;
    const fromData = (academicData.departments || []).find((d: any) => String(d.id) === String(selectedDepartmentId));
    return fromData?.name || '';
  }, [selectedDepartmentId, departmentSelectOptions, academicData.departments]);

  const isSyntheticAllOption = (opt: any) => {
    const valStr = String(opt?.value ?? opt?.id ?? '').trim();
    const lblStr = String(opt?.label ?? opt?.name ?? '').trim().toLowerCase();
    return valStr === '' || valStr.toUpperCase() === 'ALL' || lblStr.startsWith('all ');
  };

  const effectiveClassOptions = useMemo(() => {
    let opts = Array.isArray(classSelectOptions) ? [...classSelectOptions] : [];
    if (!allowAllClasses) {
      opts = opts.filter((opt) => !isSyntheticAllOption(opt));
    }

    // Ensure active selectedClassId is always represented so CustomSelect never displays blank
    if (selectedClassId && selectedClassId !== 'ALL' && selectedClassId !== '') {
      const exists = opts.some((c) => String(c.value) === String(selectedClassId));
      if (!exists) {
        const fromData = (academicData.classes || []).find((c: any) => String(c.id) === String(selectedClassId));
        const label = fromData?.name || fromData?.class_name || `Class ${selectedClassId}`;
        opts.push({ value: String(selectedClassId), label });
      }
    }

    if (opts.length === 0 && allowAllClasses) {
      return [{ value: '', label: 'All Classes' }];
    }
    return opts;
  }, [classSelectOptions, allowAllClasses, selectedClassId, academicData.classes]);

  const activeClassLabel = useMemo(() => {
    if (!selectedClassId || selectedClassId === 'ALL') return '';
    const opt = effectiveClassOptions.find((c) => String(c.value) === String(selectedClassId));
    if (opt) return opt.label;
    const fromData = (academicData.classes || []).find((c: any) => String(c.id) === String(selectedClassId));
    return fromData?.name || '';
  }, [selectedClassId, effectiveClassOptions, academicData.classes]);

  const effectiveSectionOptions = useMemo(() => {
    const rawOpts = Array.isArray(sectionSelectOptions) ? sectionSelectOptions : [];
    if (!allowAllSections) {
      return rawOpts.filter((opt) => !isSyntheticAllOption(opt));
    }
    if (rawOpts.length > 0) {
      return rawOpts;
    }
    return [{ value: '', label: 'All Sections' }];
  }, [sectionSelectOptions, allowAllSections]);

  const effectiveGroupOptions = useMemo(() => {
    const rawOpts = Array.isArray(groupSelectOptions) ? groupSelectOptions : [];
    if (!allowAllGroups) {
      return rawOpts.filter((opt) => !isSyntheticAllOption(opt));
    }
    if (rawOpts.length > 0) {
      return rawOpts;
    }
    return [{ value: '', label: 'All Groups' }];
  }, [groupSelectOptions, allowAllGroups]);

  const effectiveTeacherOptions = useMemo(() => {
    const rawOpts = Array.isArray(teacherSelectOptions) ? teacherSelectOptions : [];
    if (!allowAllTeachers) {
      return rawOpts.filter((opt) => !isSyntheticAllOption(opt));
    }
    return rawOpts;
  }, [teacherSelectOptions, allowAllTeachers]);

  const activeSectionLabel = useMemo(() => {
    if (!selectedSectionId || selectedSectionId === 'ALL') return '';
    const opt = effectiveSectionOptions.find((s) => String(s.value) === String(selectedSectionId));
    if (opt) return opt.label;
    const fromData = (academicData.sections || []).find((s: any) => String(s.id) === String(selectedSectionId));
    return fromData?.name || '';
  }, [selectedSectionId, effectiveSectionOptions, academicData.sections]);

  const activeGroupLabel = useMemo(() => {
    if (!selectedGroupId || selectedGroupId === 'ALL') return '';
    const opt = effectiveGroupOptions.find((g) => String(g.value) === String(selectedGroupId));
    if (opt) return opt.label;
    const fromData = (academicData.groups || []).find((g: any) => String(g.id) === String(selectedGroupId));
    return fromData?.name || '';
  }, [selectedGroupId, effectiveGroupOptions, academicData.groups]);

  const activeTeacherLabel = useMemo(() => {
    if (!selectedTeacherId || selectedTeacherId === 'ALL') return '';
    const opt = teacherSelectOptions.find((t) => String(t.value) === String(selectedTeacherId));
    if (opt) return opt.label;
    const fromStaff = (academicData.staff || academicData.teachers || []).find(
      (s: any) => String(s.id) === String(selectedTeacherId) || String(s.user) === String(selectedTeacherId)
    );
    return fromStaff?.name_en || fromStaff?.name || fromStaff?.full_name || '';
  }, [selectedTeacherId, teacherSelectOptions, academicData]);

  const hasDateControl = Boolean(customDateComponent || showDate);
  const scopeItems: FilterBoxScopeItem[] = useMemo(() => {
    const items: FilterBoxScopeItem[] = [];
    if (moveDateToSecondary && hasDateControl && selectedDate) {
      items.push({ label: t('dateShort', 'Date'), value: selectedDate });
    }
    if (activeDepartmentLabel) items.push({ label: t('deptShort', 'Dept'), value: activeDepartmentLabel });
    if (activeClassLabel) items.push({ label: t('classShort', 'Class'), value: activeClassLabel });
    if (activeSectionLabel) items.push({ label: t('secShort', 'Sec'), value: activeSectionLabel });
    if (activeGroupLabel) items.push({ label: t('groupShort', 'Group'), value: activeGroupLabel });
    if (activeTeacherLabel) items.push({ label: t('teacherShort', 'Teacher'), value: activeTeacherLabel });
    return items;
  }, [t, moveDateToSecondary, hasDateControl, selectedDate, activeDepartmentLabel, activeClassLabel, activeSectionLabel, activeGroupLabel, activeTeacherLabel]);

  const isUnifiedTop = layoutMode === 'unified_top';
  const effectiveStudent = studentControl || searchControl;
  const effectiveSession = sessionControl || extraFields;

  const dateControlNode = hasDateControl ? (
    customDateComponent ? (
      typeof customDateComponent === 'function'
        ? customDateComponent({ isTimezoneEnabled, effectiveTimezone, timezoneLink })
        : customDateComponent
    ) : showDate ? (
      <ReusableCalendar
        label={dateLabel}
        showTimezone={isTimezoneEnabled}
        timezoneLink={timezoneLink}
        dateFormat={dateFormat}
        timeZone={effectiveTimezone}
        showHijri={false}
        selectedDate={selectedDate}
        onSelectDate={onDateChange}
        placeholder={datePlaceholder}
        actionLabel={dateActionLabel}
        actionTo={dateActionTo}
        actionTitle={dateActionTitle}
        onActionClick={onDateActionClick}
        headerAction={dateHeaderAction}
        size="md"
      />
    ) : null
  ) : null;

  const hasTeacherSlot = Boolean(teacherControl || hasTeachers);
  const primaryActiveCount = [
    !moveDateToSecondary && hasDateControl,
    Boolean(effectiveStudent),
    Boolean(effectiveSession),
    includeHierarchyInPrimary && hasTeacherSlot,
  ].filter(Boolean).length;

  const primaryGridClass =
    primaryGridClassName ||
    (primaryActiveCount >= 4
      ? 'grid-cols-2 @[760px]:grid-cols-4'
      : primaryActiveCount === 3
      ? 'grid-cols-1 @[640px]:grid-cols-3'
      : primaryActiveCount === 2
      ? 'grid-cols-1 @[640px]:grid-cols-2'
      : 'grid-cols-1');
  const teacherControlNode = hasTeacherSlot ? (
    teacherControl ? (
      teacherControl
    ) : effectiveTeacherOptions.length > 0 ? (
      <CustomSelect
        label={teacherLabel}
        placeholder={teacherPlaceholder}
        options={effectiveTeacherOptions}
        value={selectedTeacherId}
        onChange={onTeacherChange}
        size="md"
      />
    ) : (
      <TeacherSelect
        value={selectedTeacherId}
        onChange={(val, item) => {
          const v = typeof val === 'object' ? (val?.value ?? val?.id) : val;
          if (onTeacherChange) onTeacherChange(v, item?.raw || item);
        }}
        label={teacherLabel}
        placeholder={teacherPlaceholder}
        allowAll={allowAllTeachers}
        allLabel={t('allTeachers', 'All Teachers')}
        hideDesignation={true}
        size="md"
      />
    )
  ) : null;

  // Unified Cascading Hierarchy Filter (auto-hides any empty Dept / Class / Section / Group level)
  const unifiedHierarchyNode = (
    <AcademicHierarchyFilter
      departmentId={selectedDepartmentId}
      classId={selectedClassId}
      sectionId={selectedSectionId}
      groupId={selectedGroupId}
      onDepartmentChange={onDepartmentChange}
      onClassChange={onClassChange}
      onSectionChange={onSectionChange}
      onGroupChange={onGroupChange}
      departments={academicData.departments}
      classes={academicData.classes}
      sections={academicData.sections}
      groups={academicData.groups}
      departmentOptions={academicData.departments?.length ? undefined : departmentSelectOptions}
      classOptions={academicData.classes?.length ? undefined : classSelectOptions}
      sectionOptions={academicData.sections?.length ? undefined : sectionSelectOptions}
      groupOptions={academicData.groups?.length ? undefined : groupSelectOptions}
      allowAllDepartments={true}
      allowAllClasses={allowAllClasses}
      allowAllSections={allowAllSections}
      allowAllGroups={allowAllGroups}
      departmentLabel={departmentLabel}
      classLabel={classLabel}
      sectionLabel={sectionLabel}
      groupLabel={groupLabel}
      departmentPlaceholder={departmentPlaceholder}
      classPlaceholder={classPlaceholder}
      sectionPlaceholder={sectionPlaceholder}
      groupPlaceholder={groupPlaceholder}
      allDepartmentLabel={t('allDepartments', 'All Departments')}
      allClassLabel={t('allClasses', 'All Classes')}
      allSectionLabel={t('allSections', 'All Sections')}
      allGroupLabel={t('allGroups', 'All Groups')}
      size="md"
      leadingSlot={moveDateToSecondary && hasDateControl ? dateControlNode : undefined}
      trailingSlot={isUnifiedTop ? dateControlNode : teacherControlNode}
    />
  );

  // Primary Row Controls
  const primaryRow = isUnifiedTop ? (
    unifiedHierarchyNode
  ) : (
    <div className={`grid ${primaryGridClass} gap-2.5 sm:gap-3 w-full items-end`}>
      {/* Slot 1: Date (kept on Line 1 unless moved into More Filters) */}
      {!moveDateToSecondary && hasDateControl && <div className="col-span-1">{dateControlNode}</div>}

      {/* Slot 2: Student */}
      {effectiveStudent && (
        <div className="col-span-1">
          {effectiveStudent}
        </div>
      )}

      {/* Slot 3: Session */}
      {effectiveSession && (
        <div className="col-span-1">
          {effectiveSession}
        </div>
      )}

      {/* Slot 4 (Optional): Teacher on Line 1 for 4-column Progress Reports layout */}
      {includeHierarchyInPrimary && hasTeacherSlot && teacherControlNode && (
        <div className="col-span-1">
          {teacherControlNode}
        </div>
      )}
    </div>
  );

  // Secondary Row Controls (Collapsible in Progress mode; omitted in unified_top mode)
  const secondaryRow = isUnifiedTop ? undefined : includeHierarchyInPrimary ? (
    <AcademicHierarchyFilter
      departmentId={selectedDepartmentId}
      classId={selectedClassId}
      sectionId={selectedSectionId}
      groupId={selectedGroupId}
      onDepartmentChange={onDepartmentChange}
      onClassChange={onClassChange}
      onSectionChange={onSectionChange}
      onGroupChange={onGroupChange}
      departments={academicData.departments}
      classes={academicData.classes}
      sections={academicData.sections}
      groups={academicData.groups}
      departmentOptions={academicData.departments?.length ? undefined : departmentSelectOptions}
      classOptions={academicData.classes?.length ? undefined : classSelectOptions}
      sectionOptions={academicData.sections?.length ? undefined : sectionSelectOptions}
      groupOptions={academicData.groups?.length ? undefined : groupSelectOptions}
      allowAllDepartments={true}
      allowAllClasses={allowAllClasses}
      allowAllSections={allowAllSections}
      allowAllGroups={allowAllGroups}
      departmentLabel={departmentLabel}
      classLabel={classLabel}
      sectionLabel={sectionLabel}
      groupLabel={groupLabel}
      departmentPlaceholder={departmentPlaceholder}
      classPlaceholder={classPlaceholder}
      sectionPlaceholder={sectionPlaceholder}
      groupPlaceholder={groupPlaceholder}
      allDepartmentLabel={t('allDepartments', 'All Departments')}
      allClassLabel={t('allClasses', 'All Classes')}
      allSectionLabel={t('allSections', 'All Sections')}
      allGroupLabel={t('allGroups', 'All Groups')}
      size="md"
    />
  ) : (
    unifiedHierarchyNode
  );

  return (
    <FilterBox
      className={className}
      showCardWrapper={showCardWrapper}
      collapsible={isUnifiedTop ? false : collapsible}
      defaultExpanded={defaultExpanded}
      expanded={controlledExpanded}
      onToggleExpanded={onToggleExpanded}
      storageKey={storageKey}
      primaryRow={primaryRow}
      secondaryRow={secondaryRow}
      scopeItems={isUnifiedTop ? [] : scopeItems}
      scopeLabel={""}
      hasActiveFilters={hasActiveFilters}
      onResetFilters={onResetFilters}
      activeFilterCount={activeFilterCount}
      footerActions={footerActions}
    >
      {({ moreButton, isExpanded, hasVisibleScope }) => (
        <>
          {/* Custom Action Children (e.g. Table Action Toolbar, SelectionActionBar, Analytics Toggle) */}
          {typeof children === 'function'
            ? (children as any)({ moreButton, isExpanded, hasVisibleScope })
            : children}

          {/* Routine Period Fast Selector Bar */}
          {showPeriodSwitcher && (
            <ClassPeriodSwitcherBar
              title={periodSwitcherTitle}
              allPeriodFilterOptions={allPeriodFilterOptions}
              activePeriodId={activePeriodId}
              onPeriodChange={onPeriodChange}
              getSlotCount={getSlotCount}
              getPeriodSubtitle={getPeriodSubtitle}
              headerRightAction={
                footerActions || moreButton ? (
                  <div className="flex items-center gap-2 flex-wrap justify-end">
                    {footerActions}
                    {moreButton}
                  </div>
                ) : null
              }
            />
          )}

          {/* Always render footerActions / More button cleanly when collapsible & not handled by period switcher or render-prop children */}
          {!showPeriodSwitcher && typeof children !== 'function' && (moreButton || footerActions) && (
            <div className="pt-1 flex items-center justify-between gap-2 text-xs select-none flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">{footerActions}</div>
              {moreButton && <div className="flex items-center gap-2 ms-auto">{moreButton}</div>}
            </div>
          )}
        </>
      )}
    </FilterBox>
  );
}

export { DailyClassroomFilterControls as LearningFilterControls };
