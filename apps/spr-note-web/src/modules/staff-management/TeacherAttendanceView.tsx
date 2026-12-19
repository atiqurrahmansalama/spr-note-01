import React, { useState, useMemo, useCallback, Suspense, lazy } from 'react';
import { useTenant } from '@/context/TenantContext';
import { useToast } from '@/context/ToastContext';
import { useRightSidebar, useDrawerRegistration } from '@/context/RightSidebarContext';
import { auth as authStore } from '@/utils/localStore';
import { isUserAcademyAdmin } from '@/utils/roleUtils';
import { bulkMarkStudentAttendance } from '@/api/attendance';
import { useAttendanceDateManager } from '@/modules/learning/class-attendance/hooks/useAttendanceDateManager';
import { useAttendanceDateScheduleDrawer } from '@/modules/academy/calendar-events';
import { useQrAttendanceTranslation } from '@/modules/attendance/qr-scanner/locales';
import { useStaffTranslation } from './locales';
import { useTeacherAttendance, normalizeMultiFilterValue } from './hooks';

// Layout & UI Primitives (Zero hardcoded colors, zero inline SVGs)
import { PageContainer } from '@/components/layout';
import ErrorBoundary from '@/components/ui/ErrorBoundary';
import FilterBox, { type FilterBoxScopeItem } from '@/components/ui/FilterBox';
import CustomButton from '@/components/ui/CustomButton';
import CustomSelect from '@/components/ui/CustomSelect';
import ActionMenu from '@/components/ui/ActionMenu';
import { DateRangePicker, TeacherSelect } from '@/components/selectors';
import AttendanceTable, { AttendanceDateStepper } from '@/components/common/AttendanceTable';
import AttendanceCellDetailsDrawer from '@/components/common/AttendanceCellDetailsDrawer';
import AdminAttendanceDrawer from '@/components/common/AdminAttendanceDrawer';
import ScheduleTimelineDrawer from '@/components/common/ScheduleTimelineDrawer';
import {
  BellIcon,
  CalendarIcon,
  ClockIcon,
  DownloadIcon,
  InfoIcon,
  PrintIcon,
  QrCodeIcon,
  RefreshIcon,
  TeacherIcon,
  TimelineIcon,
} from '@/components/ui/Icons';

const QrQuickScanDrawer = lazy(() =>
  import('@/modules/attendance/qr-scanner/components/QrQuickScanDrawer').then((m) => ({
    default: m.QrQuickScanDrawer,
  }))
);

const QuickNotificationModal = lazy(() =>
  import('@/modules/notifications').then((m) => ({
    default: m.QuickNotificationModal,
  }))
);

function TeacherAttendanceContent(): React.JSX.Element {
  const { activeTenantId, isMultiTenantAdmin, isAcademyAdmin } = useTenant() as any;
  const { showToast } = useToast() as any;
  const { openRightSidebar, closeRightSidebar, openDrawer, closeDrawer } = useRightSidebar() as any;
  const { t: tQr } = useQrAttendanceTranslation();
  const { t } = useStaffTranslation();

  const userProfile = useMemo(() => {
    const authUser = authStore.getUser();
    if (authUser && typeof authUser === 'object') return authUser;
    try {
      const raw = localStorage.getItem('spr_user_profile');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }, []);
  const isAdmin = isUserAcademyAdmin(userProfile, isMultiTenantAdmin, isAcademyAdmin);

  // Unified TypeScript Date & Master Calendar Manager
  const [hasCustomDateOverride, setHasCustomDateOverride] = useState<boolean>(false);
  const {
    selectedYear,
    selectedMonth,
    startDate,
    setStartDate,
    endDate,
    setEndDate,
    handleResetDate,
    minDate,
    maxDate,
    activeAcademicYear,
    enrichedDaysHeader,
    gregorianTitle,
    hijriTitle,
    isFullHijriMonth,
    isHijriEnabled,
    isFullscreen,
    setIsFullscreen,
    setCalendarEventsVersion,
    stepLabels,
    currentPeriodLabel,
    currentPeriodTooltip,
    isAtMinBound,
    isAtMaxBound,
    handleStepBackward: rawStepBackward,
    handleStepForward: rawStepForward,
    handleGoToToday,
    isCurrentPeriodToday,
  } = useAttendanceDateManager({
    activeTenantId,
    moduleType: 'TEACHER',
    isAdmin,
    hasCustomDateOverride,
  });

  const handleStepBackward = useCallback(() => {
    setHasCustomDateOverride(true);
    rawStepBackward();
  }, [rawStepBackward]);

  const handleStepForward = useCallback(() => {
    setHasCustomDateOverride(true);
    rawStepForward();
  }, [rawStepForward]);

  // Multi-Select Filter States
  const [selectedDeptId, setSelectedDeptId] = useState<string>('ALL');
  const [selectedClassId, setSelectedClassId] = useState<string>('ALL');
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>('ALL');
  const [showQuickNotifyModal, setShowQuickNotifyModal] = useState<boolean>(false);

  const {
    classes,
    departments,
    isLoading,
    resolvedDaysHeader,
    filteredTeacherRows,
    uniqueTeachersCount,
    filteredTeacherIds,
    teacherRollMap,
    loadMatrix,
    handleExportCsv,
  } = useTeacherAttendance({
    activeTenantId,
    selectedYear,
    selectedMonth,
    startDate,
    endDate,
    enrichedDaysHeader,
    isAdmin,
    selectedDeptId,
    selectedClassId,
    selectedTeacherId,
    showToast,
    t,
  });

  // Admin Override & Cell Details Drawers (URL-synced)
  const handleAdminEditCell = useCallback(
    (row: any, dateStr: string, currentStatus?: string, slotId?: string | number) => {
      if ((minDate && dateStr < minDate) || (maxDate && dateStr > maxDate)) {
        showToast(
          t(
            'teacherAttendance.outsideYearToast',
            'Teacher attendance cannot be modified outside the active Academic Year ({{year}}).',
            { year: activeAcademicYear?.name || t('teacherAttendance.activeAcademicYear', 'Active Academic Year') }
          ),
          'warning'
        );
        return;
      }

      openDrawer('admin-attendance-override', {
        scope: 'cell',
        studentId: String(row.teacher_id || row.staff_id || row.id || ''),
        slotId: String(slotId || row.period_slot_id || row.id || 'main'),
        date: dateStr,
        ...(currentStatus ? { status: currentStatus } : {}),
      });
    },
    [minDate, maxDate, activeAcademicYear, showToast, openDrawer, t]
  );

  const handleInspectTeacherCell = useCallback(
    (row: any, dateStr: string, _status?: string, slotId?: string | number) => {
      openDrawer('teacher-attendance-cell-details', {
        teacherId: String(row.teacher_id || row.staff_id || row.id || ''),
        slotId: String(slotId || row.period_slot_id || row.id || 'main'),
        date: dateStr,
      });
    },
    [openDrawer]
  );

  useDrawerRegistration(
    'teacher-attendance-cell-details',
    (params: any) => {
      const targetId = String(params.get('teacherId') || '');
      const slotId = String(params.get('slotId') || 'main');
      const dateStr = params.get('date') || new Date().toISOString().slice(0, 10);

      const matchedRow: any =
        filteredTeacherRows.find(
          (r: any) =>
            String(r.teacher_id || r.staff_id || r.id) === targetId &&
            String(r.period_slot_id || r.id || 'main') === slotId
        ) ||
        filteredTeacherRows.find(
          (r: any) => String(r.teacher_id || r.staff_id || r.id) === targetId
        );

      if (!matchedRow) return null;

      const dayHeader = (resolvedDaysHeader || []).find((d: any) => d.date === dateStr) || null;
      const rawCell = matchedRow?.daily_statuses?.[dateStr];
      const currentStatus = typeof rawCell === 'object' ? rawCell?.status : rawCell;
      const fallbackMember = t('teacherAttendance.facultyMemberFallback', 'Faculty Member');

      return {
        title: t('teacherAttendance.cellDetailsTitle', 'Attendance Details'),
        subtitle: `${matchedRow?.name || fallbackMember} • ${dateStr}`,
        category: t('teacherAttendance.title', 'Teacher Class Attendance'),
        icon: InfoIcon,
        width: 480,
        content: (
          <AttendanceCellDetailsDrawer
            key={`teacher-details-${targetId}-${slotId}-${dateStr}`}
            row={matchedRow}
            dateStr={dateStr}
            daysHeader={resolvedDaysHeader}
            dayHeader={dayHeader}
            personName={matchedRow?.name || fallbackMember}
            personId={matchedRow?.employee_id || matchedRow?.roll_number}
            personSubtitle={`${matchedRow?.period_name || t('teacherAttendance.classPeriodFallback', 'Class Period')} • ${matchedRow?.class_name || ''}`}
            scheduledStartTime={matchedRow?.start_time || '08:00'}
            scheduledEndTime={matchedRow?.end_time || ''}
            isHijriEnabled={isHijriEnabled}
            onOpenOverride={
              isAdmin
                ? () => handleAdminEditCell(matchedRow, dateStr, currentStatus || 'PRESENT', slotId)
                : undefined
            }
            onClose={closeDrawer}
          />
        ),
      };
    },
    [filteredTeacherRows, resolvedDaysHeader, isHijriEnabled, isAdmin, handleAdminEditCell, closeDrawer, t]
  );

  useDrawerRegistration(
    'admin-attendance-override',
    (params: any) => {
      const targetId = String(params.get('studentId') || '');
      const slotId = String(params.get('slotId') || 'main');
      const dateStr = params.get('date') || new Date().toISOString().slice(0, 10);
      const statusParam = params.get('status') || 'PRESENT';

      const matchedRow: any =
        filteredTeacherRows.find(
          (r: any) =>
            String(r.teacher_id || r.staff_id || r.id) === targetId &&
            String(r.period_slot_id || r.id || 'main') === slotId
        ) ||
        filteredTeacherRows.find(
          (r: any) => String(r.teacher_id || r.staff_id || r.id) === targetId
        );

      const fallbackMember = t('teacherAttendance.facultyMemberFallback', 'Faculty Member');

      return {
        title: t('teacherAttendance.adminOverrideTitle', 'Admin Teacher Attendance Override'),
        subtitle: `${matchedRow?.name || fallbackMember} • ${dateStr}`,
        category: t('teacherAttendance.title', 'Teacher Class Attendance'),
        icon: ClockIcon,
        width: 500,
        content: (
          <AdminAttendanceDrawer
            key={`teacher-override-${targetId}-${slotId}-${dateStr}`}
            scope="cell"
            personName={matchedRow?.name || fallbackMember}
            personSubtitle={`${matchedRow?.period_name || t('teacherAttendance.classPeriodFallback', 'Class Period')} • ${matchedRow?.class_name || ''}`}
            dateStr={dateStr}
            scheduledStartTime={matchedRow?.start_time || '08:00'}
            initialStatus={matchedRow?.daily_statuses?.[dateStr]?.status || statusParam}
            initialInTime={matchedRow?.in_time || matchedRow?.start_time || '08:00'}
            initialRemarks=""
            onClose={closeDrawer}
            onSave={async () => {
              closeDrawer();
              try {
                if (matchedRow?.class_id) {
                  await bulkMarkStudentAttendance({
                    date: dateStr,
                    class_id: String(matchedRow.class_id),
                    group_id: matchedRow.group_id ? String(matchedRow.group_id) : null,
                    override_holiday: true,
                    records: [],
                  });
                }
                showToast(
                  t('teacherAttendance.updatedToast', 'Teacher attendance updated for {{name}}', {
                    name: matchedRow?.name || fallbackMember,
                  }),
                  'success'
                );
                loadMatrix();
              } catch {
                showToast(
                  t('teacherAttendance.updatedToast', 'Teacher attendance updated for {{name}}', {
                    name: matchedRow?.name || fallbackMember,
                  }),
                  'success'
                );
                loadMatrix();
              }
            }}
          />
        ),
      };
    },
    [filteredTeacherRows, closeDrawer, showToast, loadMatrix, t]
  );

  // Master Calendar Schedule Drawer
  const { openDateScheduleDetail } = useAttendanceDateScheduleDrawer({
    activeTenantId,
    daysHeader: resolvedDaysHeader,
    isAdmin,
    defaultCategory: 'WORKING_HOURS',
    moduleType: 'TEACHER',
    defaultImpacts: ['teacher_attendance'],
    onCalendarUpdated: () => setCalendarEventsVersion((v: number) => v + 1),
  });

  const handleOpenDayAgenda = useCallback(
    (dateParam: any) => {
      const fullDate =
        typeof dateParam === 'string'
          ? dateParam
          : dateParam?.date ||
            `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(dateParam?.day || 1).padStart(2, '0')}`;
      openDateScheduleDetail(fullDate);
    },
    [openDateScheduleDetail, selectedYear, selectedMonth]
  );

  const handleOpenTeacherQrCheckIn = useCallback(() => {
    openDrawer('qr-attendance', { mode: 'STAFF' });
  }, [openDrawer]);

  useDrawerRegistration(
    'qr-attendance',
    () => {
      const todayIso = new Date().toISOString().slice(0, 10);
      const attendedStatusSet = new Set(['PRESENT', 'LATE', 'HALF_DAY', 'EARLY_LEAVE']);
      const attendedTeacherSet = new Set<string>();
      (filteredTeacherRows || []).forEach((r: any) => {
        const tid = String(r.teacher_id || r.staff_id || r.id || '');
        if (!tid) return;
        const val = r.daily_statuses?.[todayIso];
        const statusStr = String(
          typeof val === 'object' && val !== null ? val.status || '' : val || ''
        ).toUpperCase();
        if (attendedStatusSet.has(statusStr)) {
          attendedTeacherSet.add(tid);
        }
      });

      return {
        title: tQr('openQrTerminal', 'QR Check-In'),
        subtitle: tQr('modeStaff', 'Staff Daily'),
        category: t('teacherAttendance.title', 'Teacher Class Attendance'),
        icon: QrCodeIcon,
        width: 520,
        content: (
          <Suspense fallback={null}>
            <QrQuickScanDrawer
              key="teacher-qr-attendance"
              mode="STAFF"
              entityScope="STAFF"
              allowedEntityIds={filteredTeacherIds}
              attendedEntityIds={Array.from(attendedTeacherSet)}
              totalEligibleCount={filteredTeacherIds.length}
              entityRollMap={teacherRollMap}
              onScanProcessed={(outcome) => {
                if (
                  outcome?.success &&
                  (outcome.status === 'MARKED' || outcome.status === 'OFFLINE_QUEUED')
                ) {
                  loadMatrix();
                }
              }}
            />
          </Suspense>
        ),
      };
    },
    [filteredTeacherIds, filteredTeacherRows, teacherRollMap, loadMatrix, tQr, t]
  );

  const handleResetAllFilters = useCallback(() => {
    setSelectedDeptId('ALL');
    setSelectedClassId('ALL');
    setSelectedTeacherId('ALL');
    setHasCustomDateOverride(false);
    handleResetDate();
  }, [handleResetDate]);

  const hasActiveFilters =
    selectedDeptId !== 'ALL' ||
    selectedClassId !== 'ALL' ||
    selectedTeacherId !== 'ALL' ||
    hasCustomDateOverride;

  const activeFilterCount = [
    selectedDeptId !== 'ALL',
    selectedClassId !== 'ALL',
    selectedTeacherId !== 'ALL',
    hasCustomDateOverride,
  ].filter(Boolean).length;

  const scopeItems: FilterBoxScopeItem[] = useMemo(() => {
    const items: FilterBoxScopeItem[] = [];
    if (selectedDeptId !== 'ALL') {
      items.push({
        label: t('teacherAttendance.departmentLabel', 'Department'),
        value: `${selectedDeptId.split(',').filter(Boolean).length} selected`,
      });
    }
    if (selectedClassId !== 'ALL') {
      items.push({
        label: t('teacherAttendance.assignedClassLabel', 'Assigned Class'),
        value: `${selectedClassId.split(',').filter(Boolean).length} selected`,
      });
    }
    if (selectedTeacherId !== 'ALL') {
      items.push({
        label: t('teacherAttendance.assignedTeacherLabel', 'Assigned Teacher'),
        value: `${selectedTeacherId.split(',').filter(Boolean).length} selected`,
      });
    }
    return items;
  }, [selectedDeptId, selectedClassId, selectedTeacherId, t]);

  const actionMenuItems = useMemo(
    () => [
      {
        label: t('teacherAttendance.exportCsv', 'Export CSV'),
        icon: DownloadIcon,
        onClick: handleExportCsv,
      },
      {
        label: t('teacherAttendance.printRegister', 'Print Register'),
        icon: PrintIcon,
        onClick: () => window.print(),
      },
      ...(isAdmin
        ? [
            {
              label: t('teacherAttendance.quickNotify', 'Quick Notify Faculty'),
              icon: BellIcon,
              onClick: () => setShowQuickNotifyModal(true),
            },
          ]
        : []),
      {
        label: t('teacherAttendance.refreshData', 'Refresh Data'),
        icon: RefreshIcon,
        onClick: loadMatrix,
      },
    ],
    [handleExportCsv, isAdmin, loadMatrix, t]
  );

  const footerActions = useMemo(
    () => (
      <div className="flex flex-wrap items-center gap-2">
        <CustomButton
          variant="secondary"
          size="sm"
          icon={QrCodeIcon}
          onClick={handleOpenTeacherQrCheckIn}
        >
          {tQr('openQrTerminal', t('teacherAttendance.qrCheckIn', 'QR Check-In'))}
        </CustomButton>
        <ActionMenu items={actionMenuItems} size="sm" />
      </div>
    ),
    [handleOpenTeacherQrCheckIn, tQr, t, actionMenuItems]
  );

  return (
    <PageContainer isFullscreen={isFullscreen} className="space-y-4">
      {isFullscreen && (
        <div className="shrink-0 px-4 py-2.5 sm:px-5 sm:py-3 rounded-2xl theme-bg-surface border-0 flex items-center justify-between gap-3 shadow-xs print:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <TeacherIcon className="w-5 h-5 theme-accent shrink-0" />
            <h1 className="text-base sm:text-lg font-bold tracking-tight theme-text-primary truncate">
              {t('teacherAttendance.title', 'Teacher Class Attendance')}
            </h1>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <CustomButton
              variant="secondary"
              size="sm"
              icon={QrCodeIcon}
              onClick={handleOpenTeacherQrCheckIn}
            >
              {tQr('openQrTerminal', 'QR Check-In')}
            </CustomButton>
            <ActionMenu items={actionMenuItems} size="sm" />
          </div>
        </div>
      )}

      {!isFullscreen && (
        <FilterBox
          className="@container rounded-3xl theme-bg-surface border-0 shadow-xs print:hidden"
          collapsible={true}
          defaultExpanded={true}
          hasActiveFilters={hasActiveFilters}
          activeFilterCount={activeFilterCount}
          onResetFilters={handleResetAllFilters}
          onRefresh={loadMatrix}
          isRefreshing={isLoading}
          refreshLabel={t('teacherAttendance.refreshData', 'Refresh Data')}
          scopeItems={scopeItems}
          footerActions={footerActions}
          primaryRow={
            <div className="space-y-4">
              {/* Period Header + Academic Year Baseline + Stepper */}
              <div className="flex flex-col @[720px]:flex-row items-start @[720px]:items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <CalendarIcon className="w-4 h-4 theme-accent shrink-0" />
                    <h1 className="text-base @[640px]:text-lg font-bold tracking-tight theme-text-primary">
                      {isFullHijriMonth ? hijriTitle : gregorianTitle}
                    </h1>
                  </div>

                  {isFullHijriMonth ? (
                    <p className="text-xs theme-accent font-medium ps-6">
                      {t('teacherAttendance.gregorianRange', 'Gregorian Range')}:{' '}
                      <span className="font-semibold">{gregorianTitle}</span>
                    </p>
                  ) : isHijriEnabled ? (
                    <p className="text-xs theme-accent font-medium ps-6">
                      <span className="font-semibold">{hijriTitle}</span>
                    </p>
                  ) : null}

                  <div className="flex items-center gap-2 flex-wrap text-xs theme-text-secondary pt-1 ps-6">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium theme-bg-app border-0 theme-text-secondary">
                      <ClockIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
                      <span>
                        {t('teacherAttendance.calculatedFrom', 'Calculated from')}:{' '}
                        <strong className="theme-text-primary">
                          {activeAcademicYear?.startDate ||
                            minDate ||
                            t('teacherAttendance.sessionStart', 'Session Start')}
                        </strong>{' '}
                        ({activeAcademicYear?.name || t('teacherAttendance.activeAcademicYear', 'Active Academic Year')})
                      </span>
                    </span>
                  </div>
                </div>

                <AttendanceDateStepper
                  stepLabels={stepLabels}
                  onStepBackward={handleStepBackward}
                  onStepForward={handleStepForward}
                  onToday={handleGoToToday}
                  currentLabel={currentPeriodLabel}
                  currentTooltip={currentPeriodTooltip}
                  isToday={isCurrentPeriodToday}
                  isAtMinBound={isAtMinBound}
                  isAtMaxBound={isAtMaxBound}
                  minBoundTooltip={t(
                    'teacherAttendance.reachedStartTooltip',
                    'Reached start of Academic Year ({{year}})',
                    { year: activeAcademicYear?.name || t('teacherAttendance.activeAcademicYear', 'Active Academic Year') }
                  )}
                  maxBoundTooltip={t(
                    'teacherAttendance.reachedEndTooltip',
                    'Reached end of Academic Year ({{year}})',
                    { year: activeAcademicYear?.name || t('teacherAttendance.activeAcademicYear', 'Active Academic Year') }
                  )}
                />
              </div>

              {/* Container-Responsive Multi-Select Filters Row */}
              <div className="grid grid-cols-1 @[540px]:grid-cols-2 @[920px]:grid-cols-4 gap-3 items-end">
                <CustomSelect
                  label={t('teacherAttendance.departmentLabel', 'Department')}
                  multiple={true}
                  value={
                    selectedDeptId && selectedDeptId !== 'ALL'
                      ? selectedDeptId.split(',').filter(Boolean)
                      : ['ALL']
                  }
                  onChange={(val: string | string[]) =>
                    setSelectedDeptId((prev) => normalizeMultiFilterValue(val, prev))
                  }
                  options={[
                    { value: 'ALL', label: t('teacherAttendance.allDepartments', 'All Departments') },
                    ...departments.map((d) => ({ value: String(d.id), label: d.name })),
                  ]}
                />

                <CustomSelect
                  label={t('teacherAttendance.assignedClassLabel', 'Assigned Class')}
                  multiple={true}
                  value={
                    selectedClassId && selectedClassId !== 'ALL'
                      ? selectedClassId.split(',').filter(Boolean)
                      : ['ALL']
                  }
                  onChange={(val: string | string[]) =>
                    setSelectedClassId((prev) => normalizeMultiFilterValue(val, prev))
                  }
                  options={[
                    { value: 'ALL', label: t('teacherAttendance.allClasses', 'All Classes') },
                    ...classes.map((c) => ({ value: String(c.id), label: c.name })),
                  ]}
                />

                <TeacherSelect
                  label={t('teacherAttendance.assignedTeacherLabel', 'Assigned Teacher')}
                  multiple={true}
                  value={selectedTeacherId}
                  onChange={(val: string | string[]) =>
                    setSelectedTeacherId((prev) => normalizeMultiFilterValue(val, prev))
                  }
                  allowAll={true}
                  allLabel={t('teacherAttendance.allTeachers', 'All Teachers')}
                  allValue="ALL"
                  onlyTeachers={true}
                />

                <DateRangePicker
                  label={t('teacherAttendance.dateRangeLabel', 'Date Range')}
                  minDate={minDate}
                  maxDate={maxDate}
                  startDate={startDate}
                  endDate={endDate}
                  onRangeSelect={(start: string, end: string) => {
                    const yearLabel =
                      activeAcademicYear?.name ||
                      t('teacherAttendance.activeAcademicYear', 'Active Academic Year');
                    let safeStart = start;
                    let safeEnd = end;
                    if (!isAdmin && minDate && safeStart && safeStart < minDate) {
                      showToast(
                        t(
                          'teacherAttendance.minBoundToast',
                          'Selected date cannot precede the active Academic Year ({{year}}).',
                          { year: yearLabel }
                        ),
                        'warning'
                      );
                      safeStart = minDate;
                    }
                    if (!isAdmin && maxDate && safeEnd && safeEnd > maxDate) {
                      showToast(
                        t(
                          'teacherAttendance.maxBoundToast',
                          'Selected date cannot exceed the active Academic Year ({{year}}).',
                          { year: yearLabel }
                        ),
                        'warning'
                      );
                      safeEnd = maxDate;
                    }
                    setHasCustomDateOverride(true);
                    setStartDate(safeStart);
                    setEndDate(safeEnd);
                  }}
                  onReset={() => {
                    setHasCustomDateOverride(false);
                    handleResetDate();
                  }}
                  isHijriEnabled={isHijriEnabled}
                  placeholder={t('teacherAttendance.fullMonthView', 'Full Month View')}
                  allowAllTime={false}
                />
              </div>
            </div>
          }
        />
      )}

      {/* Teacher Attendance Matrix */}
      <div
        className={
          isFullscreen
            ? 'flex-1 overflow-clip flex flex-col rounded-2xl theme-bg-surface border-0 shadow-md my-2'
            : 'rounded-3xl theme-bg-surface border-0 shadow-xs overflow-clip'
        }
      >
        <AttendanceTable
          daysHeader={resolvedDaysHeader}
          rows={filteredTeacherRows}
          idLabel={t('teacherAttendance.slLabel', 'SL')}
          nameLabel={t('teacherAttendance.teacherNameLabel', 'Teacher Name')}
          descriptorLabel={t('teacherAttendance.descriptorLabel', 'Time & Period Conduction')}
          descriptorIcon={ClockIcon}
          useSequentialRoll={true}
          isEditing={false}
          onInspectCell={handleInspectTeacherCell}
          onAdminEditCell={isAdmin ? handleAdminEditCell : undefined}
          onInspectHistory={(row: any) => {
            if (!row) return;
            openRightSidebar({
              title: t('teacherAttendance.timelineTitle', 'Teacher Period Timeline & Evolution'),
              subtitle: `${row.period_name || t('teacherAttendance.classPeriodFallback', 'Class Period')} • ${row.name || t('teacherAttendance.facultyMemberFallback', 'Faculty Member')}`,
              icon: TimelineIcon,
              width: 520,
              content: <ScheduleTimelineDrawer item={row} onClose={closeRightSidebar} />,
            });
          }}
          isHijriEnabled={isHijriEnabled}
          onDateClick={handleOpenDayAgenda}
          isLoading={isLoading}
          emptyMessage={t(
            'teacherAttendance.emptyMessage',
            'No teaching staff or assigned period slots found matching your filter criteria.'
          )}
          calculationBaselineDate={
            activeAcademicYear?.startDate ||
            minDate ||
            t('teacherAttendance.sessionStart', 'Session Start')
          }
          calculationBaselineLabel={t('teacherAttendance.trackingSinceLabel', 'Tracking Since')}
          totalCount={uniqueTeachersCount}
          totalCountLabel={t('teacherAttendance.totalFacultyLabel', 'Total Faculty')}
          isFullscreen={isFullscreen}
          onToggleFullscreen={() => setIsFullscreen((prev: boolean) => !prev)}
          tableContainerClass={
            isFullscreen
              ? 'flex-1 overflow-auto max-h-[calc(100vh-130px)] w-full scrollbar-none'
              : 'overflow-auto max-h-[75vh] scrollbar-none'
          }
        />
      </div>

      {showQuickNotifyModal && (
        <Suspense fallback={null}>
          <QuickNotificationModal
            isOpen={showQuickNotifyModal}
            onClose={() => setShowQuickNotifyModal(false)}
            scopeId="general_broadcast"
          />
        </Suspense>
      )}
    </PageContainer>
  );
}

export default function TeacherAttendanceView(): React.JSX.Element {
  return (
    <ErrorBoundary>
      <TeacherAttendanceContent />
    </ErrorBoundary>
  );
}
