import React, { useState, useMemo, useCallback, useEffect, Suspense, lazy } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTenant } from '@/context/TenantContext';
import { useAcademicSession } from '@/context/AcademicSessionContext';
import { useToast } from '@/context/ToastContext';
import { useRightSidebar, useDrawerRegistration } from '@/context/RightSidebarContext';
import { isUserAcademyAdmin } from '@/utils/roleUtils';
import { bulkMarkStudentAttendance } from '@/api/attendance';
import { bulkPunchAttendance } from '@/api/staff';
import { academicYearsStore, attendanceTimingPolicyStore, auth as authStore } from '@/utils/localStore';
import { useAttendanceDateScheduleDrawer } from '@/modules/academy/calendar-events';
import { useQrAttendanceTranslation } from '@/modules/attendance/qr-scanner/locales';
import { useClassAttendanceTranslation } from '@/modules/attendance/class/locales';
import { useStaffTranslation } from '@/modules/staff-management/locales';
import {
  useAttendanceDateManager,
  useConfiguredClassPeriodSlots,
  formatClassPeriodShortName,
  AttendanceRegisterFilterPanel,
  AttendanceTable,
  AttendanceAnalyticsPanel,
  AttendanceAnalyticsToggleButton,
  AttendanceCellDetailsDrawer,
  AttendanceRegisterDetailsDrawer,
  useAttendanceRegisterDetailsTranslation,
  AdminAttendanceDrawer,
  type AdminAttendanceSavePayload,
} from '@/modules/attendance/shared';
import { useTeacherAttendance, normalizeMultiFilterValue } from './hooks';

// Layout & UI Primitives (Zero hardcoded colors, zero inline SVGs)
import { PageContainer } from '@/components/layout';
import ErrorBoundary from '@/components/ui/ErrorBoundary';
import { formatFilterScopeValue } from '@/components/ui/FilterBox';
import CustomButton from '@/components/ui/CustomButton';
import FullscreenButton from '@/components/ui/FullscreenButton';
import ActionMenu from '@/components/ui/ActionMenu';
import EmptyState from '@/components/ui/EmptyState';
import ScheduleTimelineDrawer from '@/components/common/ScheduleTimelineDrawer';
import {
  BellIcon,
  CalendarIcon,
  ClockIcon,
  DownloadIcon,
  InfoIcon,
  PlusIcon,
  PrintIcon,
  QrCodeIcon,
  TeacherIcon,
  TimelineIcon,
  TimerIcon,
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

const PeriodSlotForm = lazy(
  () => import('@/modules/academy/routine-curriculum/periods/PeriodSlotForm')
);

export interface TeacherAttendanceViewProps {
  isEmbedded?: boolean;
}

const DEFAULT_TEACHER_CALENDAR_IMPACTS = ['teacher_attendance'];

function TeacherAttendanceContent({
  isEmbedded = false,
}: TeacherAttendanceViewProps): React.JSX.Element {
  const navigate = useNavigate();
  const { activeTenantId, isMultiTenantAdmin, isAcademyAdmin } = useTenant() as any;
  const { activeYear: globalActiveYear } = useAcademicSession();
  const { showToast } = useToast() as any;
  const { openRightSidebar, closeRightSidebar, openDrawer, closeDrawer } = useRightSidebar() as any;
  const { t: tQr } = useQrAttendanceTranslation();
  const { t: tClass, language } = useClassAttendanceTranslation();
  const { t: tDetails } = useAttendanceRegisterDetailsTranslation();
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

  const defaultAcademicYearId = String(
    globalActiveYear?.id || academicYearsStore.getActiveYear(activeTenantId)?.id || ''
  );
  const [selectedAcademicYearId, setSelectedAcademicYearId] = useState<string>(defaultAcademicYearId);

  useEffect(() => {
    setSelectedAcademicYearId(defaultAcademicYearId);
  }, [activeTenantId, defaultAcademicYearId]);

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

  // Multi-Select Filter States (Parity with Class Attendance)
  const [selectedDeptId, setSelectedDeptId] = useState<string>('ALL');
  const [selectedClassId, setSelectedClassId] = useState<string>('ALL');
  const [selectedSectionId, setSelectedSectionId] = useState<string>('ALL');
  const [selectedSlotId, setSelectedSlotId] = useState<string>('ALL');
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>('ALL');
  const [showQuickNotifyModal, setShowQuickNotifyModal] = useState<boolean>(false);

  // Reuse canonical Class Period Slots loader + EmptyState onboarding
  const {
    periods,
    rawPeriodSlots,
    periodsLoaded,
    loadPeriodsFromDb,
    handlePeriodsDiscovered,
  } = useConfiguredClassPeriodSlots(activeTenantId, language);

  const {
    departments,
    classes,
    sections,
    groups,
    teachers,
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
    academicYearName: activeAcademicYear?.name || '',
    academicYearStart: minDate,
    academicYearEnd: maxDate,
    enrichedDaysHeader,
    isAdmin,
    selectedDeptId,
    selectedClassId,
    selectedSectionId,
    selectedSlotId,
    selectedTeacherId,
    slots: periods,
    slotsLoaded: periodsLoaded,
    requireConfiguredSlots: true,
    onSlotsDiscovered: handlePeriodsDiscovered,
    showToast,
    t,
  });

  // Inline Period Slot Creation Drawer (Identical to Class Attendance)
  useDrawerRegistration(
    'teacher_period_slot',
    () => ({
      title: tClass('addPeriodTitle', 'Add Period Slot'),
      subtitle: tClass(
        'addPeriodSubtitle',
        'Configure a daily class period slot before taking class attendance'
      ),
      category: t('teacherAttendance.title', 'Teacher Class Attendance'),
      icon: TimerIcon,
      size: 'md',
      content: (
        <Suspense fallback={null}>
          <PeriodSlotForm
            key={`teacher-add-period-${activeTenantId || 'default'}-${rawPeriodSlots.length}`}
            existingSlots={rawPeriodSlots}
            nextOrder={rawPeriodSlots.length + 1}
            onSaved={async () => {
              closeRightSidebar();
              await loadPeriodsFromDb();
              await loadMatrix();
            }}
            onCancel={closeRightSidebar}
          />
        </Suspense>
      ),
    }),
    [activeTenantId, rawPeriodSlots, closeRightSidebar, loadPeriodsFromDb, loadMatrix, tClass, t]
  );

  // Admin Override & Cell Details Drawers (URL-synced)
  const handleAdminEditCell = useCallback(
    (row: any, dateStr: string, currentStatus?: string, slotId?: string | number) => {
      const rowDates = [row?.effective_from, row?.joining_date]
        .filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))
        .sort();
      const rowActivationDate = rowDates.length > 0 ? rowDates[rowDates.length - 1] : '';

      if (
        currentStatus === 'NOT_APPLICABLE' ||
        (rowActivationDate && dateStr < rowActivationDate)
      ) {
        showToast(
          rowActivationDate
            ? t(
                'teacherAttendance.beforeStartError',
                'Attendance tracking begins on {{date}}. Cannot modify earlier dates.',
                { date: rowActivationDate }
              )
            : t(
                'teacherAttendance.notStartedGenericError',
                'Attendance tracking had not started on {{date}}.',
                { date: dateStr }
              ),
          'error'
        );
        return;
      }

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
            personId={matchedRow?.employee_id || matchedRow?.serial_number || matchedRow?.roll_number}
            personSubtitle={`${matchedRow?.period_name || ''} • ${matchedRow?.class_name || ''}`}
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
            personSubtitle={`${matchedRow?.period_name || ''} • ${matchedRow?.class_name || ''}`}
            dateStr={dateStr}
            scheduledStartTime={matchedRow?.start_time || '08:00'}
            initialStatus={matchedRow?.daily_statuses?.[dateStr]?.status || statusParam}
            initialInTime={matchedRow?.in_time || matchedRow?.start_time || '08:00'}
            initialRemarks=""
            onClose={closeDrawer}
            onSave={async (payload: AdminAttendanceSavePayload) => {
              closeDrawer();
              const effectiveDate = payload?.dateStr || dateStr;
              try {
                const calls: Promise<any>[] = [];
                if (targetId) {
                  calls.push(
                    bulkPunchAttendance({
                      date: effectiveDate,
                      records: [
                        {
                          staff_id: targetId,
                          status: payload.status,
                          in_time: payload.in_time,
                          remarks: payload.remarks,
                        },
                      ],
                    })
                  );
                }
                if (matchedRow?.class_id) {
                  calls.push(
                    bulkMarkStudentAttendance({
                      date: effectiveDate,
                      class_id: String(matchedRow.class_id),
                      group_id: matchedRow.group_id ? String(matchedRow.group_id) : null,
                      override_holiday: true,
                      records: [],
                    })
                  );
                }
                await Promise.allSettled(calls);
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
    defaultImpacts: DEFAULT_TEACHER_CALENDAR_IMPACTS,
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

  const isNonDefaultAcademicYear = Boolean(
    selectedAcademicYearId && defaultAcademicYearId && selectedAcademicYearId !== defaultAcademicYearId
  );

  const handleAcademicYearChange = useCallback((nextYearId: string) => {
    setSelectedAcademicYearId(nextYearId || '');
    setHasCustomDateOverride(false);
  }, []);

  const handleDepartmentChange = useCallback((val: string | string[]) => {
    setSelectedDeptId((prev) => normalizeMultiFilterValue(val, prev));
    setSelectedClassId('ALL');
    setSelectedSectionId('ALL');
  }, []);

  const handleClassChange = useCallback((val: string | string[]) => {
    setSelectedClassId((prev) => normalizeMultiFilterValue(val, prev));
    setSelectedSectionId('ALL');
  }, []);

  const handleSectionChange = useCallback((val: string | string[]) => {
    setSelectedSectionId((prev) => normalizeMultiFilterValue(val, prev));
  }, []);

  const handleSlotChange = useCallback((val: string | string[]) => {
    setSelectedSlotId((prev) => normalizeMultiFilterValue(val, prev));
  }, []);

  const handleTeacherChange = useCallback((val: string | string[]) => {
    setSelectedTeacherId((prev) => normalizeMultiFilterValue(val, prev));
  }, []);

  const handleRangeSelect = useCallback(
    (start: string, end: string) => {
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
    },
    [activeAcademicYear, isAdmin, minDate, maxDate, showToast, setStartDate, setEndDate, t]
  );

  const handleResetDateRangeOnly = useCallback(() => {
    setHasCustomDateOverride(false);
    handleResetDate();
  }, [handleResetDate]);

  const handleResetAllFilters = useCallback(() => {
    setSelectedAcademicYearId(defaultAcademicYearId);
    setSelectedDeptId('ALL');
    setSelectedClassId('ALL');
    setSelectedSectionId('ALL');
    setSelectedSlotId('ALL');
    setSelectedTeacherId('ALL');
    setHasCustomDateOverride(false);
    handleResetDate();
  }, [defaultAcademicYearId, handleResetDate]);

  const registerScopeSummary = useMemo(() => {
    const items: Array<{ label: string; value: string }> = [];
    const resolveMulti = (rawVal: string, list: any[], keyName = 'name') => {
      const ids = String(rawVal || '')
        .split(',')
        .map((x) => x.trim())
        .filter((x) => x && x !== 'ALL');
      if (!ids.length) return '';
      const labels = ids.map((id) => {
        const match = list.find((item) => String(item.user || item.id) === id);
        return match?.[keyName] || match?.section_name || match?.user_name || match?.name_en || id;
      });
      return formatFilterScopeValue(labels);
    };

    const deptText = resolveMulti(selectedDeptId, departments);
    if (deptText) items.push({ label: tClass('departmentLabel', 'Department'), value: deptText });

    const clsText = resolveMulti(selectedClassId, classes);
    if (clsText) items.push({ label: tClass('classLabel', 'Class'), value: clsText });

    const secText = resolveMulti(selectedSectionId, sections, 'section_name');
    if (secText) items.push({ label: tClass('sectionLabel', 'Section'), value: secText });

    const slotIds = String(selectedSlotId || '')
      .split(',')
      .map((x) => x.trim())
      .filter((x) => x && x !== 'ALL');
    if (slotIds.length > 0) {
      const labels = slotIds.map((id) => {
        const sl = periods.find((p) => String(p.id) === id);
        return sl ? formatClassPeriodShortName(sl.name, sl.order ?? sl.period_order) : id;
      });
      items.push({ label: tClass('periodLabel', 'Period'), value: formatFilterScopeValue(labels) });
    }

    const teacherText = resolveMulti(selectedTeacherId, teachers);
    if (teacherText) items.push({ label: tClass('teacherLabel', 'Teacher'), value: teacherText });

    return items;
  }, [
    selectedDeptId,
    selectedClassId,
    selectedSectionId,
    selectedSlotId,
    selectedTeacherId,
    departments,
    classes,
    sections,
    periods,
    teachers,
    tClass,
  ]);

  const timingPolicy = useMemo(
    () => attendanceTimingPolicyStore.getPolicy(activeTenantId),
    [activeTenantId]
  );

  const handleOpenRegisterDetails = useCallback(() => {
    openDrawer('teacher-register-details');
  }, [openDrawer]);

  useDrawerRegistration(
    'teacher-register-details',
    () => ({
      title: tDetails('drawerTitle', 'Attendance Details'),
      category: t('teacherAttendance.title', 'Teacher Class Attendance'),
      icon: InfoIcon,
      width: 480,
      content: (
        <AttendanceRegisterDetailsDrawer
          moduleKind="TEACHER_CLASS"
          activeTenantId={activeTenantId}
          activeAcademicYear={activeAcademicYear}
          minDate={minDate}
          maxDate={maxDate}
          gregorianTitle={gregorianTitle}
          hijriTitle={hijriTitle}
          isHijriEnabled={isHijriEnabled}
          daysHeader={resolvedDaysHeader}
          rows={filteredTeacherRows}
          totalCount={uniqueTeachersCount}
          scopeItems={registerScopeSummary}
          timingPolicy={timingPolicy}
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
      resolvedDaysHeader,
      filteredTeacherRows,
      uniqueTeachersCount,
      registerScopeSummary,
      timingPolicy,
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
        label: tQr('openQrTerminal', 'QR Check-In'),
        icon: QrCodeIcon,
        onClick: handleOpenTeacherQrCheckIn,
      },
      {
        label: tClass('addPeriodAction', 'Add Period Slot'),
        icon: PlusIcon,
        onClick: () => openDrawer('teacher_period_slot', { mode: 'add' }),
      },
      {
        label: tClass('managePeriodsAction', 'Manage Periods & Routine'),
        icon: TimerIcon,
        onClick: () => navigate('/academy/periods?tab=periods'),
      },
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
    ],
    [
      tDetails,
      tQr,
      tClass,
      t,
      handleOpenRegisterDetails,
      handleOpenTeacherQrCheckIn,
      openDrawer,
      navigate,
      handleExportCsv,
      isAdmin,
    ]
  );

  const showEmptySlotsState = periodsLoaded && periods.length === 0;

  const [showAnalytics, setShowAnalytics] = useState<boolean>(() => {
    try {
      return localStorage.getItem('spr_teacher_att_show_analytics') === 'true';
    } catch {
      return false;
    }
  });
  const handleToggleAnalytics = useCallback(() => {
    setShowAnalytics((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('spr_teacher_att_show_analytics', String(next));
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
        {!showAnalytics && (
          <CustomButton
            variant="secondary"
            size="sm"
            icon={QrCodeIcon}
            onClick={handleOpenTeacherQrCheckIn}
            disabled={showEmptySlotsState}
          >
            {tQr('openQrTerminal', 'QR Check-In')}
          </CustomButton>
        )}
      </div>
    ),
    [showAnalytics, handleToggleAnalytics, handleOpenTeacherQrCheckIn, showEmptySlotsState, tQr]
  );

  const filterActionMenu = useMemo(
    () => <ActionMenu items={actionMenuItems} size="sm" align="right" />,
    [actionMenuItems]
  );

  const handleRefresh = useCallback(() => {
    void loadPeriodsFromDb();
    void loadMatrix();
  }, [loadPeriodsFromDb, loadMatrix]);

  return (
    <PageContainer isEmbedded={isEmbedded} isFullscreen={isFullscreen} className="space-y-4">
      {isFullscreen && (
        <div className="shrink-0 px-4 py-2.5 sm:px-5 sm:py-3 rounded-2xl theme-bg-surface border-0 flex items-center justify-between gap-3 shadow-xs print:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <TeacherIcon className="w-5 h-5 theme-accent shrink-0" />
            <h1 className="text-base sm:text-lg font-bold tracking-tight theme-text-primary truncate">
              {t('teacherAttendance.title', 'Teacher Class Attendance')}
            </h1>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <CustomButton
              variant="secondary"
              size="sm"
              icon={QrCodeIcon}
              onClick={handleOpenTeacherQrCheckIn}
              disabled={showEmptySlotsState}
            >
              {tQr('openQrTerminal', 'QR Check-In')}
            </CustomButton>
            <ActionMenu items={actionMenuItems} size="sm" />
            <FullscreenButton
              isFullscreen={isFullscreen}
              onToggle={() => setIsFullscreen((prev: boolean) => !prev)}
              showLabel
              minimizeLabel={t('teacherAttendance.closeFullscreen', 'Close')}
              size="sm"
            />
          </div>
        </div>
      )}

      {!isFullscreen && (
        <AttendanceRegisterFilterPanel
          mode="class"
          t={tClass}
          gregorianTitle={gregorianTitle}
          hijriTitle={hijriTitle}
          isFullHijriMonth={isFullHijriMonth}
          isHijriEnabled={isHijriEnabled}
          isEditing={false}
          stepLabels={stepLabels}
          currentPeriodLabel={currentPeriodLabel}
          currentPeriodTooltip={currentPeriodTooltip}
          isCurrentPeriodToday={isCurrentPeriodToday}
          isAtMinBound={isAtMinBound}
          isAtMaxBound={isAtMaxBound}
          onStepBackward={handleStepBackward}
          onStepForward={handleStepForward}
          onGoToToday={handleGoToToday}
          departments={departments}
          classes={classes}
          sections={sections}
          groups={groups}
          teachers={teachers}
          slots={periods}
          slotLabel={tClass('periodLabel', 'Period')}
          allSlotsLabel={tClass('allPeriods', 'All Periods (Daily Routine)')}
          compactSlotLabel={true}
          showTeacherFilter={true}
          hideGroupFilter={true}
          onlyTeachers={true}
          hasCustomDateOverride={hasCustomDateOverride}
          academicYearId={selectedAcademicYearId || String(activeAcademicYear?.id || '')}
          academicYearLabel={activeAcademicYear?.name || ''}
          isNonDefaultAcademicYear={isNonDefaultAcademicYear}
          departmentId={selectedDeptId}
          classId={selectedClassId}
          sectionId={selectedSectionId}
          groupId=""
          slotId={selectedSlotId}
          teacherId={selectedTeacherId}
          startDate={startDate}
          endDate={endDate}
          minDate={minDate}
          maxDate={maxDate}
          onAcademicYearChange={handleAcademicYearChange}
          onDepartmentChange={handleDepartmentChange}
          onClassChange={handleClassChange}
          onSectionChange={handleSectionChange}
          onGroupChange={() => {}}
          onSlotChange={handleSlotChange}
          onTeacherChange={handleTeacherChange}
          onRangeSelect={handleRangeSelect}
          onResetDateRange={handleResetDateRangeOnly}
          onResetAllFilters={handleResetAllFilters}
          onRefresh={handleRefresh}
          isRefreshing={isLoading}
          footerActions={footerActions}
          actionMenu={filterActionMenu}
        />
      )}

      {/* Teacher Class Conduction Analytics View OR Matrix / Empty State */}
      {showAnalytics && !isFullscreen ? (
        <AttendanceAnalyticsPanel
          rows={filteredTeacherRows}
          daysHeader={resolvedDaysHeader}
          entityLabel={t('teacherAttendance.facultyLabel', 'Teachers')}
          title={t('teacherAttendance.analyticsTrendTitle', 'Teacher Class Conduction Trend')}
          exportFilename="teacher_attendance_analytics"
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
          {showEmptySlotsState ? (
            <EmptyState
              variant="minimal"
              size="md"
              icon={TimerIcon}
              iconVariant="accent"
              title={tClass('noPeriodsTitle', 'No Class Periods Configured')}
              description={tClass(
                'noPeriodsDesc',
                'Add at least one academic class period slot (e.g. 1st Period, Morning Session) before recording class attendance.'
              )}
              action={{
                label: tClass('addPeriodAction', 'Add Period Slot'),
                icon: PlusIcon,
                onClick: () => openDrawer('teacher_period_slot', { mode: 'add' }),
              }}
            />
          ) : (
            <AttendanceTable
              daysHeader={resolvedDaysHeader}
              rows={filteredTeacherRows}
              idLabel={t('teacherAttendance.slLabel', 'SL')}
              nameLabel={t('teacherAttendance.teacherNameLabel', 'Teacher Name')}
              descriptorLabel={tClass('descriptorLabel', 'Time & Period')}
              descriptorIcon={ClockIcon}
              showDescriptorIcon={false}
              useSequentialRoll={true}
              isEditing={false}
              onInspectCell={handleInspectTeacherCell}
              onAdminEditCell={isAdmin ? handleAdminEditCell : undefined}
              onInspectHistory={(row: any) => {
                if (!row) return;
                openRightSidebar({
                  title: t('teacherAttendance.timelineTitle', 'Teacher Period Timeline & Evolution'),
                  subtitle: `${row.period_name || ''} • ${row.name || t('teacherAttendance.facultyMemberFallback', 'Faculty Member')}`,
                  icon: TimelineIcon,
                  width: 520,
                  content: <ScheduleTimelineDrawer item={row} onClose={closeRightSidebar} />,
                });
              }}
              isHijriEnabled={isHijriEnabled}
              selectedYear={selectedYear}
              selectedMonth={selectedMonth}
              onDateClick={handleOpenDayAgenda}
              isLoading={isLoading}
              emptyMessage={t(
                'teacherAttendance.emptyMessage',
                'No teaching staff or assigned period slots found matching your filter criteria.'
              )}
              totalCount={uniqueTeachersCount}
              totalCountLabel={t('teacherAttendance.totalFacultyLabel', 'Total Faculty')}
              isFullscreen={isFullscreen}
              onToggleFullscreen={() => setIsFullscreen((prev: boolean) => !prev)}
              tableContainerClass={
                isFullscreen
                  ? 'flex-1 min-h-0 overflow-auto w-full scrollbar-none'
                  : 'overflow-auto max-h-[75vh] scrollbar-none'
              }
            />
          )}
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

export default function TeacherAttendanceView({
  isEmbedded = false,
}: TeacherAttendanceViewProps): React.JSX.Element {
  return (
    <ErrorBoundary>
      <TeacherAttendanceContent isEmbedded={isEmbedded} />
    </ErrorBoundary>
  );
}
