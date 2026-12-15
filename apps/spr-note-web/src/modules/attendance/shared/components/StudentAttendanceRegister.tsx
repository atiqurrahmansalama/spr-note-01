import React, { useState, useEffect, useCallback, useMemo, Suspense, lazy } from 'react';
import {
  RefreshIcon,
  PrintIcon,
  DownloadIcon,
  FullScreenIcon,
  MinimizeIcon,
  ClockIcon,
  TimelineIcon,
  CloudIcon,
  BellIcon,
  QrCodeIcon,
} from '@/components/ui/Icons';

const QuickNotificationModal = lazy(() =>
  import('@/modules/notifications').then((m) => ({
    default: m.QuickNotificationModal,
  }))
);

const QrQuickScanDrawer = lazy(() =>
  import('@/modules/attendance/qr-scanner').then((m) => ({
    default: m.QrQuickScanDrawer,
  }))
);
import PageHeader from '@/components/ui/PageHeader';
import CustomButton from '@/components/ui/CustomButton';
import { PageContainer } from '@/components/layout';
import ActionMenu from '@/components/ui/ActionMenu';
import EmptyState from '@/components/ui/EmptyState';
import AdminAttendanceDrawer from '@/components/common/AdminAttendanceDrawer';
import AttendanceTable, { TakeAttendanceButton } from '@/components/common/AttendanceTable';
import ScheduleTimelineDrawer from '@/components/common/ScheduleTimelineDrawer';
import { useAttendanceDateScheduleDrawer } from '@/modules/academy/calendar-events';
import { useAttendanceDateManager } from '@/modules/learning/class-attendance/hooks/useAttendanceDateManager';
import { bulkMarkStudentAttendance } from '@/api/attendance';
import {
  enqueueMutation,
  getOutboxPendingCount,
  processUniversalOutbox,
} from '@/offline';
import {
  attendanceTimingPolicyStore,
  auth as authStore,
} from '@/utils/localStore';
import { isUserAcademyAdmin } from '@/utils/roleUtils';
import { getAttendanceCellTimingState, cycleStatusWithinAllowed } from '@/utils/attendanceTimingEngine';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { useRightSidebar, useDrawerRegistration } from '@/context/RightSidebarContext';
import { useAttendanceMetadata } from '../hooks/useAttendanceMetadata';
import { useStudentRegisterMatrix } from '../hooks/useStudentRegisterMatrix';
import AttendanceRegisterFilterPanel from './AttendanceRegisterFilterPanel';
import { exportAttendanceCsv } from '../utils/exportAttendanceCsv';
import {
  recordPendingAttendanceMark,
  clearPendingAttendanceMark,
  flushPendingAttendanceMarks,
} from '../utils/pendingMarksBuffer';
import type {
  AttendanceSlotItem,
  StudentAttendanceFiltersState,
  StudentRegisterMode,
} from '../types';

export interface StudentAttendanceRegisterProps {
  mode: StudentRegisterMode;
  t: (key: string, fallback: string, params?: Record<string, any>) => string;
  // Prop filter overrides (embedded profile tabs)
  departmentId?: string | number | null;
  classId?: string | number | null;
  sectionId?: string | number | null;
  groupId?: string | number | null;
  hideHeader?: boolean;
  onStudentClick?: (studentId: string | number) => void;
  // Presentation config
  headerIcon: React.ComponentType<{ className?: string }>;
  title: string;
  subtitle: string;
  descriptorLabel: string;
  slotLabel: string;
  allSlotsLabel: string;
  showTeacherFilter?: boolean;
  // Timeline drawer config
  timelineDrawerKey: string;
  timelineTitle: string;
  adminOverrideTitle: string;
  // Export & labels
  csvFilePrefix: string;
  emptyMessage: string;
  // Optional domain slot loader / empty state / menu actions (e.g. Residential checkpoints)
  slots?: AttendanceSlotItem[];
  slotsLoaded?: boolean;
  onSlotsDiscovered?: (discovered: AttendanceSlotItem[]) => void;
  onReloadSlots?: () => void;
  emptySlotsConfig?: {
    icon: React.ComponentType<{ className?: string }>;
    title: string;
    description: string;
    actionLabel: string;
    onAction: () => void;
  } | null;
  extraActionMenuItems?: Array<{
    label: string;
    icon?: React.ComponentType<{ className?: string }>;
    onClick: () => void;
  }>;
  // Persistence handlers
  loadSavedFilters: (tenantId?: string | null) => StudentAttendanceFiltersState | null;
  saveFilters: (tenantId: string | null | undefined, state: StudentAttendanceFiltersState) => void;
  // Exposed reload trigger reference if parent creates/edits slots
  registerRefreshCallback?: (reloadFn: () => void) => void;
}

/**
 * Enterprise Unified Student Attendance Register
 * Shared core orchestrating both Residential Attendance (`Time & Checkpoint`)
 * and Class Attendance (`Time & Period`) with zero duplicate code.
 */
export default function StudentAttendanceRegister({
  mode,
  t,
  departmentId: propDepartmentId,
  classId: propClassId,
  sectionId: propSectionId,
  groupId: propGroupId,
  hideHeader = false,
  onStudentClick,
  headerIcon: HeaderIcon,
  title,
  subtitle,
  descriptorLabel,
  slotLabel,
  allSlotsLabel,
  showTeacherFilter = false,
  timelineDrawerKey,
  timelineTitle,
  adminOverrideTitle,
  csvFilePrefix,
  emptyMessage,
  slots: externalSlots,
  slotsLoaded: externalSlotsLoaded = true,
  onSlotsDiscovered: onExternalSlotsDiscovered,
  onReloadSlots,
  emptySlotsConfig = null,
  extraActionMenuItems = [],
  loadSavedFilters,
  saveFilters,
  registerRefreshCallback,
}: StudentAttendanceRegisterProps): React.JSX.Element {
  const { showToast } = useToast() as any;
  const { activeTenantId, isMultiTenantAdmin, isAcademyAdmin } = useTenant() as any;
  const { openRightSidebar, closeRightSidebar, openDrawer } = useRightSidebar() as any;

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

  const [timingPolicy, setTimingPolicy] = useState<any>(() =>
    attendanceTimingPolicyStore.getPolicy(activeTenantId)
  );

  useEffect(() => {
    let mounted = true;
    attendanceTimingPolicyStore.fetchRemotePolicy(activeTenantId).then((res: any) => {
      if (res && mounted) setTimingPolicy(res);
    });
    const handlePolicyUpdate = (e: any) => {
      if (mounted) {
        setTimingPolicy(e.detail || attendanceTimingPolicyStore.getPolicy(activeTenantId));
      }
    };
    window.addEventListener('spr_attendance_timing_policy_updated', handlePolicyUpdate);
    return () => {
      mounted = false;
      window.removeEventListener('spr_attendance_timing_policy_updated', handlePolicyUpdate);
    };
  }, [activeTenantId]);

  const savedFilters = useMemo(
    () => loadSavedFilters(activeTenantId) || {},
    [loadSavedFilters, activeTenantId]
  );

  const calendarModuleType = mode === 'residential' ? 'RESIDENTIAL' : 'CLASS';
  const defaultCalendarImpacts = useMemo(
    () => [mode === 'residential' ? 'residential_attendance' : 'class_attendance'],
    [mode]
  );
  const engineModuleType = mode === 'residential' ? 'RESIDENTIAL' : 'CLASS';

  const [hasCustomDateOverride, setHasCustomDateOverride] = useState<boolean>(() =>
    Boolean(savedFilters.hasCustomDateOverride)
  );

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
    handleStepBackward: stepBackwardRaw,
    handleStepForward: stepForwardRaw,
    handleGoToToday,
    isCurrentPeriodToday,
  } = useAttendanceDateManager({
    activeTenantId,
    moduleType: calendarModuleType,
    isAdmin,
    initialYear: savedFilters.hasCustomDateOverride && savedFilters.year ? Number(savedFilters.year) : undefined,
    initialMonth: savedFilters.hasCustomDateOverride && savedFilters.month ? Number(savedFilters.month) : undefined,
    initialStartDate: savedFilters.hasCustomDateOverride ? savedFilters.startDate || '' : '',
    initialEndDate: savedFilters.hasCustomDateOverride ? savedFilters.endDate || '' : '',
    hasCustomDateOverride,
  });

  const handleStepBackward = useCallback(() => {
    setHasCustomDateOverride(true);
    stepBackwardRaw();
  }, [stepBackwardRaw]);

  const handleStepForward = useCallback(() => {
    setHasCustomDateOverride(true);
    stepForwardRaw();
  }, [stepForwardRaw]);

  // Hierarchical Filters
  const [selectedDepartmentId, setSelectedDepartmentId] = useState<string>(() =>
    String(propDepartmentId || savedFilters.departmentId || 'ALL')
  );
  const [selectedClassId, setSelectedClassId] = useState<string>(() =>
    String(propClassId || savedFilters.classId || 'ALL')
  );
  const [selectedSectionId, setSelectedSectionId] = useState<string>(() =>
    String(propSectionId || savedFilters.sectionId || 'ALL')
  );
  const [selectedGroupId, setSelectedGroupId] = useState<string>(() =>
    String(propGroupId || savedFilters.groupId || '')
  );
  const [selectedSlotId, setSelectedSlotId] = useState<string>(
    () => savedFilters.slotId || savedFilters.checkpointId || 'ALL'
  );
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(
    () => savedFilters.teacherId || 'ALL'
  );
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [showQuickNotifyModal, setShowQuickNotifyModal] = useState<boolean>(false);

  const [internalSlots, setInternalSlots] = useState<AttendanceSlotItem[]>([]);
  const activeSlots = externalSlots !== undefined ? externalSlots : internalSlots;

  const { departments, classes, sections, groups, teachers, metadataLoaded } =
    useAttendanceMetadata(activeTenantId, { includeTeachers: showTeacherFilter });

  // Universal Offline Outbox Pending Sync Counter
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);

  const refreshPendingOutbox = useCallback(() => {
    getOutboxPendingCount(activeTenantId).then(setPendingSyncCount).catch(() => {});
  }, [activeTenantId]);

  useEffect(() => {
    refreshPendingOutbox();
    const handleSyncChange = () => refreshPendingOutbox();
    window.addEventListener('spr_outbox_mutation_enqueued', handleSyncChange);
    window.addEventListener('spr_outbox_mutation_synced', handleSyncChange);
    window.addEventListener('spr_universal_sync_completed', handleSyncChange);
    return () => {
      window.removeEventListener('spr_outbox_mutation_enqueued', handleSyncChange);
      window.removeEventListener('spr_outbox_mutation_synced', handleSyncChange);
      window.removeEventListener('spr_universal_sync_completed', handleSyncChange);
    };
  }, [refreshPendingOutbox]);

  // Persist selected filter state per tenant
  useEffect(() => {
    saveFilters(activeTenantId, {
      departmentId: selectedDepartmentId,
      classId: selectedClassId,
      sectionId: selectedSectionId,
      groupId: selectedGroupId,
      slotId: selectedSlotId,
      ...(mode === 'residential' ? { checkpointId: selectedSlotId } : {}),
      ...(showTeacherFilter ? { teacherId: selectedTeacherId } : {}),
      year: selectedYear,
      month: selectedMonth,
      startDate,
      endDate,
      hasCustomDateOverride,
    });
  }, [
    saveFilters,
    mode,
    showTeacherFilter,
    selectedDepartmentId,
    selectedClassId,
    selectedSectionId,
    selectedGroupId,
    selectedSlotId,
    selectedTeacherId,
    selectedYear,
    selectedMonth,
    startDate,
    endDate,
    hasCustomDateOverride,
    activeTenantId,
  ]);

  const handleSlotsDiscovered = useCallback(
    (discovered: AttendanceSlotItem[]) => {
      if (onExternalSlotsDiscovered) {
        onExternalSlotsDiscovered(discovered);
      } else {
        setInternalSlots(discovered);
      }
    },
    [onExternalSlotsDiscovered]
  );

  const handleLoadError = useCallback(() => {
    showToast(t('loadError', 'Failed to load attendance register.'), 'error');
  }, [showToast, t]);

  const { daysHeader, rows, totalStudents, isLoading, loadMatrix, updateCellOptimistically } =
    useStudentRegisterMatrix({
      mode,
      activeTenantId,
      metadataLoaded,
      hasPropScope: Boolean(propClassId || propDepartmentId || propSectionId),
      departmentId: selectedDepartmentId,
      classId: selectedClassId,
      sectionId: selectedSectionId,
      groupId: selectedGroupId,
      slotId: selectedSlotId,
      teacherId: showTeacherFilter ? selectedTeacherId : 'ALL',
      selectedYear,
      selectedMonth,
      startDate,
      endDate,
      enrichedDateManagerHeaders: enrichedDaysHeader,
      slots: activeSlots,
      timingPolicy,
      isAdmin,
      onSlotsDiscovered: handleSlotsDiscovered,
      onError: handleLoadError,
    });

  useEffect(() => {
    registerRefreshCallback?.(loadMatrix);
  }, [registerRefreshCallback, loadMatrix]);

  // URL-synced Slot Timeline Drawer (`checkpoint-timeline` or `period-timeline`)
  useDrawerRegistration(
    timelineDrawerKey,
    (params: any) => {
      const targetId = params.get('id') || params.get('slotId');
      const matchedSlot = targetId
        ? activeSlots.find((s) => String(s.id) === String(targetId))
        : null;
      const matchedRow = targetId
        ? rows.find(
            (r: any) =>
              String(r.checkpoint_id || r.session_slot_id || r.period_slot_id) === String(targetId)
          )
        : null;

      const resolvedItem = matchedSlot
        ? {
            ...matchedSlot,
            checkpoint_name: matchedSlot.name,
            period_name: matchedSlot.name,
            time: matchedSlot.time || matchedSlot.start_time,
            descriptorLabel: slotLabel,
          }
        : matchedRow
        ? {
            ...matchedRow,
            descriptorLabel: slotLabel,
          }
        : null;

      const itemTitle =
        resolvedItem?.checkpoint_name || resolvedItem?.period_name || resolvedItem?.name || slotLabel;
      const itemTime =
        resolvedItem?.time || resolvedItem?.checkpoint_time || resolvedItem?.start_time || '';

      return {
        title: timelineTitle,
        subtitle: resolvedItem ? `${itemTitle}${itemTime ? ` • ${itemTime}` : ''}` : title,
        category: title,
        icon: TimelineIcon,
        width: 520,
        content: resolvedItem ? (
          <ScheduleTimelineDrawer key={String(targetId || 'timeline')} item={resolvedItem} />
        ) : null,
      };
    },
    [activeSlots, rows, slotLabel, timelineTitle, title]
  );

  // Flush buffered marks via keepalive fetch on sudden tab close / browser refresh
  useEffect(() => {
    const handlePageHide = () => {
      flushPendingAttendanceMarks(mode, activeTenantId, { keepalive: true });
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [mode, activeTenantId]);

  const persistCellMark = useCallback(
    async (
      studentId: string | number,
      targetSlotId: string | number,
      dateStr: string,
      nextStatus: string,
      extra?: { in_time?: string; remarks?: string }
    ) => {
      const normalizedSlotId = String(targetSlotId || 'main');
      updateCellOptimistically(studentId, normalizedSlotId, dateStr, nextStatus);

      const numericStudentId = Number(studentId);
      const resolvedStudentId = !Number.isNaN(numericStudentId) ? numericStudentId : studentId;
      const isDefaultClassSlot =
        mode === 'class' &&
        (!normalizedSlotId || normalizedSlotId === 'main' || normalizedSlotId === 'DEFAULT');

      const payload =
        mode === 'residential'
          ? {
              date: dateStr,
              override_holiday: true,
              session_slot_id: normalizedSlotId,
              records: [
                {
                  student_id: resolvedStudentId,
                  session_slot_id: normalizedSlotId,
                  status: nextStatus || 'UNMARKED',
                  in_time: extra?.in_time || undefined,
                  remarks: extra?.remarks || '',
                },
              ],
            }
          : {
              date: dateStr,
              ...(isDefaultClassSlot ? {} : { period_slot_id: normalizedSlotId }),
              records: [
                {
                  student_id: resolvedStudentId,
                  ...(isDefaultClassSlot ? {} : { period_slot_id: normalizedSlotId }),
                  status: nextStatus || 'UNMARKED',
                  in_time: extra?.in_time || undefined,
                  remarks: extra?.remarks || '',
                },
              ],
            };

      const markKey = recordPendingAttendanceMark(mode, activeTenantId, {
        studentId: String(studentId),
        slotId: normalizedSlotId,
        date: dateStr,
        status: nextStatus || 'UNMARKED',
        payload,
      });
      const markTimestamp = Date.now();

      try {
        if (navigator.onLine) {
          await bulkMarkStudentAttendance(payload);
          clearPendingAttendanceMark(mode, activeTenantId, markKey, markTimestamp);
        } else {
          throw new Error('Offline');
        }
      } catch {
        try {
          await enqueueMutation({
            module: 'attendance',
            action: 'CREATE',
            endpoint: '/api/v1/attendance/students/bulk-mark/',
            payload,
            metadata: { studentId, slotId: normalizedSlotId, date: dateStr, status: nextStatus },
          });
          clearPendingAttendanceMark(mode, activeTenantId, markKey, markTimestamp);
          showToast(
            t('offlineSaved', 'Attendance recorded offline. Will sync automatically when connected.'),
            'info'
          );
          refreshPendingOutbox();
        } catch {
          // Retain inside pendingMarksBuffer so next mount / refresh still recovers it
        }
      }
    },
    [mode, activeTenantId, updateCellOptimistically, refreshPendingOutbox, showToast, t]
  );

  const handleToggleCell = useCallback(
    (
      studentId: string | number,
      dateStr: string,
      currentStatus: string | undefined,
      targetSlotId: string | number | undefined
    ) => {
      const normalizedSlotId = String(targetSlotId || 'main');
      if (!isAdmin && ((minDate && dateStr < minDate) || (maxDate && dateStr > maxDate))) {
        showToast(
          t('outsideAcademicYear', 'Attendance cannot be marked outside the active Academic Year.'),
          'warning'
        );
        return;
      }

      const dayMeta = daysHeader.find((d: any) => d.date === dateStr);
      if (dayMeta?.is_disabled) {
        showToast(
          t('attendanceDisabledDate', 'Attendance is disabled for {{date}} ({{reason}}).', {
            date: dateStr,
            reason: dayMeta.holiday_title || t('restrictedEvent', 'Restricted Event'),
          }),
          'warning'
        );
        return;
      }

      const slotObj = activeSlots.find((s) => String(s.id) === normalizedSlotId);
      const timingState = getAttendanceCellTimingState({
        moduleType: engineModuleType,
        targetDate: dateStr,
        startTime: slotObj?.time || slotObj?.start_time || '',
        policy: timingPolicy,
        isAdmin,
        currentStatus: currentStatus || '',
      });

      if (!timingState.isEditable) {
        showToast(
          timingState.tooltip ||
            t('editWindowRestricted', 'Attendance marking is locked outside the configured policy window.'),
          'warning'
        );
        return;
      }

      const nextStatus = cycleStatusWithinAllowed(currentStatus, timingState.allowedStatuses);
      persistCellMark(studentId, normalizedSlotId, dateStr, nextStatus);
    },
    [
      isAdmin,
      minDate,
      maxDate,
      daysHeader,
      activeSlots,
      engineModuleType,
      timingPolicy,
      persistCellMark,
      showToast,
      t,
    ]
  );

  const handleAdminEditCell = useCallback(
    (
      row: any,
      dateStr: string,
      currentStatus: string | undefined,
      targetSlotId: string | number | undefined
    ) => {
      const resolvedSlotId = String(
        targetSlotId || row.checkpoint_id || row.session_slot_id || row.period_slot_id || 'main'
      );
      const slotObj = activeSlots.find((s) => String(s.id) === resolvedSlotId);
      const slotStartTime =
        slotObj?.time || slotObj?.start_time || row.checkpoint_time || row.start_time || '08:00';
      const slotDisplayName =
        slotObj?.name || row.checkpoint_name || row.period_name || slotLabel;

      openRightSidebar({
        title: adminOverrideTitle,
        subtitle: `${row.name || 'Student'} • ${dateStr}`,
        icon: ClockIcon,
        content: (
          <AdminAttendanceDrawer
            personName={row.name || 'Student'}
            personSubtitle={`${t('rollLabel', 'Roll')}: ${row.serial_number ?? row.roll_number ?? '—'} • ${slotLabel}: ${slotDisplayName}`}
            dateStr={dateStr}
            scheduledStartTime={slotStartTime}
            initialStatus={currentStatus || 'PRESENT'}
            initialInTime={slotStartTime}
            initialRemarks=""
            onClose={closeRightSidebar}
            onSave={async (formData: any) => {
              closeRightSidebar();
              await persistCellMark(
                row.id || row.student_id,
                resolvedSlotId,
                dateStr,
                formData.status,
                { in_time: formData.in_time, remarks: formData.remarks }
              );
              showToast(
                t('attendanceUpdatedToast', 'Attendance updated for {{name}}', {
                  name: row.name || 'Student',
                }),
                'success'
              );
            }}
          />
        ),
      });
    },
    [
      activeSlots,
      slotLabel,
      adminOverrideTitle,
      openRightSidebar,
      closeRightSidebar,
      persistCellMark,
      showToast,
      t,
    ]
  );

  const { openDateScheduleDetail } = useAttendanceDateScheduleDrawer({
    activeTenantId,
    daysHeader,
    isAdmin,
    defaultCategory: 'ACADEMIC_EVENT',
    moduleType: calendarModuleType,
    defaultImpacts: defaultCalendarImpacts,
    onCalendarUpdated: () => setCalendarEventsVersion((v: number) => v + 1),
  });

  const handleDateRangeSelect = useCallback(
    (start: string, end: string) => {
      let safeStart = start;
      let safeEnd = end;
      if (!isAdmin && minDate && safeStart && safeStart < minDate) safeStart = minDate;
      if (!isAdmin && maxDate && safeEnd && safeEnd > maxDate) safeEnd = maxDate;
      setHasCustomDateOverride(true);
      setStartDate(safeStart);
      setEndDate(safeEnd);
    },
    [isAdmin, minDate, maxDate, setStartDate, setEndDate]
  );

  const handleResetAllFilters = useCallback(() => {
    setSelectedDepartmentId('ALL');
    setSelectedClassId('ALL');
    setSelectedSectionId('ALL');
    setSelectedGroupId('');
    setSelectedSlotId('ALL');
    setSelectedTeacherId('ALL');
    setHasCustomDateOverride(false);
    handleResetDate();
  }, [handleResetDate]);

  const handleToggleTakeAttendance = useCallback(() => {
    setIsEditing((prev) => {
      const next = !prev;
      setIsFullscreen(next);
      return next;
    });
  }, [setIsFullscreen]);

  const handleSyncOutbox = useCallback(async () => {
    showToast(t('syncingRecords', 'Syncing offline attendance records...'), 'info');
    await processUniversalOutbox({ force: true });
    refreshPendingOutbox();
    onReloadSlots?.();
    loadMatrix();
  }, [showToast, t, refreshPendingOutbox, onReloadSlots, loadMatrix]);

  const handleOpenQrCheckIn = useCallback(() => {
    openRightSidebar({
      title: t('openQrTerminal', 'QR Check-In'),
      subtitle:
        mode === 'residential'
          ? t('residentialQrSubtitle', 'Scan student QR IDs for residential roll call')
          : t('classQrSubtitle', 'Scan student QR IDs for class register check-in'),
      size: 'md',
      content: (
        <Suspense fallback={null}>
          <QrQuickScanDrawer
            mode={mode === 'residential' ? 'RESIDENTIAL' : 'CLASS'}
            periodSlotId={mode === 'class' && selectedSlotId !== 'ALL' ? selectedSlotId : null}
            sessionSlotId={
              mode === 'residential' && selectedSlotId !== 'ALL' ? selectedSlotId : null
            }
            classId={selectedClassId !== 'ALL' ? selectedClassId : null}
            onScanProcessed={(outcome) => {
              if (outcome.success && outcome.status === 'MARKED') {
                loadMatrix();
              }
            }}
          />
        </Suspense>
      ),
    });
  }, [openRightSidebar, t, mode, selectedSlotId, selectedClassId, loadMatrix]);

  const headerActionMenuItems = useMemo(
    () => [
      {
        label: t('openQrTerminal', 'QR Check-In'),
        icon: QrCodeIcon,
        onClick: handleOpenQrCheckIn,
      },
      ...(pendingSyncCount > 0
        ? [
            {
              label: `${t('syncToDb', 'Sync to DB')} (${pendingSyncCount})`,
              icon: CloudIcon,
              onClick: handleSyncOutbox,
            },
          ]
        : []),
      {
        label: isFullscreen ? t('exitFullScreen', 'Exit Full Screen') : t('fullScreen', 'Full Screen View'),
        icon: isFullscreen ? MinimizeIcon : FullScreenIcon,
        onClick: () => setIsFullscreen((prev: boolean) => !prev),
      },
      ...extraActionMenuItems,
      {
        label: t('exportCsv', 'Export CSV'),
        icon: DownloadIcon,
        onClick: () => {
          const ok = exportAttendanceCsv({
            rows,
            daysHeader,
            selectedYear,
            selectedMonth,
            descriptorHeader: descriptorLabel,
            filePrefix: csvFilePrefix,
          });
          showToast(
            ok ? t('csvExported', 'Attendance CSV exported.') : t('noExportData', 'No attendance records to export.'),
            ok ? 'success' : 'warning'
          );
        },
      },
      {
        label: t('printRegister', 'Print Register'),
        icon: PrintIcon,
        onClick: () => window.print(),
      },
      {
        label: t('quickNotifyGuardians', 'Quick Notify Guardians'),
        icon: BellIcon,
        onClick: () => setShowQuickNotifyModal(true),
      },
      {
        label: t('refreshData', 'Refresh Data'),
        icon: RefreshIcon,
        onClick: () => {
          onReloadSlots?.();
          loadMatrix();
        },
      },
    ],
    [
      pendingSyncCount,
      handleSyncOutbox,
      handleOpenQrCheckIn,
      isFullscreen,
      setIsFullscreen,
      extraActionMenuItems,
      rows,
      daysHeader,
      selectedYear,
      selectedMonth,
      descriptorLabel,
      csvFilePrefix,
      showToast,
      onReloadSlots,
      loadMatrix,
      t,
    ]
  );

  const handleTableToggleCell = useCallback(
    (rowOrId: any, dateArg: any, rawStatus?: string, slotId?: string | number) => {
      const studentId =
        typeof rowOrId === 'object' ? rowOrId?.student_id || rowOrId?.id : rowOrId;
      const dateStr =
        typeof dateArg === 'string'
          ? dateArg
          : dateArg?.date ||
            `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(
              dateArg?.day || 1
            ).padStart(2, '0')}`;
      const resolvedSlotId =
        slotId ||
        (typeof rowOrId === 'object'
          ? rowOrId?.checkpoint_id || rowOrId?.session_slot_id || rowOrId?.period_slot_id
          : undefined) ||
        'main';
      handleToggleCell(studentId, dateStr, rawStatus, resolvedSlotId);
    },
    [handleToggleCell, selectedYear, selectedMonth]
  );

  const handleTableAdminEditCell = useCallback(
    (row: any, dateArg: any, rawStatus?: string, slotId?: string | number) => {
      const dateStr =
        typeof dateArg === 'string'
          ? dateArg
          : dateArg?.date ||
            `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(
              dateArg?.day || 1
            ).padStart(2, '0')}`;
      handleAdminEditCell(
        row,
        dateStr,
        rawStatus,
        slotId || row.checkpoint_id || row.session_slot_id || row.period_slot_id
      );
    },
    [handleAdminEditCell, selectedYear, selectedMonth]
  );

  const handleTableInspectHistory = useCallback(
    (row: any) => {
      if (!row) return;
      const targetSlotId = row.checkpoint_id || row.session_slot_id || row.period_slot_id;
      if (!targetSlotId) return;
      openDrawer(timelineDrawerKey, { id: String(targetSlotId) });
    },
    [openDrawer, timelineDrawerKey]
  );

  const handleToggleFullscreenMode = useCallback(() => {
    setIsFullscreen((prev: boolean) => !prev);
  }, [setIsFullscreen]);

  const showEmptySlotsState = Boolean(
    emptySlotsConfig && externalSlotsLoaded && !isLoading && activeSlots.length === 0
  );

  return (
    <PageContainer isEmbedded={hideHeader} isFullscreen={isFullscreen} className="space-y-4">
      {!isFullscreen && !hideHeader && (
        <div className="print:hidden">
          <PageHeader
            icon={HeaderIcon}
            title={title}
            subtitle={subtitle}
            actions={
              <div className="flex items-center gap-2">
                {pendingSyncCount > 0 && (
                  <button
                    type="button"
                    onClick={handleSyncOutbox}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl theme-bg-elevated border-0 text-xs font-semibold theme-accent hover:opacity-80 transition cursor-pointer shadow-2xs"
                  >
                    <CloudIcon className="w-3.5 h-3.5" />
                    <span>
                      {t('syncToDb', 'Sync to DB')} ({pendingSyncCount})
                    </span>
                  </button>
                )}
                <CustomButton
                  variant="secondary"
                  size="sm"
                  icon={QrCodeIcon}
                  onClick={handleOpenQrCheckIn}
                  disabled={mode === 'residential' && activeSlots.length === 0}
                >
                  {t('openQrTerminal', 'QR Check-In')}
                </CustomButton>
                <TakeAttendanceButton
                  isEditing={isEditing}
                  onToggle={handleToggleTakeAttendance}
                  activeLabel={t('doneMarking', 'Done Marking')}
                  inactiveLabel={t('takeAttendance', 'Take Attendance')}
                  disabled={mode === 'residential' && activeSlots.length === 0}
                />
                <ActionMenu items={headerActionMenuItems} />
              </div>
            }
          />
        </div>
      )}

      {isFullscreen && (
        <div className="shrink-0 px-4 py-2.5 sm:px-5 sm:py-3 rounded-2xl theme-bg-surface border-0 flex items-center justify-between gap-3 shadow-xs print:hidden">
          <div className="flex items-center gap-2.5">
            <HeaderIcon className="w-5 h-5 theme-accent shrink-0" />
            <h1 className="text-base sm:text-lg font-bold tracking-tight theme-text-primary">
              {title}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <CustomButton
              variant="secondary"
              size="sm"
              icon={QrCodeIcon}
              onClick={handleOpenQrCheckIn}
            >
              {t('openQrTerminal', 'QR Check-In')}
            </CustomButton>
            <TakeAttendanceButton
              isEditing={isEditing}
              onToggle={handleToggleTakeAttendance}
              activeLabel={t('doneMarking', 'Done Marking')}
              inactiveLabel={t('takeAttendance', 'Take Attendance')}
              size="sm"
            />
          </div>
        </div>
      )}

      {!isFullscreen && (
        <AttendanceRegisterFilterPanel
          t={t}
          gregorianTitle={gregorianTitle}
          hijriTitle={hijriTitle}
          isFullHijriMonth={isFullHijriMonth}
          isHijriEnabled={isHijriEnabled}
          isEditing={isEditing}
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
          slots={activeSlots}
          slotLabel={slotLabel}
          allSlotsLabel={allSlotsLabel}
          showTeacherFilter={showTeacherFilter}
          departmentId={selectedDepartmentId}
          classId={selectedClassId}
          sectionId={selectedSectionId}
          groupId={selectedGroupId}
          slotId={selectedSlotId}
          teacherId={selectedTeacherId}
          startDate={startDate}
          endDate={endDate}
          minDate={minDate}
          maxDate={maxDate}
          onDepartmentChange={(val) => {
            setSelectedDepartmentId(val || 'ALL');
            setSelectedClassId('ALL');
            setSelectedSectionId('ALL');
            setSelectedGroupId('');
          }}
          onClassChange={(val) => {
            setSelectedClassId(val || 'ALL');
            setSelectedSectionId('ALL');
            setSelectedGroupId('');
          }}
          onSectionChange={(val) => {
            setSelectedSectionId(val || 'ALL');
            setSelectedGroupId('');
          }}
          onGroupChange={(val) => setSelectedGroupId(val || '')}
          onSlotChange={(val) => setSelectedSlotId(val || 'ALL')}
          onTeacherChange={(val) => setSelectedTeacherId(val || 'ALL')}
          onRangeSelect={handleDateRangeSelect}
          onResetDateRange={() => {
            setHasCustomDateOverride(false);
            handleResetDate();
          }}
          onResetAllFilters={handleResetAllFilters}
        />
      )}

      <div
        className={
          isFullscreen
            ? 'flex-1 overflow-hidden flex flex-col rounded-2xl theme-bg-surface border-0 shadow-md my-2'
            : 'rounded-3xl theme-bg-surface border-0 shadow-xs overflow-hidden'
        }
      >
        {showEmptySlotsState && emptySlotsConfig ? (
          <EmptyState
            variant="minimal"
            size="md"
            icon={emptySlotsConfig.icon}
            iconVariant="accent"
            title={emptySlotsConfig.title}
            description={emptySlotsConfig.description}
            action={{
              label: emptySlotsConfig.actionLabel,
              icon: emptySlotsConfig.icon,
              onClick: emptySlotsConfig.onAction,
            }}
          />
        ) : (
          <AttendanceTable
            daysHeader={daysHeader}
            rows={rows}
            idLabel={t('rollLabel', 'Roll')}
            nameLabel={t('studentNameLabel', 'Student Name')}
            descriptorLabel={descriptorLabel}
            descriptorIcon={HeaderIcon}
            showDescriptorIcon={false}
            useSequentialRoll={true}
            isEditing={isEditing}
            onToggleCell={handleTableToggleCell}
            onAdminEditCell={isAdmin ? handleTableAdminEditCell : undefined}
            onInspectHistory={handleTableInspectHistory}
            isHijriEnabled={isHijriEnabled}
            selectedYear={selectedYear}
            selectedMonth={selectedMonth}
            onStudentClick={onStudentClick}
            onDateClick={openDateScheduleDetail}
            isLoading={isLoading}
            emptyMessage={emptyMessage}
            totalCount={totalStudents}
            totalCountLabel={t('totalStudentsLabel', 'Total Students')}
            isFullscreen={isFullscreen}
            onToggleFullscreen={handleToggleFullscreenMode}
            tableContainerClass={
              isFullscreen
                ? 'flex-1 overflow-auto max-h-[calc(100vh-130px)] w-full scrollbar-none'
                : 'overflow-x-auto max-h-[75vh] scrollbar-none'
            }
          />
        )}
      </div>

      {showQuickNotifyModal && (
        <Suspense fallback={null}>
          <QuickNotificationModal
            isOpen={showQuickNotifyModal}
            onClose={() => setShowQuickNotifyModal(false)}
            scopeId={mode === 'residential' ? 'residential_checkpoint' : 'student_absent'}
            eventType={mode === 'residential' ? 'RESIDENTIAL_CHECKPOINT_ALERT' : 'STUDENT_ABSENT'}
            studentIds={Array.from(
              new Set(
                (Array.isArray(rows) ? rows : [])
                  .map((r: any) => Number(r.student_id || r.id))
                  .filter(Boolean)
              )
            )}
            actionUrl="/studies/attendance"
          />
        </Suspense>
      )}
    </PageContainer>
  );
}
