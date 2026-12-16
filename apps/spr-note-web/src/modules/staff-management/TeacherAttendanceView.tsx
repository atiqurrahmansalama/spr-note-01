import React, { useState, useEffect, useMemo, useCallback, Suspense, lazy } from 'react';
import { useTenant } from '../../context/TenantContext';
import { useToast } from '../../context/ToastContext';
import { useRightSidebar, useDrawerRegistration } from '../../context/RightSidebarContext';
import { fetchWithAuth } from '../../utils/authService';
import { getHijriDateString } from '../../utils/hijriUtils';
import AttendanceTable, { AttendanceDateStepper } from '../../components/common/AttendanceTable';
import AdminAttendanceDrawer from '../../components/common/AdminAttendanceDrawer';
import ScheduleTimelineDrawer from '../../components/common/ScheduleTimelineDrawer';
import useAttendanceDateManager from '../attendance/hooks/useAttendanceDateManager';
import { getTeacherAttendanceMatrix, bulkMarkStudentAttendance } from '../../api/attendance';
import { attendanceTimingPolicyStore, auth as authStore } from '../../utils/localStore';
import { isUserAcademyAdmin } from '../../utils/roleUtils';
import { getAttendanceCellTimingState } from '../../utils/attendanceTimingEngine';
import { useAttendanceDateScheduleDrawer } from '../academy/calendar-events';
import { useQrAttendanceTranslation } from '../attendance/qr-scanner/locales';

// Icons & UI Components
import {
  TeacherIcon,
  TimerIcon,
  CalendarIcon,
  ClockIcon,
  TimelineIcon,
  QrCodeIcon,
} from '../../components/ui/Icons';
import CustomButton from '../../components/ui/CustomButton';
import CustomSelect from '../../components/ui/CustomSelect';
import { DateRangePicker, TeacherSelect } from '../../components/selectors';
import PageHeader from '../../components/ui/PageHeader';
import { PageContainer } from '../../components/layout';

const QrQuickScanDrawer = lazy(() =>
  import('../attendance/qr-scanner/components/QrQuickScanDrawer').then((m) => ({
    default: m.QrQuickScanDrawer,
  }))
);

export interface DepartmentOption {
  id: string | number;
  name: string;
}

export interface ClassOption {
  id: string | number;
  name: string;
}

export interface DayHeaderItem {
  day?: number;
  date?: string;
  day_name?: string;
  is_holiday?: boolean;
  is_disabled?: boolean;
  holiday_title?: string;
  calendar_event?: any;
  [key: string]: any;
}

export interface TeacherMatrixRow {
  id?: string | number;
  teacher_id?: string | number;
  name?: string;
  bangla_name?: string;
  phone_number?: string;
  class_id?: string | number;
  class_name?: string;
  group_id?: string | number | null;
  period_name?: string;
  subject_name?: string;
  slot_name?: string;
  start_time?: string;
  end_time?: string;
  schedule_time?: string;
  effective_from?: string;
  effective_to?: string;
  joining_date?: string;
  hire_date?: string;
  created_at?: string;
  history_log?: any[];
  is_deleted?: boolean;
  daily_statuses?: Record<string, any>;
  [key: string]: any;
}

export interface TeacherMatrixData {
  days_header?: DayHeaderItem[];
  teachers_matrix?: TeacherMatrixRow[];
  total_teachers?: number;
}

/**
 * Teacher Attendance View (Teaching Staff Class Conduction Register)
 * Automatically derived from Student Class Attendance for assigned teacher periods.
 * Multi-period schedule slots per teacher form dedicated sub-rows.
 */
export default function TeacherAttendanceView() {
  const { activeTenantId, isMultiTenantAdmin, isAcademyAdmin } = useTenant();
  const { showToast } = useToast();
  const { openRightSidebar, closeRightSidebar, openDrawer, closeDrawer } = useRightSidebar() as any;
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

  // Unified Date Management Hook
  const {
    selectedYear,
    setSelectedYear,
    selectedMonth,
    setSelectedMonth,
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
    handleStepBackward,
    handleStepForward,
    handleGoToToday,
    isCurrentPeriodToday,
  } = useAttendanceDateManager({ activeTenantId, moduleType: 'TEACHER', isAdmin });

  // Filter State
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>('ALL');
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [selectedDeptId, setSelectedDeptId] = useState<string>('ALL');
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>('ALL');

  // UI Modes & Data State
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [matrixData, setMatrixData] = useState<TeacherMatrixData>({
    days_header: [],
    teachers_matrix: [],
  });

  // 1. Fetch Metadata (Classes, Departments)
  useEffect(() => {
    let isMounted = true;
    const fetchMetadata = async () => {
      try {
        const [clsRes, deptRes] = await Promise.allSettled([
          fetchWithAuth('/api/v1/classes/'),
          fetchWithAuth('/api/v1/departments/'),
        ]);

        if (!isMounted) return;

        if (clsRes.status === 'fulfilled' && clsRes.value.ok) {
          const cData = await clsRes.value.json();
          setClasses(Array.isArray(cData) ? cData : cData.results || []);
        }

        if (deptRes.status === 'fulfilled' && deptRes.value.ok) {
          const dData = await deptRes.value.json();
          setDepartments(Array.isArray(dData) ? dData : dData.results || []);
        }
      } catch (err) {
        console.error('Error fetching teacher metadata:', err);
      }
    };

    fetchMetadata();

    const handleTenantChanged = () => {
      fetchMetadata();
    };
    window.addEventListener('spr_tenant_changed', handleTenantChanged);

    return () => {
      isMounted = false;
      window.removeEventListener('spr_tenant_changed', handleTenantChanged);
    };
  }, [activeTenantId]);

  // 2. Fetch Teacher Attendance Matrix (Synchronized with Student Class Attendance)
  const loadMatrix = useCallback(async () => {
    setIsLoading(true);
    try {
      const params: Record<string, any> = {
        year: selectedYear,
        month: selectedMonth,
      };
      if (startDate && endDate) {
        params.start_date = startDate;
        params.end_date = endDate;
      }
      if (selectedDeptId && selectedDeptId !== 'ALL') {
        params.department_id = selectedDeptId;
      }
      if (selectedClassId && selectedClassId !== 'ALL') {
        params.class_id = selectedClassId;
      }
      if (selectedTeacherId && selectedTeacherId !== 'ALL') {
        params.teacher_id = selectedTeacherId;
      }

      const res = await getTeacherAttendanceMatrix(params);
      setMatrixData(res || { days_header: [], teachers_matrix: [] });
    } catch (err) {
      console.error('Failed to load teacher attendance matrix:', err);
      showToast('Could not load teacher class attendance data.', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [selectedYear, selectedMonth, startDate, endDate, selectedDeptId, selectedClassId, selectedTeacherId, showToast]);

  useEffect(() => {
    loadMatrix();
  }, [loadMatrix]);

  // Real-time synchronization whenever student class attendance is updated
  useEffect(() => {
    const handleSync = () => {
      loadMatrix();
    };
    window.addEventListener('spr_attendance_updated', handleSync);
    window.addEventListener('spr_tenant_changed', handleSync);
    return () => {
      window.removeEventListener('spr_attendance_updated', handleSync);
      window.removeEventListener('spr_tenant_changed', handleSync);
    };
  }, [loadMatrix]);

  // Timing Policy Setting
  const timingPolicy = useMemo(() => {
    return attendanceTimingPolicyStore.getPolicy(activeTenantId);
  }, [activeTenantId]);

  // 3. Enriched Matrix Rows with Timing Policy & Past Auto-Absent Synchronization
  const enrichedTeacherRows = useMemo(() => {
    const rawRows = matrixData.teachers_matrix || [];
    const days = (matrixData.days_header && matrixData.days_header.length > 0)
      ? matrixData.days_header
      : enrichedDaysHeader;

    return rawRows.map((row) => {
      const dailyStatuses: Record<string, any> = { ...(row.daily_statuses || {}) };
      let pCount = 0;
      let lCount = 0;
      let aCount = 0;
      let lvCount = 0;
      let holCount = 0;

      days.forEach((d: DayHeaderItem) => {
        const fullDateStr = d.date || `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`;
        const isOff = Boolean(d.is_holiday || d.is_disabled);

        if (isOff) {
          holCount += 1;
          dailyStatuses[fullDateStr] = null;
          if (d.day) dailyStatuses[d.day] = null;
        } else {
          const rawStatus = dailyStatuses[fullDateStr] || (d.day ? dailyStatuses[d.day] : '') || '';

          const teacherJoiningDate = row.joining_date || row.hire_date || (row.created_at ? row.created_at.slice(0, 10) : null);
          const timingState = getAttendanceCellTimingState({
            moduleType: 'TEACHER_CLASS',
            targetDate: fullDateStr,
            startTime: row.start_time || '08:00',
            endTime: row.end_time || '08:45',
            policy: timingPolicy,
            isAdmin,
            currentStatus: rawStatus && rawStatus !== 'NOT_APPLICABLE' ? rawStatus : '',
            effectiveStartDate: teacherJoiningDate,
          });

          let effectiveStatus = '';
          if (rawStatus === 'NOT_APPLICABLE') {
            effectiveStatus = 'NOT_APPLICABLE';
          } else if (rawStatus) {
            effectiveStatus = rawStatus;
          } else {
            effectiveStatus = timingState.displayStatus || '';
          }

          if (effectiveStatus) {
            dailyStatuses[fullDateStr] = effectiveStatus;
            if (d.day) dailyStatuses[d.day] = effectiveStatus;
          }

          if (effectiveStatus === 'PRESENT') {
            pCount += 1;
          } else if (effectiveStatus === 'LATE') {
            lCount += 1;
          } else if (effectiveStatus === 'ABSENT') {
            aCount += 1;
          } else if (effectiveStatus === 'ON_LEAVE') {
            lvCount += 1;
          }
        }
      });

      const totalRecorded = pCount + lCount + aCount + lvCount;
      const effectivePresent = pCount + lCount;
      const conductionRate = totalRecorded > 0 ? Math.round((effectivePresent / totalRecorded) * 100) : 100;

      return {
        ...row,
        period_name: row.period_name || row.subject_name || row.slot_name || 'Class Period',
        time: row.start_time ? `${row.start_time} – ${row.end_time || ''}` : row.schedule_time,
        effective_from: row.effective_from || row.joining_date || 'Session Start',
        effective_to: row.effective_to,
        history_log: row.history_log || [],
        has_history: Boolean(row.history_log && row.history_log.length > 0),
        is_deleted: row.is_deleted,
        daily_statuses: dailyStatuses,
        totals: {
          present: pCount,
          late: lCount,
          absent: aCount,
          on_leave: lvCount,
          holiday_excused: holCount,
          total_recorded: totalRecorded,
          conduction_rate: conductionRate,
          attendance_rate: conductionRate,
        },
      };
    });
  }, [matrixData.teachers_matrix, matrixData.days_header, enrichedDaysHeader, selectedYear, selectedMonth, timingPolicy, isAdmin]);

  // 4. Filtered Matrix Rows
  const filteredTeacherRows = useMemo(() => {
    let rows = enrichedTeacherRows;
    if (selectedTeacherId && selectedTeacherId !== 'ALL') {
      rows = rows.filter((r) => String(r.teacher_id) === String(selectedTeacherId) || String(r.id) === String(selectedTeacherId));
    }
    return rows;
  }, [enrichedTeacherRows, selectedTeacherId]);

  // Unique Teachers Count
  const uniqueTeachersCount = useMemo(() => {
    const set = new Set();
    filteredTeacherRows.forEach((r) => {
      if (r.teacher_id) set.add(r.teacher_id);
    });
    return set.size || matrixData.total_teachers || filteredTeacherRows.length;
  }, [filteredTeacherRows, matrixData.total_teachers]);

  // Admin Override Drawer for Teacher Attendance (URL-synced)
  const handleAdminEditCell = useCallback(
    (row: any, dateStr: string, currentStatus: string, slotId?: string) => {
      if ((minDate && dateStr < minDate) || (maxDate && dateStr > maxDate)) {
        showToast(
          `Teacher attendance cannot be modified outside the active Academic Year (${activeAcademicYear?.name || 'Active Year'}).`,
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
    [minDate, maxDate, activeAcademicYear, showToast, openDrawer]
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

      return {
        title: 'Admin Teacher Attendance Override',
        subtitle: `${matchedRow?.name || 'Faculty Member'} • ${dateStr}`,
        category: 'Teacher Class Attendance',
        icon: ClockIcon,
        width: 500,
        content: (
          <AdminAttendanceDrawer
            key={`teacher-override-${targetId}-${slotId}-${dateStr}`}
            scope="cell"
            personName={matchedRow?.name || 'Faculty Member'}
            personSubtitle={`Period: ${matchedRow?.period_name || 'Class Slot'} • ${matchedRow?.class_name || 'Class'}`}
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
                showToast(`Teacher attendance updated for ${matchedRow?.name || 'Faculty Member'}`, 'success');
                loadMatrix();
              } catch {
                showToast(`Teacher attendance updated for ${matchedRow?.name || 'Faculty Member'}`, 'success');
                loadMatrix();
              }
            }}
          />
        ),
      };
    },
    [filteredTeacherRows, closeDrawer, showToast, loadMatrix]
  );

  const { openDateScheduleDetail } = useAttendanceDateScheduleDrawer({
    activeTenantId,
    daysHeader: matrixData?.days_header || enrichedDaysHeader,
    isAdmin,
    defaultCategory: 'WORKING_HOURS',
    moduleType: 'TEACHER',
    defaultImpacts: ['teacher_attendance'],
    onCalendarUpdated: () => setCalendarEventsVersion((v: number) => v + 1),
  });

  // Open Calendar & Events Working Hours / Academic Event Detail Drawer
  const handleOpenDayAgenda = (dateParam: any) => {
    const fullDate =
      typeof dateParam === 'string'
        ? dateParam
        : dateParam?.date ||
          `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(dateParam?.day || 1).padStart(2, '0')}`;
    openDateScheduleDetail(fullDate);
  };

  const filteredTeacherIds = useMemo(() => {
    return Array.from(
      new Set(
        (enrichedTeacherRows || [])
          .map((r: any) => String(r.teacher_id || r.staff_id || r.id))
          .filter(Boolean)
      )
    );
  }, [enrichedTeacherRows]);

  const teacherRollMap = useMemo(() => {
    const map: Record<string, string | number> = {};
    (filteredTeacherRows || []).forEach((r: any, idx: number) => {
      const tid = String(r.teacher_id || r.staff_id || r.id || '');
      const roll = r.roll_number ?? idx + 1;
      if (tid && map[tid] === undefined) {
        map[tid] = roll;
      }
    });
    return map;
  }, [filteredTeacherRows]);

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
        category: 'Teacher Class Attendance',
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
    [filteredTeacherIds, filteredTeacherRows, teacherRollMap, loadMatrix, tQr]
  );

  return (
    <PageContainer isFullscreen={isFullscreen} className="space-y-4">
      {/* 1. Header with Breadcrumb */}
      <PageHeader
        title="Teacher Class Attendance"
        subtitle={`Track teaching staff presence and period class conduction dynamically synced with student attendance (${gregorianTitle}${isHijriEnabled ? ` • ${hijriTitle}` : ''})`}
        icon={TeacherIcon}
        actions={
          <CustomButton
            variant="secondary"
            size="sm"
            onClick={handleOpenTeacherQrCheckIn}
          >
            <QrCodeIcon className="w-4 h-4 me-1.5" />
            <span>{tQr('openQrTerminal', 'QR Check-In')}</span>
          </CustomButton>
        }
      />

      {/* 2. Top Filter Controls Bar */}
      <div className="p-4 sm:p-5 rounded-3xl theme-bg-surface border theme-border shadow-xs space-y-4">
        {/* Top Row: Date Display & Reusable Stepper */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <CalendarIcon className="w-4 h-4 theme-accent shrink-0" />
              <h2 className="text-base sm:text-lg font-bold tracking-tight theme-text-primary">
                {isFullHijriMonth ? hijriTitle : gregorianTitle}
              </h2>
            </div>

            {isFullHijriMonth ? (
              <p className="text-xs theme-accent font-medium pl-6">
                Gregorian Range: <span className="font-semibold">{gregorianTitle}</span>
              </p>
            ) : isHijriEnabled ? (
              <p className="text-xs theme-accent font-medium pl-6">
                <span className="font-semibold">{hijriTitle}</span>
              </p>
            ) : null}

            {/* Tracking Baseline Date Indicator */}
            <div className="flex items-center gap-2 flex-wrap text-xs theme-text-secondary pt-1 pl-6">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium theme-bg-sub border theme-border theme-text-secondary">
                <ClockIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
                <span>Calculated from: <strong className="theme-text-primary">{activeAcademicYear?.startDate || minDate || 'Session Start'}</strong> ({activeAcademicYear?.name || 'Active Academic Year'})</span>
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
            minBoundTooltip={`Reached start of Academic Year (${activeAcademicYear?.name || 'Active Year'})`}
            maxBoundTooltip={`Reached end of Academic Year (${activeAcademicYear?.name || 'Active Year'})`}
          />
        </div>

        {/* Bottom Row: 4 Filter Selectors */}
        <div className="border-t theme-border pt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-3.5 items-end">
          {/* Department Filter */}
          <CustomSelect
            label="Department"
            value={selectedDeptId}
            onChange={(val: string) => setSelectedDeptId(val)}
            options={[
              { value: 'ALL', label: 'All Departments' },
              ...departments.map((d) => ({ value: String(d.id), label: d.name })),
            ]}
          />

          {/* Assigned Class Filter */}
          <CustomSelect
            label="Assigned Class"
            value={selectedClassId}
            onChange={(val: string) => setSelectedClassId(val)}
            options={[
              { value: 'ALL', label: 'All Classes' },
              ...classes.map((c) => ({ value: String(c.id), label: c.name })),
            ]}
          />

          {/* Teacher Selector */}
          <TeacherSelect
            label="Assigned Teacher"
            value={selectedTeacherId}
            onChange={setSelectedTeacherId}
            allLabel="All Teachers"
            onlyTeachers={true}
          />

          {/* Date Range / Month Picker */}
          <DateRangePicker
            label="Date Range"
            minDate={minDate}
            maxDate={maxDate}
            startDate={startDate}
            endDate={endDate}
            onRangeSelect={(start: string, end: string) => {
              let safeStart = start;
              let safeEnd = end;
              if (!isAdmin && minDate && safeStart && safeStart < minDate) {
                showToast(`Selected date cannot precede the active Academic Year (${activeAcademicYear?.name || 'Active Year'}).`, 'warning');
                safeStart = minDate;
              }
              if (!isAdmin && maxDate && safeEnd && safeEnd > maxDate) {
                showToast(`Selected date cannot exceed the active Academic Year (${activeAcademicYear?.name || 'Active Year'}).`, 'warning');
                safeEnd = maxDate;
              }
              setStartDate(safeStart);
              setEndDate(safeEnd);
            }}
            onReset={handleResetDate}
            isHijriEnabled={isHijriEnabled}
            placeholder="Full Month View"
            allowAllTime={false}
          />
        </div>
      </div>

      {/* 3. Main Teacher Attendance Matrix Table */}
      <div
        className={
          isFullscreen
            ? 'flex-1 overflow-clip flex flex-col rounded-2xl theme-bg-surface border-0 shadow-md my-2'
            : 'rounded-3xl theme-bg-surface border-0 shadow-xs overflow-clip'
        }
      >
        <AttendanceTable
          daysHeader={matrixData.days_header && matrixData.days_header.length > 0 ? matrixData.days_header : enrichedDaysHeader}
          rows={filteredTeacherRows}
          idLabel="#"
          nameLabel="Teacher Name"
          descriptorLabel="Time & Period Conduction"
          descriptorIcon={TimerIcon}
          isEditing={false}
          onAdminEditCell={isAdmin ? handleAdminEditCell : undefined}
          onInspectHistory={(row: any) => {
            if (!row) return;
            openRightSidebar({
              title: 'Teacher Period Timeline & Evolution',
              subtitle: `${row.period_name || 'Class Period'} • ${row.name || 'Faculty Member'}`,
              icon: TimelineIcon,
              width: 520,
              content: (
                <ScheduleTimelineDrawer
                  item={row}
                  onClose={closeRightSidebar}
                />
              ),
            });
          }}
          isHijriEnabled={isHijriEnabled}
          onDateClick={handleOpenDayAgenda}
          isLoading={isLoading}
          emptyMessage="No teaching staff or assigned period slots found matching your filter criteria."
          calculationBaselineDate={activeAcademicYear?.startDate || minDate || 'Session Start'}
          calculationBaselineLabel="Tracking Since"
          totalCount={uniqueTeachersCount}
          totalCountLabel="Total Faculty"
          isFullscreen={isFullscreen}
          onToggleFullscreen={() => setIsFullscreen((prev: boolean) => !prev)}
          tableContainerClass={isFullscreen ? "flex-1 overflow-auto max-h-[calc(100vh-130px)] w-full scrollbar-none" : "overflow-auto max-h-[75vh] scrollbar-none"}
        />
      </div>
    </PageContainer>
  );
}
