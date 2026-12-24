import React, {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
  Suspense,
  lazy,
} from 'react';
import { useTenant } from '@/context/TenantContext';
import { useAcademicSession } from '@/context/AcademicSessionContext';
import { useToast } from '@/context/ToastContext';
import { useRightSidebar, useDrawerRegistration } from '@/context/RightSidebarContext';
import { academicYearsStore, auth as authStore } from '@/utils/localStore';
import { isUserAcademyAdmin } from '@/utils/roleUtils';
import { useAttendanceDateScheduleDrawer } from '@/modules/academy/calendar-events';
import { useStaffTranslation } from '@/modules/staff-management/locales';
import {
  useAttendanceDateManager,
  AttendanceTable,
  TakeAttendanceButton,
  AttendanceDateStepper,
  AttendanceAnalyticsPanel,
  AttendanceAnalyticsToggleButton,
  AttendanceCellDetailsDrawer,
  AttendanceRegisterDetailsDrawer,
  useAttendanceRegisterDetailsTranslation,
  AdminAttendanceDrawer,
  type DayHeaderItem,
  type AdminAttendanceSavePayload,
} from '@/modules/attendance/shared';
import {
  useStaffDailyAttendance,
  normalizeMultiFilterValue,
  type StaffDailyRowItem,
} from './hooks';

// Layout & UI Primitives (Zero hardcoded colors, zero inline SVGs)
import { PageContainer } from '@/components/layout';
import ErrorBoundary from '@/components/ui/ErrorBoundary';
import FilterBox, { type FilterBoxScopeItem } from '@/components/ui/FilterBox';
import CustomButton from '@/components/ui/CustomButton';
import FullscreenButton from '@/components/ui/FullscreenButton';
import CustomSelect from '@/components/ui/CustomSelect';
import ActionMenu from '@/components/ui/ActionMenu';
import SyncToDbButton from '@/components/common/SyncToDbButton';
import { AcademicYearSelect, DepartmentSelect, DateRangePicker } from '@/components/selectors';
import ScheduleTimelineDrawer, {
  type ScheduleTimelineItem,
} from '@/components/common/ScheduleTimelineDrawer';
import {
  BellIcon,
  CalendarIcon,
  CloudIcon,
  DownloadIcon,
  InfoIcon,
  PrintIcon,
  QrCodeIcon,
  UsersIcon,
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

interface StaffDrawerOverrideTarget {
  row: StaffDailyRowItem;
  dateStr: string;
  currentStatus: string;
  inTime: string;
  remarks: string;
}

interface StaffCellDetailsTarget {
  row: StaffDailyRowItem;
  dateStr: string;
  dayHeader?: DayHeaderItem;
}

const ROLE_FILTER_VALUES = ['TEACHING', 'GENERAL'] as const;

function parseMultiValues(raw: string): string[] {
  if (!raw || raw === 'ALL') return ['ALL'];
  const parts = raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s && s !== 'ALL');
  return parts.length > 0 ? parts : ['ALL'];
}

export interface StaffDailyAttendanceViewProps {
  isEmbedded?: boolean;
}

function StaffDailyAttendanceContent({
  isEmbedded = false,
}: StaffDailyAttendanceViewProps): React.JSX.Element {
  const { activeTenantId, isMultiTenantAdmin, isAcademyAdmin } = useTenant() as any;
  const { activeYear: globalActiveYear } = useAcademicSession();
  const { showToast } = useToast() as any;
  const { openDrawer, closeDrawer } = useRightSidebar() as any;
  const { t: tDetails } = useAttendanceRegisterDetailsTranslation();
  const { t, language } = useStaffTranslation();

  const userProfile = useMemo(() => {
    const u = authStore.getUser();
    if (u && typeof u === 'object') return u;
    try {
      const raw = localStorage.getItem('spr_user_profile');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }, []);

  const isAdmin = isUserAcademyAdmin(userProfile, isMultiTenantAdmin, isAcademyAdmin);

  const defaultAcademicYearId = String(
    globalActiveYear?.id || academicYearsStore.getActiveYear(activeTenantId)?.id || ''
  );
  const [selectedAcademicYearId, setSelectedAcademicYearId] = useState<string>(defaultAcademicYearId);

  useEffect(() => {
    setSelectedAcademicYearId(defaultAcademicYearId);
  }, [activeTenantId, defaultAcademicYearId]);

  // Unified Date & Master Calendar Manager
  const [hasCustomDateOverride, setHasCustomDateOverride] = useState<boolean>(false);
  const {
    minDate,
    maxDate,
    activeAcademicYear,
    selectedYear,
    selectedMonth,
    startDate,
    setStartDate,
    endDate,
    setEndDate,
    handleResetDate,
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
    moduleType: 'STAFF',
    isAdmin,
    academicYearId: selectedAcademicYearId || null,
    enforceAcademicBounds: Boolean(selectedAcademicYearId),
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

  // Multi-select filter states
  const [selectedDepartmentId, setSelectedDepartmentId] = useState<string>('ALL');
  const [selectedRoleType, setSelectedRoleType] = useState<string>('ALL');
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [showQuickNotifyModal, setShowQuickNotifyModal] = useState<boolean>(false);

  const {
    staffRows,
    timingPolicy,
    isLoading,
    pendingSyncCount,
    isSyncing,
    loadData,
    commitAttendanceUpdate,
    handleToggleCell,
    handleSyncOutbox,
    handleExportCsv,
  } = useStaffDailyAttendance({
    activeTenantId,
    academicYearName: activeAcademicYear?.name || '',
    startDate,
    endDate,
    enrichedDaysHeader,
    isAdmin,
    userProfile,
    departmentFilter: selectedDepartmentId,
    roleFilter: selectedRoleType,
    staffMemberFilter: 'ALL',
    language,
    showToast,
    t,
  });

  // Master Calendar Schedule Drawer on Date Column Click
  const { openDateScheduleDetail } = useAttendanceDateScheduleDrawer({
    activeTenantId,
    daysHeader: enrichedDaysHeader,
    isAdmin,
    moduleType: 'STAFF',
    defaultImpacts: DEFAULT_STAFF_CALENDAR_IMPACTS,
    onCalendarUpdated: () => setCalendarEventsVersion((v) => v + 1),
  });

  // Stabilized Drawer States & Refs
  const [drawerOverrideTarget, setDrawerOverrideTarget] =
    useState<StaffDrawerOverrideTarget | null>(null);
  const [drawerDetailsTarget, setDrawerDetailsTarget] =
    useState<StaffCellDetailsTarget | null>(null);
  const [drawerTimelineItem, setDrawerTimelineItem] = useState<ScheduleTimelineItem | null>(null);

  const overrideTargetRef = useRef<StaffDrawerOverrideTarget | null>(drawerOverrideTarget);
  overrideTargetRef.current = drawerOverrideTarget;
  const detailsTargetRef = useRef<StaffCellDetailsTarget | null>(drawerDetailsTarget);
  detailsTargetRef.current = drawerDetailsTarget;
  const timelineItemRef = useRef<ScheduleTimelineItem | null>(drawerTimelineItem);
  timelineItemRef.current = drawerTimelineItem;

  const commitRef = useRef(commitAttendanceUpdate);
  commitRef.current = commitAttendanceUpdate;
  const closeDrawerRef = useRef(closeDrawer);
  closeDrawerRef.current = closeDrawer;
  const openDrawerRef = useRef(openDrawer);
  openDrawerRef.current = openDrawer;
  const timingPolicyRef = useRef(timingPolicy);
  timingPolicyRef.current = timingPolicy;
  const daysHeaderRef = useRef(enrichedDaysHeader);
  daysHeaderRef.current = enrichedDaysHeader;
  const isAdminRef = useRef(isAdmin);
  isAdminRef.current = isAdmin;
  const isHijriEnabledRef = useRef(isHijriEnabled);
  isHijriEnabledRef.current = isHijriEnabled;

  const staffRowsRef = useRef(staffRows);
  staffRowsRef.current = staffRows;
  const loadDataRef = useRef(loadData);
  loadDataRef.current = loadData;

  useDrawerRegistration(
    'staff_daily_admin_override',
    useCallback(
      () =>
        overrideTargetRef.current
          ? {
              title: t('dailyAttendance.adminOverrideTitle', 'Admin Override — Staff Attendance'),
              category: t('dailyAttendance.title', 'Staff Daily Attendance'),
              width: 520,
              content: (
                <AdminAttendanceDrawer
                  key={`staff-ovr-${overrideTargetRef.current.row.id}-${overrideTargetRef.current.dateStr}`}
                  scope="cell"
                  personName={overrideTargetRef.current.row.name}
                  personSubtitle={`${overrideTargetRef.current.row.staff_designation} (${overrideTargetRef.current.row.employee_id})`}
                  dateStr={overrideTargetRef.current.dateStr}
                  scheduledStartTime={timingPolicyRef.current?.staff_duty_start_time || '08:00'}
                  initialStatus={overrideTargetRef.current.currentStatus || 'PRESENT'}
                  initialInTime={overrideTargetRef.current.inTime || ''}
                  initialRemarks={overrideTargetRef.current.remarks || ''}
                  onSave={async (payload: AdminAttendanceSavePayload) => {
                    const target = overrideTargetRef.current;
                    if (!target) return;
                    await commitRef.current(
                      target.row.id,
                      payload.dateStr || target.dateStr,
                      payload.status,
                      payload.in_time,
                      payload.remarks
                    );
                    closeDrawerRef.current();
                  }}
                  onClose={() => closeDrawerRef.current()}
                />
              ),
            }
          : null,
      [t]
    ),
    [drawerOverrideTarget]
  );

  useDrawerRegistration(
    'staff_daily_cell_details',
    useCallback(
      () => {
        const target = detailsTargetRef.current;
        if (!target) return null;
        return {
          title: t('dailyAttendance.cellDetailsTitle', 'Attendance Details'),
          category: t('dailyAttendance.title', 'Staff Daily Attendance'),
          width: 480,
          content: (
            <AttendanceCellDetailsDrawer
              key={`staff-details-${target.row.id}-${target.dateStr}`}
              row={target.row}
              dateStr={target.dateStr}
              daysHeader={daysHeaderRef.current}
              dayHeader={target.dayHeader}
              personName={target.row.name}
              personId={target.row.employee_id}
              personSubtitle={[target.row.staff_designation, target.row.staff_category_label]
                .filter((v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx)
                .join(' • ')}
              scheduledStartTime={timingPolicyRef.current?.staff_duty_start_time || '08:00'}
              scheduledEndTime={timingPolicyRef.current?.staff_duty_end_time || '17:00'}
              isHijriEnabled={isHijriEnabledRef.current}
              onOpenOverride={
                isAdminRef.current
                  ? () => {
                      const rec = target.row.cell_meta?.[target.dateStr]?.record;
                      setDrawerOverrideTarget({
                        row: target.row,
                        dateStr: target.dateStr,
                        currentStatus: rec?.status || 'PRESENT',
                        inTime: rec?.in_time || '',
                        remarks: rec?.remarks || '',
                      });
                      openDrawerRef.current('staff_daily_admin_override');
                    }
                  : undefined
              }
              onClose={() => closeDrawerRef.current()}
            />
          ),
        };
      },
      [t]
    ),
    [drawerDetailsTarget]
  );

  useDrawerRegistration(
    'staff_daily_schedule_timeline',
    useCallback(
      () =>
        timelineItemRef.current
          ? {
              title: t('dailyAttendance.timelineTitle', 'Staff Attendance Timelines & Rules'),
              category: t('dailyAttendance.title', 'Staff Daily Attendance'),
              width: 520,
              content: (
                <ScheduleTimelineDrawer
                  key={`staff-tl-${timelineItemRef.current.id || 'policy'}`}
                  item={timelineItemRef.current}
                  onClose={() => closeDrawerRef.current()}
                />
              ),
            }
          : null,
      [t]
    ),
    [drawerTimelineItem]
  );

  useDrawerRegistration(
    'staff_daily_qr_checkin',
    useCallback(() => {
      const attendedIds = staffRowsRef.current
        .filter((r) => {
          const st = r.daily_statuses?.[startDate];
          const code = typeof st === 'object' ? st?.status : st;
          return code === 'PRESENT' || code === 'LATE';
        })
        .map((r) => String(r.id));

      return {
        title: t('dailyAttendance.qrScanner', 'QR Check-in Scanner'),
        category: t('dailyAttendance.title', 'Staff Daily Attendance'),
        width: 540,
        content: (
          <Suspense fallback={null}>
            <QrQuickScanDrawer
              mode="STAFF"
              entityScope="STAFF"
              allowedEntityIds={staffRowsRef.current.map((r) => String(r.id))}
              attendedEntityIds={attendedIds}
              totalEligibleCount={staffRowsRef.current.length}
              markedAttendanceCount={attendedIds.length}
              scopeLabel={gregorianTitle}
              onScanProcessed={() => {
                loadDataRef.current();
              }}
            />
          </Suspense>
        ),
      };
    }, [startDate, gregorianTitle, t]),
    [startDate, gregorianTitle]
  );

  const handleOpenAdminOverride = useCallback(
    (row: any, dateStr: string, status?: string) => {
      const typedRow = row as StaffDailyRowItem;
      const cellTiming = typedRow.cell_meta?.[dateStr]?.timingState;
      const joiningBound = typedRow.joining_date || '';
      if (
        status === 'NOT_APPLICABLE' ||
        cellTiming?.state === 'BEFORE_ONBOARDING' ||
        (joiningBound && dateStr < joiningBound)
      ) {
        showToast(
          joiningBound
            ? t(
                'dailyAttendance.beforeJoiningError',
                'Staff attendance starts on {{date}}. Cannot mark attendance for earlier dates.',
                { date: joiningBound }
              )
            : t(
                'dailyAttendance.notStartedError',
                'Attendance tracking had not started on {{date}}.',
                { date: dateStr }
              ),
          'error'
        );
        return;
      }

      const cellRec = typedRow.cell_meta?.[dateStr]?.record;
      setDrawerOverrideTarget({
        row: typedRow,
        dateStr,
        currentStatus: status || cellRec?.status || 'PRESENT',
        inTime: cellRec?.in_time || '',
        remarks: cellRec?.remarks || '',
      });
      openDrawer('staff_daily_admin_override');
    },
    [openDrawer]
  );

  const handleInspectCell = useCallback(
    (row: any, dateStr: string, _status?: string, _slotId?: string | number, dayHeader?: DayHeaderItem) => {
      setDrawerDetailsTarget({
        row: row as StaffDailyRowItem,
        dateStr,
        dayHeader,
      });
      openDrawer('staff_daily_cell_details');
    },
    [openDrawer]
  );

  const handleOpenTimeline = useCallback(() => {
    setDrawerTimelineItem({
      id: 'staff-policy',
      name: t('dailyAttendance.timelineTitle', 'Staff Attendance Timelines & Rules'),
      descriptorLabel: t('dailyAttendance.roleLabel', 'Role / Category'),
      sub_title: timingPolicy?.staff_duty_start_time
        ? `${timingPolicy.staff_duty_start_time} - ${timingPolicy?.staff_duty_end_time || '17:00'}`
        : '08:00 - 17:00',
      start_time: timingPolicy?.staff_duty_start_time || '08:00',
      end_time: timingPolicy?.staff_duty_end_time || '17:00',
      effective_from: timingPolicy?.effective_from || null,
      history_log: Array.isArray(timingPolicy?.history_log) ? timingPolicy.history_log : [],
    });
    openDrawer('staff_daily_schedule_timeline');
  }, [timingPolicy, openDrawer, t]);

  const handleOpenQrDrawer = useCallback(() => {
    openDrawer('staff_daily_qr_checkin');
  }, [openDrawer]);

  const isNonDefaultAcademicYear = Boolean(
    selectedAcademicYearId && defaultAcademicYearId && selectedAcademicYearId !== defaultAcademicYearId
  );

  const handleResetAllFilters = useCallback(() => {
    setSelectedAcademicYearId(defaultAcademicYearId);
    setSelectedDepartmentId('ALL');
    setSelectedRoleType('ALL');
    setHasCustomDateOverride(false);
    handleResetDate();
  }, [defaultAcademicYearId, handleResetDate]);

  const hasActiveFilters =
    isNonDefaultAcademicYear ||
    selectedDepartmentId !== 'ALL' ||
    selectedRoleType !== 'ALL' ||
    hasCustomDateOverride;

  const activeFilterCount = [
    isNonDefaultAcademicYear,
    selectedDepartmentId !== 'ALL',
    selectedRoleType !== 'ALL',
    hasCustomDateOverride,
  ].filter(Boolean).length;

  const roleOptions = useMemo(
    () => [
      { value: 'ALL', label: t('dailyAttendance.allRoles', 'All Staff') },
      { value: 'TEACHING', label: t('dailyAttendance.teachingStaff', 'Teaching Staff') },
      { value: 'GENERAL', label: t('dailyAttendance.generalStaff', 'General & Admin Staff') },
    ],
    [t]
  );

  const scopeItems: FilterBoxScopeItem[] = useMemo(() => {
    const items: FilterBoxScopeItem[] = [];
    if (isNonDefaultAcademicYear && activeAcademicYear?.name) {
      items.push({
        label: t('dailyAttendance.academicYearLabel', 'Academic Year'),
        value: activeAcademicYear.name,
      });
    }
    if (selectedDepartmentId !== 'ALL') {
      items.push({
        label: t('dailyAttendance.departmentLabel', 'Department'),
        value: `${parseMultiValues(selectedDepartmentId).length} selected`,
      });
    }
    if (selectedRoleType !== 'ALL') {
      const selectedRoleLabels = parseMultiValues(selectedRoleType).map(
        (r) =>
          ROLE_FILTER_VALUES.includes(r as any)
            ? r === 'TEACHING'
              ? t('dailyAttendance.teachingStaff', 'Teaching Staff')
              : t('dailyAttendance.generalStaff', 'General & Admin Staff')
            : r
      );
      items.push({
        label: t('dailyAttendance.roleLabel', 'Role / Category'),
        value: selectedRoleLabels.join(', '),
      });
    }
    return items;
  }, [isNonDefaultAcademicYear, activeAcademicYear, selectedDepartmentId, selectedRoleType, t]);

  const handleOpenRegisterDetails = useCallback(() => {
    openDrawer('staff_daily_register_details');
  }, [openDrawer]);

  useDrawerRegistration(
    'staff_daily_register_details',
    () => ({
      title: tDetails('drawerTitle', 'Attendance Details'),
      category: t('dailyAttendance.title', 'Staff Daily Attendance'),
      icon: InfoIcon,
      width: 480,
      content: (
        <AttendanceRegisterDetailsDrawer
          moduleKind="STAFF"
          activeTenantId={activeTenantId}
          activeAcademicYear={activeAcademicYear}
          minDate={minDate}
          maxDate={maxDate}
          gregorianTitle={gregorianTitle}
          hijriTitle={hijriTitle}
          isHijriEnabled={isHijriEnabled}
          daysHeader={enrichedDaysHeader}
          rows={staffRows}
          totalCount={staffRows.length}
          scopeItems={scopeItems.map((s) => ({ label: s.label, value: String(s.value || '') }))}
          timingPolicy={timingPolicy}
          pendingSyncCount={pendingSyncCount}
          onClose={closeDrawer}
        />
      ),
    }),
    [
      tDetails,
      t,
      activeTenantId,
      activeAcademicYear,
      minDate,
      maxDate,
      gregorianTitle,
      hijriTitle,
      isHijriEnabled,
      enrichedDaysHeader,
      staffRows,
      scopeItems,
      timingPolicy,
      pendingSyncCount,
      closeDrawer,
    ]
  );

  const actionMenuItems = useMemo(
    () => [
      {
        label: tDetails('menuLabel', 'Attendance Details'),
        icon: InfoIcon,
        onClick: handleOpenRegisterDetails,
      },
      {
        label: t('dailyAttendance.exportCsv', 'Export CSV'),
        icon: DownloadIcon,
        onClick: handleExportCsv,
      },
      {
        label: t('dailyAttendance.printRegister', 'Print Register'),
        icon: PrintIcon,
        onClick: () => window.print(),
      },
      ...(isAdmin
        ? [
            {
              label: t('dailyAttendance.quickNotify', 'Quick Notify Staff'),
              icon: BellIcon,
              onClick: () => setShowQuickNotifyModal(true),
            },
          ]
        : []),
    ],
    [tDetails, handleOpenRegisterDetails, handleExportCsv, isAdmin, t]
  );

  const [showAnalytics, setShowAnalytics] = useState<boolean>(() => {
    try {
      return localStorage.getItem('spr_staff_daily_show_analytics') === 'true';
    } catch {
      return false;
    }
  });
  const handleToggleAnalytics = useCallback(() => {
    setShowAnalytics((prev) => {
      const next = !prev;
      if (next) setIsEditing(false);
      try {
        localStorage.setItem('spr_staff_daily_show_analytics', String(next));
      } catch {}
      return next;
    });
  }, []);

  const footerActions = useMemo(
    () => (
      <div className="flex flex-wrap items-center gap-2">
        <AttendanceAnalyticsToggleButton
          active={showAnalytics}
          onToggle={handleToggleAnalytics}
        />

        <SyncToDbButton
          pendingCount={pendingSyncCount}
          isSyncing={isSyncing}
          onClick={handleSyncOutbox}
          label={t('dailyAttendance.syncToDb', 'Sync to DB')}
          syncingLabel={t('dailyAttendance.syncing', 'Syncing to DB...')}
          title={t(
            'dailyAttendance.pendingSyncTooltip',
            'Click to synchronize offline attendance updates'
          )}
        />

        {!showAnalytics && (
          <>
            <CustomButton
              variant="secondary"
              size="sm"
              icon={TimelineIcon}
              onClick={handleOpenTimeline}
            >
              {t('dailyAttendance.timelineBtn', 'Timeline & Schedules')}
            </CustomButton>

            <CustomButton
              variant="secondary"
              size="sm"
              icon={QrCodeIcon}
              onClick={handleOpenQrDrawer}
            >
              {t('dailyAttendance.qrScanner', 'QR Check-in Scanner')}
            </CustomButton>

            <TakeAttendanceButton
              isEditing={isEditing}
              onToggle={() => setIsEditing((prev) => !prev)}
              activeLabel={t('dailyAttendance.finishMarking', 'Finish Marking')}
              inactiveLabel={t('dailyAttendance.markAttendance', 'Mark Attendance')}
              size="sm"
            />
          </>
        )}
      </div>
    ),
    [
      showAnalytics,
      handleToggleAnalytics,
      pendingSyncCount,
      isSyncing,
      handleSyncOutbox,
      handleOpenTimeline,
      handleOpenQrDrawer,
      isEditing,
      t,
    ]
  );

  const filterActionMenu = useMemo(
    () => <ActionMenu items={actionMenuItems} size="sm" align="right" />,
    [actionMenuItems]
  );

  return (
    <PageContainer isEmbedded={isEmbedded} isFullscreen={isFullscreen} className="space-y-4">
      {isFullscreen && (
        <div className="shrink-0 px-4 py-2.5 sm:px-5 sm:py-3 rounded-2xl theme-bg-surface border-0 flex items-center justify-between gap-3 shadow-xs print:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <UsersIcon className="w-5 h-5 theme-accent shrink-0" />
            <h1 className="text-base sm:text-lg font-bold tracking-tight theme-text-primary truncate">
              {t('dailyAttendance.title', 'Staff Daily Attendance')}
            </h1>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <CustomButton
              variant="secondary"
              size="sm"
              icon={QrCodeIcon}
              onClick={handleOpenQrDrawer}
            >
              {t('dailyAttendance.qrScanner', 'QR Check-in Scanner')}
            </CustomButton>
            <TakeAttendanceButton
              isEditing={isEditing}
              onToggle={() => setIsEditing((prev) => !prev)}
              activeLabel={t('dailyAttendance.finishMarking', 'Finish Marking')}
              inactiveLabel={t('dailyAttendance.markAttendance', 'Mark Attendance')}
              size="sm"
            />
            <FullscreenButton
              isFullscreen={isFullscreen}
              onToggle={() => setIsFullscreen((f: boolean) => !f)}
              showLabel
              minimizeLabel={t('dailyAttendance.closeFullscreen', 'Close')}
              size="sm"
            />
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
          onRefresh={loadData}
          isRefreshing={isLoading}
          refreshLabel={t('dailyAttendance.refreshTitle', 'Refresh Staff Directory & Attendance')}
          scopeItems={scopeItems}
          footerActions={footerActions}
          actionMenu={filterActionMenu}
          moreLabel={t('dailyAttendance.moreFilters', 'More Filters')}
          hideMoreLabel={t('dailyAttendance.hideFilters', 'Hide Filters')}
          primaryRow={
            <div className="space-y-4">
              {/* Period Header + Adaptive Stepper */}
              <div className="flex flex-col @[720px]:flex-row items-start @[720px]:items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <CalendarIcon className="w-4 h-4 theme-accent shrink-0" />
                    <h1 className="text-base @[640px]:text-lg font-bold tracking-tight theme-text-primary">
                      {isFullHijriMonth ? hijriTitle : gregorianTitle}
                    </h1>
                    {isEditing && (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold theme-bg-accent-soft theme-accent border-0 uppercase tracking-wider animate-pulse">
                        {t(
                          'dailyAttendance.attendanceMarkingActive',
                          'Attendance Marking Active'
                        )}
                      </span>
                    )}
                  </div>

                  {isFullHijriMonth ? (
                    <p className="text-xs theme-accent font-medium ps-6">
                      {t('dailyAttendance.gregorianRange', 'Gregorian Range')}:{' '}
                      <span className="font-semibold">{gregorianTitle}</span>
                    </p>
                  ) : isHijriEnabled ? (
                    <p className="text-xs theme-accent font-medium ps-6">
                      <span className="font-semibold">{hijriTitle}</span>
                    </p>
                  ) : null}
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
                />
              </div>

              {/* Container-Responsive Multi-Select Filters Row */}
              <div className="grid grid-cols-1 @[540px]:grid-cols-2 @[1020px]:grid-cols-4 gap-3 items-end">
                <AcademicYearSelect
                  label={t('dailyAttendance.academicYearLabel', 'Academic Year')}
                  value={selectedAcademicYearId || String(activeAcademicYear?.id || '')}
                  onChange={(val: string) => {
                    setSelectedAcademicYearId(val || '');
                    setHasCustomDateOverride(false);
                  }}
                  searchable={false}
                  size="md"
                />

                <DepartmentSelect
                  label={t('dailyAttendance.departmentLabel', 'Department')}
                  multiple={true}
                  value={selectedDepartmentId}
                  onChange={(val: string[]) => {
                    setSelectedDepartmentId((prev) => normalizeMultiFilterValue(val, prev));
                  }}
                  allowAll={true}
                  allLabel={t('dailyAttendance.allDepartments', 'All Departments')}
                  allValue="ALL"
                />

                <CustomSelect
                  label={t('dailyAttendance.roleLabel', 'Role / Category')}
                  multiple={true}
                  value={parseMultiValues(selectedRoleType)}
                  onChange={(val: string[]) => {
                    setSelectedRoleType((prev) => normalizeMultiFilterValue(val, prev));
                  }}
                  options={roleOptions}
                  searchable={false}
                />

                <DateRangePicker
                  label={t('dailyAttendance.dateRangeLabel', 'Date Range')}
                  startDate={startDate}
                  endDate={endDate}
                  minDate={minDate}
                  maxDate={maxDate}
                  isHijriEnabled={isHijriEnabled}
                  onRangeSelect={(start: string, end: string) => {
                    setHasCustomDateOverride(true);
                    setStartDate(start);
                    setEndDate(end);
                  }}
                  onReset={() => {
                    setHasCustomDateOverride(false);
                    handleResetDate();
                  }}
                  showReset={hasCustomDateOverride}
                />
              </div>
            </div>
          }
        />
      )}

      {/* Attendance Analytics View OR Matrix Sheet Container */}
      {showAnalytics && !isFullscreen ? (
        <AttendanceAnalyticsPanel
          rows={staffRows}
          daysHeader={enrichedDaysHeader}
          entityLabel={t('dailyAttendance.staffLabel', 'Staff')}
          title={t('dailyAttendance.analyticsTrendTitle', 'Daily Staff Attendance Trend')}
          exportFilename="staff_daily_attendance_analytics"
          isLoading={isLoading}
        />
      ) : (
        <div
          className={
            isFullscreen
              ? 'flex-1 min-h-0 overflow-hidden flex flex-col rounded-2xl theme-bg-surface border-0 shadow-md'
              : 'rounded-3xl theme-bg-surface border-0 shadow-xs overflow-clip'
          }
        >
          <AttendanceTable
            daysHeader={enrichedDaysHeader}
            rows={staffRows}
            idLabel={t('dailyAttendance.slLabel', 'SL')}
            nameLabel={t('dailyAttendance.staffColumnTitle', 'Staff Member Details')}
            descriptorLabel={t('dailyAttendance.roleCategoryLabel', 'Role / Category')}
            descriptorIcon={UsersIcon}
            showDescriptorIcon={false}
            useSequentialRoll={true}
            isEditing={isEditing}
            onToggleCell={handleToggleCell}
            onInspectCell={handleInspectCell}
            onAdminEditCell={isAdmin ? handleOpenAdminOverride : undefined}
            isHijriEnabled={isHijriEnabled}
            selectedYear={selectedYear}
            selectedMonth={selectedMonth}
            onDateClick={openDateScheduleDetail}
            isLoading={isLoading}
            emptyMessage={t(
              'dailyAttendance.emptyMessage',
              'No staff members match your active filters.'
            )}
            totalCount={staffRows.length}
            totalCountLabel={t('dailyAttendance.summaryText', 'Showing {{count}} staff member(s)', {
              count: staffRows.length,
            })}
            isFullscreen={isFullscreen}
            onToggleFullscreen={() => setIsFullscreen((f: boolean) => !f)}
            tableContainerClass={
              isFullscreen
                ? 'flex-1 min-h-0 overflow-auto w-full scrollbar-none'
                : 'overflow-auto max-h-[75vh] scrollbar-none'
            }
          />
        </div>
      )}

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

const DEFAULT_STAFF_CALENDAR_IMPACTS = ['staff_attendance'];

export default function StaffDailyAttendanceView({
  isEmbedded = false,
}: StaffDailyAttendanceViewProps): React.JSX.Element {
  return (
    <ErrorBoundary>
      <StaffDailyAttendanceContent isEmbedded={isEmbedded} />
    </ErrorBoundary>
  );
}
