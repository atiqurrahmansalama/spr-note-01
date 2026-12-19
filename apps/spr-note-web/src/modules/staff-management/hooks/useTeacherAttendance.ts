import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { fetchWithAuth } from '@/utils/authService';
import { getTeacherAttendanceMatrix } from '@/api/attendance';
import { attendanceTimingPolicyStore } from '@/utils/localStore';
import { getAttendanceCellTimingState } from '@/utils/attendanceTimingEngine';
import type { DayHeaderItem } from '@/components/common/AttendanceTable';

export interface TeacherDepartmentOption {
  id: string | number;
  name: string;
}

export interface TeacherClassOption {
  id: string | number;
  name: string;
  department?: string | number | { id?: string | number } | null;
  department_id?: string | number | null;
}

export interface TeacherMatrixRow {
  id?: string | number;
  teacher_id?: string | number;
  staff_id?: string | number;
  employee_id?: string | number;
  roll_number?: string | number;
  user_id?: string | number | null;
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

export interface UseTeacherAttendanceParams {
  activeTenantId?: string | null;
  selectedYear: number;
  selectedMonth: number;
  startDate: string;
  endDate: string;
  enrichedDaysHeader: DayHeaderItem[];
  isAdmin: boolean;
  selectedDeptId: string;
  selectedClassId: string;
  selectedTeacherId: string;
  showToast: (msg: string, type?: string) => void;
  t: (key: string, fallback: string, params?: Record<string, any>) => string;
}

export function useTeacherAttendance({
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
}: UseTeacherAttendanceParams) {
  const [classes, setClasses] = useState<TeacherClassOption[]>([]);
  const [departments, setDepartments] = useState<TeacherDepartmentOption[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [matrixData, setMatrixData] = useState<TeacherMatrixData>({
    days_header: [],
    teachers_matrix: [],
  });
  const [timingPolicy, setTimingPolicy] = useState<any>(() =>
    attendanceTimingPolicyStore.getPolicy(activeTenantId)
  );

  const activeReqRef = useRef<number>(0);

  // Sync timing policy reactively
  useEffect(() => {
    let mounted = true;
    setTimingPolicy(attendanceTimingPolicyStore.getPolicy(activeTenantId));
    attendanceTimingPolicyStore.fetchRemotePolicy(activeTenantId).then((res: any) => {
      if (res && mounted) setTimingPolicy(res);
    });
    const onPolicyUpdate = (e: any) => {
      if (mounted) {
        setTimingPolicy(e?.detail || attendanceTimingPolicyStore.getPolicy(activeTenantId));
      }
    };
    window.addEventListener('spr_attendance_timing_policy_updated', onPolicyUpdate);
    return () => {
      mounted = false;
      window.removeEventListener('spr_attendance_timing_policy_updated', onPolicyUpdate);
    };
  }, [activeTenantId]);

  // Load metadata (Classes, Departments)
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
    const handleTenantChanged = () => fetchMetadata();
    window.addEventListener('spr_tenant_changed', handleTenantChanged);
    return () => {
      isMounted = false;
      window.removeEventListener('spr_tenant_changed', handleTenantChanged);
    };
  }, [activeTenantId]);

  // Fetch Teacher Attendance Matrix
  const loadMatrix = useCallback(async () => {
    const reqId = ++activeReqRef.current;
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
      if (reqId === activeReqRef.current) {
        setMatrixData(res || { days_header: [], teachers_matrix: [] });
      }
    } catch (err) {
      if (reqId === activeReqRef.current) {
        console.error('Failed to load teacher attendance matrix:', err);
        showToast(
          t('teacherAttendance.loadError', 'Could not load teacher class attendance data.'),
          'error'
        );
      }
    } finally {
      if (reqId === activeReqRef.current) {
        setIsLoading(false);
      }
    }
  }, [
    selectedYear,
    selectedMonth,
    startDate,
    endDate,
    selectedDeptId,
    selectedClassId,
    selectedTeacherId,
    showToast,
    t,
  ]);

  useEffect(() => {
    loadMatrix();
  }, [loadMatrix]);

  useEffect(() => {
    const handleSync = () => loadMatrix();
    window.addEventListener('spr_attendance_updated', handleSync);
    window.addEventListener('spr_tenant_changed', handleSync);
    window.addEventListener('spr_universal_sync_completed', handleSync);
    return () => {
      window.removeEventListener('spr_attendance_updated', handleSync);
      window.removeEventListener('spr_tenant_changed', handleSync);
      window.removeEventListener('spr_universal_sync_completed', handleSync);
    };
  }, [loadMatrix]);

  const resolvedDaysHeader = useMemo(
    () =>
      matrixData.days_header && matrixData.days_header.length > 0
        ? matrixData.days_header
        : enrichedDaysHeader,
    [matrixData.days_header, enrichedDaysHeader]
  );

  // Enrich rows ONCE (Single Source of Truth precomputed daily_statuses + totals)
  const enrichedTeacherRows = useMemo(() => {
    const rawRows = matrixData.teachers_matrix || [];
    const nowDate = new Date();

    return rawRows.map((row) => {
      const dailyStatuses: Record<string, any> = { ...(row.daily_statuses || {}) };
      let pCount = 0;
      let lCount = 0;
      let aCount = 0;
      let lvCount = 0;
      let holCount = 0;

      resolvedDaysHeader.forEach((d: DayHeaderItem) => {
        const fullDateStr =
          d.date ||
          `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`;
        const isOff = Boolean(d.is_holiday || d.is_disabled);

        if (isOff) {
          holCount += 1;
          dailyStatuses[fullDateStr] = null;
          if (d.day !== undefined) dailyStatuses[d.day] = null;
        } else {
          const rawCell = dailyStatuses[fullDateStr] ?? (d.day !== undefined ? dailyStatuses[d.day] : '');
          const rawStatus = typeof rawCell === 'object' ? rawCell?.status || '' : rawCell || '';

          const teacherJoiningDate =
            row.joining_date || row.hire_date || (row.created_at ? row.created_at.slice(0, 10) : null);
          const timingState = getAttendanceCellTimingState({
            moduleType: 'TEACHER_CLASS',
            targetDate: fullDateStr,
            startTime: row.start_time || '08:00',
            endTime: row.end_time || '08:45',
            policy: timingPolicy,
            isAdmin,
            currentStatus: rawStatus && rawStatus !== 'NOT_APPLICABLE' ? rawStatus : '',
            effectiveStartDate: teacherJoiningDate,
            nowDate,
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
            dailyStatuses[fullDateStr] =
              typeof rawCell === 'object' && rawCell !== null
                ? { ...rawCell, status: effectiveStatus }
                : effectiveStatus;
            if (d.day !== undefined) dailyStatuses[d.day] = dailyStatuses[fullDateStr];
          }

          if (effectiveStatus === 'PRESENT') pCount += 1;
          else if (effectiveStatus === 'LATE') lCount += 1;
          else if (effectiveStatus === 'ABSENT') aCount += 1;
          else if (effectiveStatus === 'ON_LEAVE' || effectiveStatus === 'LEAVE') lvCount += 1;
        }
      });

      const totalRecorded = pCount + lCount + aCount + lvCount;
      const effectivePresent = pCount + lCount;
      const conductionRate =
        totalRecorded > 0 ? Math.round((effectivePresent / totalRecorded) * 100) : 100;

      return {
        ...row,
        period_name:
          row.period_name ||
          row.subject_name ||
          row.slot_name ||
          t('teacherAttendance.classPeriodFallback', 'Class Period'),
        time: row.start_time ? `${row.start_time} – ${row.end_time || ''}` : row.schedule_time,
        effective_from: row.effective_from || row.joining_date || t('teacherAttendance.sessionStart', 'Session Start'),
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
  }, [matrixData.teachers_matrix, resolvedDaysHeader, selectedYear, selectedMonth, timingPolicy, isAdmin, t]);

  const filteredTeacherRows = useMemo(() => {
    let rows = enrichedTeacherRows;
    if (selectedTeacherId && selectedTeacherId !== 'ALL') {
      const targetIds = new Set(
        String(selectedTeacherId)
          .split(',')
          .map((id) => id.trim())
          .filter((id) => id && id !== 'ALL')
      );
      if (targetIds.size > 0) {
        rows = rows.filter(
          (r) =>
            targetIds.has(String(r.teacher_id)) ||
            (r.user_id !== undefined && r.user_id !== null && targetIds.has(String(r.user_id))) ||
            targetIds.has(String(r.id))
        );
      }
    }
    return rows;
  }, [enrichedTeacherRows, selectedTeacherId]);

  const uniqueTeachersCount = useMemo(() => {
    const set = new Set<string>();
    (filteredTeacherRows || []).forEach((r) => {
      if (r.teacher_id) set.add(String(r.teacher_id));
      else if (r.id) set.add(String(r.id));
    });
    return set.size || matrixData.total_teachers || filteredTeacherRows.length;
  }, [filteredTeacherRows, matrixData.total_teachers]);

  const filteredTeacherIds = useMemo(
    () =>
      Array.from(
        new Set(
          (enrichedTeacherRows || [])
            .map((r) => String(r.teacher_id || r.staff_id || r.id))
            .filter(Boolean)
        )
      ),
    [enrichedTeacherRows]
  );

  const teacherRollMap = useMemo(() => {
    const map: Record<string, string | number> = {};
    (filteredTeacherRows || []).forEach((r, idx) => {
      const tid = String(r.teacher_id || r.staff_id || r.id || '');
      const roll = r.roll_number ?? idx + 1;
      if (tid && map[tid] === undefined) {
        map[tid] = roll;
      }
    });
    return map;
  }, [filteredTeacherRows]);

  const handleExportCsv = useCallback(() => {
    if (!filteredTeacherRows.length || !resolvedDaysHeader.length) {
      showToast(
        t('teacherAttendance.noExportData', 'No teacher attendance records available to export.'),
        'warning'
      );
      return;
    }

    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const dateCols = resolvedDaysHeader.map(
      (d) =>
        d.date ||
        `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(d.day || 1).padStart(2, '0')}`
    );

    const headers = [
      t('teacherAttendance.csvEmpId', 'ID'),
      t('teacherAttendance.csvTeacherName', 'Teacher Name'),
      t('teacherAttendance.csvClass', 'Class'),
      t('teacherAttendance.csvPeriod', 'Period'),
      ...dateCols,
      t('teacherAttendance.csvPresent', 'Present'),
      t('teacherAttendance.csvLate', 'Late'),
      t('teacherAttendance.csvAbsent', 'Absent'),
      t('teacherAttendance.csvLeave', 'Leave'),
      t('teacherAttendance.csvRate', 'Rate %'),
    ];

    const lines = [headers.map(esc).join(',')];
    filteredTeacherRows.forEach((row, idx) => {
      const dayCells = dateCols.map((dKey) => {
        const cell = row.daily_statuses?.[dKey];
        return typeof cell === 'object' ? cell?.status || '—' : cell || '—';
      });
      const cells = [
        row.employee_id || row.roll_number || idx + 1,
        row.name || '',
        row.class_name || '',
        `${row.period_name || ''}${row.time ? ` (${row.time})` : ''}`,
        ...dayCells,
        row.totals.present,
        row.totals.late,
        row.totals.absent,
        row.totals.on_leave,
        `${row.totals.conduction_rate}%`,
      ];
      lines.push(cells.map(esc).join(','));
    });

    const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `teacher_attendance_${selectedYear}_${selectedMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    showToast(
      t('teacherAttendance.csvExported', 'Teacher attendance CSV exported ({{count}} rows).', {
        count: filteredTeacherRows.length,
      }),
      'success'
    );
  }, [filteredTeacherRows, resolvedDaysHeader, selectedYear, selectedMonth, showToast, t]);

  return {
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
  };
}
