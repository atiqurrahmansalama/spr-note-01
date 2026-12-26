import React, { useState, useEffect, useCallback, useMemo, useRef, Suspense, lazy } from 'react';
import {
  PrintIcon,
  DownloadIcon,
  CloudIcon,
  BellIcon,
  QrCodeIcon,
  InfoIcon,
} from '@/components/ui/Icons';
import { useAttendanceRegisterDetailsTranslation } from './register-details/locales';
import { useQrAttendanceTranslation } from '@/modules/attendance/qr-scanner/locales';
import CustomButton from '@/components/ui/CustomButton';
import FullscreenButton from '@/components/ui/FullscreenButton';
import { PageContainer } from '@/components/layout';
import ActionMenu from '@/components/ui/ActionMenu';
import EmptyState from '@/components/ui/EmptyState';
import SyncToDbButton from '@/components/common/SyncToDbButton';
import AttendanceTable, { TakeAttendanceButton } from './AttendanceTable';
import AttendanceAnalyticsPanel, {
  AttendanceAnalyticsToggleButton,
} from './AttendanceAnalyticsPanel';
import { useAttendanceDateManager } from '../hooks/useAttendanceDateManager';
import { getOutboxPendingCount, processUniversalOutbox } from '@/offline';
import { attendanceTimingPolicyStore, auth as authStore } from '@/utils/localStore';
import { isUserAcademyAdmin } from '@/utils/roleUtils';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { useAcademicSession } from '@/context/AcademicSessionContext';
import { academicYearsStore } from '@/utils/localStore';
import { useAttendanceDateScheduleDrawer } from '@/modules/academy/calendar-events';
import { useAttendanceMetadata } from '../hooks/useAttendanceMetadata';
import { useStudentRegisterMatrix, formatClassPeriodShortName } from '../hooks/useStudentRegisterMatrix';
import { useStudentRegisterActions } from '../hooks/useStudentRegisterActions';
import { useStudentRegisterDrawers } from '../hooks/useStudentRegisterDrawers';
import AttendanceRegisterFilterPanel from './AttendanceRegisterFilterPanel';
import PeriodSlotContextMenu from './PeriodSlotContextMenu';
import { exportAttendanceCsv } from '../utils/exportAttendanceCsv';
import { flushPendingAttendanceMarks } from '../utils/pendingMarksBuffer';
import type {
  AttendanceSlotItem,
  StudentAttendanceFiltersState,
  StudentRegisterMode,
} from '../types';

const QuickNotificationModal = lazy(() =>
  import('@/modules/notifications').then((m) => ({
    default: m.QuickNotificationModal,
  }))
);

export interface StudentAttendanceRegisterProps {
  mode: StudentRegisterMode;
  t: (key: string, fallback: string, params?: Record<string, any>) => string;
  departmentId?: string | number | null;
  classId?: string | number | null;
  sectionId?: string | number | null;
  groupId?: string | number | null;
  hideHeader?: boolean;
  onStudentClick?: (studentId: string | number) => void;
  headerIcon: React.ComponentType<{ className?: string }>;
  title: string;
  subtitle: string;
  descriptorLabel: string;
  slotLabel: string;
  allSlotsLabel: string;
  showTeacherFilter?: boolean;
  timelineDrawerKey: string;
  timelineTitle: string;
  adminOverrideTitle: string;
  csvFilePrefix: string;
  emptyMessage: string;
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
  loadSavedFilters: (tenantId?: string | null) => StudentAttendanceFiltersState | null;
  saveFilters: (tenantId: string | null | undefined, state: StudentAttendanceFiltersState) => void;
  registerRefreshCallback?: (reloadFn: () => void) => void;
}

/**
 * Enterprise Unified Student Attendance Register
 * Orchestrates both Residential Attendance (`Time & Checkpoint`) and Class Attendance (`Time & Period`).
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
  const { activeYear: globalActiveYear } = useAcademicSession();
  const { t: tDetails } = useAttendanceRegisterDetailsTranslation();
  const { t: tQr } = useQrAttendanceTranslation();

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
  const engineModuleType = calendarModuleType;

  const [selectedAcademicYearId, setSelectedAcademicYearId] = useState<string>(
    () =>
      String(
        savedFilters.academicYearId ||
          globalActiveYear?.id ||
          academicYearsStore.getActiveYear(activeTenantId)?.id ||
          ''
      )
  );

  // Re-align selected Academic Year when tenant changes
  useEffect(() => {
    const fallbackYearId =
      savedFilters.academicYearId ||
      globalActiveYear?.id ||
      academicYearsStore.getActiveYear(activeTenantId)?.id ||
      '';
    setSelectedAcademicYearId(String(fallbackYearId));
  }, [activeTenantId, savedFilters.academicYearId, globalActiveYear?.id]);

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
    academicYearId: selectedAcademicYearId || null,
    enforceAcademicBounds: Boolean(selectedAcademicYearId),
    initialYear:
      savedFilters.hasCustomDateOverride && savedFilters.year ? Number(savedFilters.year) : undefined,
    initialMonth:
      savedFilters.hasCustomDateOverride && savedFilters.month ? Number(savedFilters.month) : undefined,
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

  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [showAnalytics, setShowAnalytics] = useState<boolean>(() => {
    try {
      return localStorage.getItem(`spr_attendance_show_analytics_${mode}`) === 'true';
    } catch {
      return false;
    }
  });
  const handleToggleAnalytics = useCallback(() => {
    setShowAnalytics((prev) => {
      const next = !prev;
      if (next) setIsEditing(false);
      try {
        localStorage.setItem(`spr_attendance_show_analytics_${mode}`, String(next));
      } catch {}
      return next;
    });
  }, [mode]);

  const outboxTenantId = useMemo(
    () => (activeTenantId && activeTenantId !== 'ALL' ? String(activeTenantId) : undefined),
    [activeTenantId]
  );

  const refreshPendingOutbox = useCallback(() => {
    getOutboxPendingCount(outboxTenantId, ['attendance', 'attendance_qr'])
      .then(setPendingSyncCount)
      .catch(() => {});
  }, [outboxTenantId]);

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

  useEffect(() => {
    saveFilters(activeTenantId, {
      academicYearId: selectedAcademicYearId,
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
    selectedAcademicYearId,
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

  const { daysHeader, rows, matrixData, totalStudents, isLoading, loadMatrix, updateCellOptimistically } =
    useStudentRegisterMatrix({
      mode,
      activeTenantId,
      metadataLoaded,
      slotsLoaded: externalSlotsLoaded,
      requireConfiguredSlots: Boolean(emptySlotsConfig),
      hasPropScope: Boolean(propClassId || propDepartmentId || propSectionId),
      departmentId: selectedDepartmentId,
      classId: selectedClassId,
      sectionId: selectedSectionId,
      groupId: selectedGroupId,
      slotId: selectedSlotId,
      teacherId: showTeacherFilter ? selectedTeacherId : 'ALL',
      academicYearName: activeAcademicYear?.name || '',
      academicYearStart: minDate,
      academicYearEnd: maxDate,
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

  const rowsRef = useRef<any[]>(rows);
  rowsRef.current = rows;
  const daysHeaderRef = useRef<any[]>(daysHeader);
  daysHeaderRef.current = daysHeader;

  useEffect(() => {
    registerRefreshCallback?.(loadMatrix);
  }, [registerRefreshCallback, loadMatrix]);

  useEffect(() => {
    const handlePageHide = () => {
      flushPendingAttendanceMarks(mode, activeTenantId, { keepalive: true });
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [mode, activeTenantId]);

  const {
    periodContextMenu,
    setPeriodContextMenu,
    resolveDefaultTargetDate,
    persistCellMark,
    handleToggleCell,
    handleBulkMarkSlot,
    handleDescriptorContextMenu,
  } = useStudentRegisterActions({
    mode,
    activeTenantId,
    isAdmin,
    minDate,
    maxDate,
    daysHeader,
    rows,
    activeSlots,
    slotLabel,
    totalStudents,
    engineModuleType,
    timingPolicy,
    updateCellOptimistically,
    refreshPendingOutbox,
    showToast,
    t,
  });

  const filteredAllowedStudentIds = useMemo<string[]>(() => {
    return Array.from(
      new Set<string>(
        (rows || []).map((r: any) => String(r.student_id || r.id || '')).filter(Boolean)
      )
    );
  }, [rows]);

  const entityRollMap = useMemo<Record<string, string | number>>(() => {
    const map: Record<string, string | number> = {};
    (rows || []).forEach((r: any) => {
      const sid = String(r.student_id || r.id || '');
      const roll = r.serial_number ?? r.roll_number;
      if (sid && roll !== undefined && roll !== null && roll !== '' && map[sid] === undefined) {
        map[sid] = roll;
      }
    });
    return map;
  }, [rows]);

  const qrScopeLabel = useMemo(() => {
    const parts: string[] = [];
    if (selectedDepartmentId && selectedDepartmentId !== 'ALL') {
      const d = departments.find((x: any) => String(x.id) === String(selectedDepartmentId));
      if (d?.name || d?.department_name) parts.push(d.name || d.department_name);
    }
    if (selectedClassId && selectedClassId !== 'ALL') {
      const c = classes.find((x: any) => String(x.id) === String(selectedClassId));
      if (c?.name || c?.class_name) parts.push(c.name || c.class_name);
    }
    if (selectedSectionId && selectedSectionId !== 'ALL') {
      const s = sections.find((x: any) => String(x.id) === String(selectedSectionId));
      if (s?.section_name || s?.name) parts.push(s.section_name || s.name);
    }
    if (selectedSlotId && selectedSlotId !== 'ALL') {
      const sl = activeSlots.find((x: any) => String(x.id) === String(selectedSlotId));
      if (sl) {
        parts.push(
          mode === 'class'
            ? formatClassPeriodShortName(sl.name, sl.order ?? sl.period_order)
            : sl.name
        );
      }
    }
    return parts.length > 0 ? parts.join(' • ') : title;
  }, [
    selectedDepartmentId,
    selectedClassId,
    selectedSectionId,
    selectedSlotId,
    departments,
    classes,
    sections,
    activeSlots,
    title,
  ]);

  const registerScopeSummary = useMemo(() => {
    const items: Array<{ label: string; value: string }> = [];
    const fmt = (rawVal: string, list: any[], keyName = 'name') => {
      const ids = String(rawVal)
        .split(',')
        .map((x) => x.trim())
        .filter((x) => x && x !== 'ALL');
      if (!ids.length) return '';
      if (ids.length === 1) {
        const match = list.find((item) => String(item.id) === ids[0]);
        return match?.[keyName] || ids[0];
      }
      return `${ids.length} selected`;
    };

    const deptText = fmt(selectedDepartmentId, departments);
    if (deptText) items.push({ label: t('departmentLabel', 'Department'), value: deptText });

    const clsText = fmt(selectedClassId, classes);
    if (clsText) items.push({ label: t('classLabel', 'Class'), value: clsText });

    const secText = fmt(selectedSectionId, sections);
    if (secText) items.push({ label: t('sectionLabel', 'Section'), value: secText });

    const grpText = fmt(selectedGroupId, groups);
    if (grpText) items.push({ label: t('groupLabel', 'Group'), value: grpText });

    const slotIds = String(selectedSlotId || '')
      .split(',')
      .map((x) => x.trim())
      .filter((x) => x && x !== 'ALL');
    const slotText =
      slotIds.length === 1
        ? (() => {
            const match = activeSlots.find((item: any) => String(item.id) === slotIds[0]);
            if (!match) return slotIds[0];
            return mode === 'class'
              ? formatClassPeriodShortName(match.name, match.order ?? match.period_order)
              : match.name;
          })()
        : slotIds.length > 1
        ? `${slotIds.length} selected`
        : '';
    if (slotText) items.push({ label: slotLabel, value: slotText });

    if (showTeacherFilter) {
      const teacherText = fmt(selectedTeacherId, teachers);
      if (teacherText) items.push({ label: t('teacherLabel', 'Teacher'), value: teacherText });
    }
    return items;
  }, [
    selectedDepartmentId,
    selectedClassId,
    selectedSectionId,
    selectedGroupId,
    selectedSlotId,
    selectedTeacherId,
    showTeacherFilter,
    departments,
    classes,
    sections,
    groups,
    activeSlots,
    teachers,
    slotLabel,
    t,
  ]);

  const {
    handleOpenQrCheckIn,
    handleAdminEditCell,
    handleInspectCell,
    handleOpenBulkOverride,
    handleOpenSlotTimeline,
    handleOpenRegisterDetails,
  } = useStudentRegisterDrawers({
    mode,
    title,
    slotLabel,
    timelineDrawerKey,
    timelineTitle,
    adminOverrideTitle,
    activeSlots,
    rows,
    daysHeader,
    activeTenantId,
    activeAcademicYear,
    minDate,
    maxDate,
    gregorianTitle,
    hijriTitle,
    timingPolicy,
    pendingSyncCount,
    registerScopeSummary,
    isAdmin,
    isHijriEnabled,
    totalStudents,
    selectedSlotId,
    selectedClassId,
    filteredAllowedStudentIds,
    entityRollMap,
    qrScopeLabel,
    resolveDefaultTargetDate,
    persistCellMark,
    handleBulkMarkSlot,
    updateCellOptimistically,
    loadMatrix,
    showToast,
    t,
  });

  const handleCalendarUpdated = useCallback(() => {
    setCalendarEventsVersion((v: number) => v + 1);
  }, []);

  const { openDateScheduleDetail } = useAttendanceDateScheduleDrawer({
    activeTenantId,
    daysHeader,
    isAdmin,
    defaultCategory: 'ACADEMIC_EVENT',
    moduleType: calendarModuleType,
    defaultImpacts: defaultCalendarImpacts,
    onCalendarUpdated: handleCalendarUpdated,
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

  const normalizeMultiFilterValue = useCallback(
    (val: string | string[], allFallback = 'ALL'): string => {
      if (Array.isArray(val)) {
        const cleaned = val.map(String).map((s) => s.trim()).filter(Boolean);
        if (cleaned.length === 0 || cleaned.includes('ALL') || cleaned.includes('')) {
          return allFallback;
        }
        return cleaned.join(',');
      }
      const strVal = String(val ?? '').trim();
      if (!strVal || strVal === 'ALL') return allFallback;
      return strVal;
    },
    []
  );

  const handleDepartmentFilterChange = useCallback(
    (val: string | string[]) => {
      setSelectedDepartmentId(normalizeMultiFilterValue(val, 'ALL'));
      setSelectedClassId('ALL');
      setSelectedSectionId('ALL');
      setSelectedGroupId('');
    },
    [normalizeMultiFilterValue]
  );

  const handleClassFilterChange = useCallback(
    (val: string | string[]) => {
      setSelectedClassId(normalizeMultiFilterValue(val, 'ALL'));
      setSelectedSectionId('ALL');
      setSelectedGroupId('');
    },
    [normalizeMultiFilterValue]
  );

  const handleSectionFilterChange = useCallback(
    (val: string | string[]) => {
      setSelectedSectionId(normalizeMultiFilterValue(val, 'ALL'));
      setSelectedGroupId('');
    },
    [normalizeMultiFilterValue]
  );

  const handleGroupFilterChange = useCallback(
    (val: string | string[]) => {
      setSelectedGroupId(normalizeMultiFilterValue(val, ''));
    },
    [normalizeMultiFilterValue]
  );

  const handleSlotFilterChange = useCallback(
    (val: string | string[]) => {
      setSelectedSlotId(normalizeMultiFilterValue(val, 'ALL'));
    },
    [normalizeMultiFilterValue]
  );

  const handleTeacherFilterChange = useCallback(
    (val: string | string[]) => {
      setSelectedTeacherId(normalizeMultiFilterValue(val, 'ALL'));
    },
    [normalizeMultiFilterValue]
  );

  const handleAcademicYearChange = useCallback((nextYearId: string) => {
    setSelectedAcademicYearId(nextYearId || '');
    setHasCustomDateOverride(false);
  }, []);

  const handleResetDateRangeOnly = useCallback(() => {
    setHasCustomDateOverride(false);
    handleResetDate();
  }, [handleResetDate]);

  const handleResetAllFilters = useCallback(() => {
    const defaultYearId = String(
      globalActiveYear?.id || academicYearsStore.getActiveYear(activeTenantId)?.id || ''
    );
    setSelectedAcademicYearId(defaultYearId);
    setSelectedDepartmentId('ALL');
    setSelectedClassId('ALL');
    setSelectedSectionId('ALL');
    setSelectedGroupId('');
    setSelectedSlotId('ALL');
    setSelectedTeacherId('ALL');
    setHasCustomDateOverride(false);
    handleResetDate();
  }, [globalActiveYear?.id, activeTenantId, handleResetDate]);

  const handleRefreshRegister = useCallback(() => {
    onReloadSlots?.();
    loadMatrix();
  }, [onReloadSlots, loadMatrix]);

  const handleOpenQuickNotify = useCallback(() => {
    setShowQuickNotifyModal(true);
  }, []);

  const handleToggleTakeAttendance = useCallback(() => {
    const next = !isEditing;
    setIsEditing(next);
    setIsFullscreen(next);
  }, [isEditing, setIsFullscreen]);

  const handleSyncOutbox = useCallback(async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    try {
      const result = await processUniversalOutbox({
        force: true,
        tenantId: outboxTenantId,
        module: ['attendance', 'attendance_qr'],
      });
      await refreshPendingOutbox();
      if (result.failedCount > 0) {
        const firstErr = result.errors?.[0]?.reason || 'Server rejected one or more attendance records';
        showToast(
          `Sync incomplete (${result.failedCount} failed): ${firstErr}`,
          'error'
        );
      } else if (result.syncedCount > 0) {
        if (result.remainingCount === 0) setPendingSyncCount(0);
        showToast(
          t('syncSuccess', 'All pending attendance records synced to database.'),
          'success'
        );
        onReloadSlots?.();
        loadMatrix();
      } else if (result.remainingCount === 0) {
        setPendingSyncCount(0);
        showToast(t('syncUpToDate', 'Everything is already synced.'), 'info');
      }
    } catch (err: any) {
      showToast(err?.message || 'Failed to sync offline attendance records.', 'error');
    } finally {
      setIsSyncing(false);
    }
  }, [isSyncing, outboxTenantId, showToast, t, refreshPendingOutbox, onReloadSlots, loadMatrix]);

  const headerActionMenuItems = useMemo(
    () => [
      {
        label: tDetails('menuLabel', 'Attendance Details'),
        icon: InfoIcon,
        onClick: handleOpenRegisterDetails,
      },
      {
        label: tQr('openQrTerminal', 'QR Check-In'),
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
      ...extraActionMenuItems,
      {
        label: t('exportCsv', 'Export CSV'),
        icon: DownloadIcon,
        onClick: () => {
          const ok = exportAttendanceCsv({
            rows: rowsRef.current,
            daysHeader: daysHeaderRef.current,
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
        onClick: handleOpenQuickNotify,
      },
    ],
    [
      pendingSyncCount,
      handleSyncOutbox,
      tDetails,
      handleOpenRegisterDetails,
      handleOpenQrCheckIn,
      extraActionMenuItems,
      selectedYear,
      selectedMonth,
      descriptorLabel,
      csvFilePrefix,
      showToast,
      handleOpenQuickNotify,
      t,
      tQr,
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

  const handleTableInspectCell = useCallback(
    (row: any, dateArg: any, rawStatus?: string, slotId?: string | number) => {
      const dateStr =
        typeof dateArg === 'string'
          ? dateArg
          : dateArg?.date ||
            `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(
              dateArg?.day || 1
            ).padStart(2, '0')}`;
      handleInspectCell(
        row,
        dateStr,
        rawStatus,
        slotId || row.checkpoint_id || row.session_slot_id || row.period_slot_id
      );
    },
    [handleInspectCell, selectedYear, selectedMonth]
  );

  const handleTableInspectHistory = useCallback(
    (row: any) => {
      if (!row) return;
      const targetSlotId = row.checkpoint_id || row.session_slot_id || row.period_slot_id;
      if (targetSlotId) handleOpenSlotTimeline(String(targetSlotId));
    },
    [handleOpenSlotTimeline]
  );

  const handleToggleFullscreenMode = useCallback(() => {
    setIsFullscreen((prev: boolean) => !prev);
  }, [setIsFullscreen]);

  const serverDiscoveredSlots =
    mode === 'residential' ? matrixData?.checkpoints : matrixData?.periods;
  const noSlotsInActiveScope = Boolean(
    emptySlotsConfig &&
      externalSlotsLoaded &&
      !isLoading &&
      (activeSlots.length === 0 ||
        (rows.length === 0 && Array.isArray(serverDiscoveredSlots) && serverDiscoveredSlots.length === 0))
  );
  const showEmptySlotsState = noSlotsInActiveScope;
  const resolvedEmptyMessage = noSlotsInActiveScope && emptySlotsConfig
    ? emptySlotsConfig.description
    : emptyMessage;

  const registerFooterActions = useMemo(
    () => (
      <div className="flex items-center gap-2 flex-wrap">
        <AttendanceAnalyticsToggleButton
          active={showAnalytics}
          onToggle={handleToggleAnalytics}
        />
        <SyncToDbButton
          pendingCount={pendingSyncCount}
          isSyncing={isSyncing}
          onClick={handleSyncOutbox}
          label={t('syncToDb', 'Sync to DB')}
          syncingLabel={t('syncingRecords', 'Syncing to DB...')}
        />
        {!showAnalytics && (
          <>
            <CustomButton
              variant="secondary"
              size="sm"
              icon={QrCodeIcon}
              onClick={handleOpenQrCheckIn}
              disabled={Boolean(emptySlotsConfig && externalSlotsLoaded && activeSlots.length === 0)}
            >
              {tQr('openQrTerminal', 'QR Check-In')}
            </CustomButton>
            <TakeAttendanceButton
              isEditing={isEditing}
              onToggle={handleToggleTakeAttendance}
              activeLabel={t('doneMarking', 'Done Marking')}
              inactiveLabel={t('takeAttendance', 'Take Attendance')}
              size="sm"
              disabled={Boolean(emptySlotsConfig && externalSlotsLoaded && activeSlots.length === 0)}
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
      t,
      tQr,
      handleOpenQrCheckIn,
      emptySlotsConfig,
      externalSlotsLoaded,
      activeSlots.length,
      isEditing,
      handleToggleTakeAttendance,
    ]
  );

  const registerActionMenu = useMemo(
    () => <ActionMenu items={headerActionMenuItems} size="sm" align="right" />,
    [headerActionMenuItems]
  );

  const defaultAcademicYearId = String(
    globalActiveYear?.id || academicYearsStore.getActiveYear(activeTenantId)?.id || ''
  );
  const isNonDefaultAcademicYear = Boolean(
    selectedAcademicYearId && defaultAcademicYearId && selectedAcademicYearId !== defaultAcademicYearId
  );

  return (
    <PageContainer isEmbedded={hideHeader} isFullscreen={isFullscreen} className="space-y-4">
      {isFullscreen && (
        <div className="shrink-0 px-4 py-2.5 sm:px-5 sm:py-3 rounded-2xl theme-bg-surface border-0 flex items-center justify-between gap-3 shadow-xs print:hidden">
          <div className="flex items-center gap-2.5">
            <HeaderIcon className="w-5 h-5 theme-accent shrink-0" />
            <h1 className="text-base sm:text-lg font-bold tracking-tight theme-text-primary">
              {title}
            </h1>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <CustomButton
              variant="secondary"
              size="sm"
              icon={QrCodeIcon}
              onClick={handleOpenQrCheckIn}
              disabled={Boolean(emptySlotsConfig && externalSlotsLoaded && activeSlots.length === 0)}
            >
              {tQr('openQrTerminal', 'QR Check-In')}
            </CustomButton>
            <TakeAttendanceButton
              isEditing={isEditing}
              onToggle={handleToggleTakeAttendance}
              activeLabel={t('doneMarking', 'Done Marking')}
              inactiveLabel={t('takeAttendance', 'Take Attendance')}
              size="sm"
              disabled={Boolean(emptySlotsConfig && externalSlotsLoaded && activeSlots.length === 0)}
            />
            <FullscreenButton
              isFullscreen={isFullscreen}
              onToggle={handleToggleFullscreenMode}
              showLabel
              minimizeLabel={t('closeFullscreen', 'Close')}
              size="sm"
            />
          </div>
        </div>
      )}

      {!isFullscreen && (
        <AttendanceRegisterFilterPanel
          mode={mode}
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
          compactSlotLabel={mode === 'class'}
          showTeacherFilter={showTeacherFilter}
          hasCustomDateOverride={hasCustomDateOverride}
          academicYearId={selectedAcademicYearId || String(activeAcademicYear?.id || '')}
          academicYearLabel={activeAcademicYear?.name || ''}
          isNonDefaultAcademicYear={isNonDefaultAcademicYear}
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
          onAcademicYearChange={handleAcademicYearChange}
          onDepartmentChange={handleDepartmentFilterChange}
          onClassChange={handleClassFilterChange}
          onSectionChange={handleSectionFilterChange}
          onGroupChange={handleGroupFilterChange}
          onSlotChange={handleSlotFilterChange}
          onTeacherChange={handleTeacherFilterChange}
          onRangeSelect={handleDateRangeSelect}
          onResetDateRange={handleResetDateRangeOnly}
          onResetAllFilters={handleResetAllFilters}
          onRefresh={handleRefreshRegister}
          isRefreshing={isLoading}
          footerActions={registerFooterActions}
          actionMenu={registerActionMenu}
        />
      )}

      {showAnalytics && !isFullscreen ? (
        <AttendanceAnalyticsPanel
          rows={rows}
          daysHeader={daysHeader}
          entityLabel={t('studentsLabel', 'Students')}
          title={
            mode === 'residential'
              ? t('residentialAnalyticsTitle', 'Residential Attendance Trend')
              : t('classAnalyticsTitle', 'Class Attendance Trend')
          }
          exportFilename={`${mode}_attendance_analytics`}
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
              onInspectCell={handleTableInspectCell}
              onAdminEditCell={isAdmin ? handleTableAdminEditCell : undefined}
              onInspectHistory={handleTableInspectHistory}
              onDescriptorContextMenu={handleDescriptorContextMenu}
              isHijriEnabled={isHijriEnabled}
              selectedYear={selectedYear}
              selectedMonth={selectedMonth}
              onStudentClick={onStudentClick}
              onDateClick={openDateScheduleDetail}
              isLoading={isLoading}
              emptyMessage={resolvedEmptyMessage}
              totalCount={totalStudents}
              totalCountLabel={t('totalStudentsLabel', 'Total Students')}
              isFullscreen={isFullscreen}
              onToggleFullscreen={handleToggleFullscreenMode}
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

      <PeriodSlotContextMenu
        contextMenu={periodContextMenu}
        t={t}
        onClose={() => setPeriodContextMenu(null)}
        onBulkMark={(slotId, dateStr, status) => handleBulkMarkSlot(slotId, dateStr, status)}
        onOpenBulkOverride={handleOpenBulkOverride}
        onInspectTimeline={handleOpenSlotTimeline}
      />
    </PageContainer>
  );
}
