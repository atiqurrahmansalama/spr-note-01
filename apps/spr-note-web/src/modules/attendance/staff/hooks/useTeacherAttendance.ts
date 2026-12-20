import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { getTeacherAttendanceMatrix } from '@/api/attendance';
import { attendanceTimingPolicyStore, periodCategoriesStore } from '@/utils/localStore';
import { getAttendanceCellTimingState } from '@/utils/attendanceTimingEngine';
import { getLocalizedValue } from '@/i18n/localizedEntity';
import { useTranslation } from '@/i18n';
import type { AttendanceSlotItem, DayHeaderItem } from '@/modules/attendance/shared';
import { useAttendanceMetadata } from '@/modules/attendance/shared/hooks/useAttendanceMetadata';
import { formatClassPeriodShortName } from '@/modules/attendance/shared/hooks/useStudentRegisterMatrix';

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
  serial_number?: string | number;
  user_id?: string | number | null;
  name?: string;
  bangla_name?: string;
  phone_number?: string;
  class_id?: string | number;
  class_name?: string;
  section_id?: string | number | null;
  section_name?: string;
  group_id?: string | number | null;
  period_name?: string;
  period_name_i18n?: Record<string, string>;
  period_order?: number | null;
  period_slot_id?: string | null;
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
  has_history?: boolean;
  period_count?: number;
  checkpoint_count?: number;
  daily_statuses?: Record<string, any>;
  totals?: {
    present: number;
    late: number;
    absent: number;
    on_leave: number;
    holiday_excused: number;
    total_recorded: number;
    conduction_rate: number;
    attendance_rate: number;
  };
  [key: string]: any;
}

export interface TeacherMatrixData {
  days_header?: DayHeaderItem[];
  teachers_matrix?: TeacherMatrixRow[];
  periods?: AttendanceSlotItem[];
  total_teachers?: number;
}

export interface UseTeacherAttendanceParams {
  activeTenantId?: string | null;
  selectedYear: number;
  selectedMonth: number;
  startDate: string;
  endDate: string;
  academicYearName?: string;
  academicYearStart?: string;
  academicYearEnd?: string;
  enrichedDaysHeader: DayHeaderItem[];
  isAdmin: boolean;
  selectedDeptId: string;
  selectedClassId: string;
  selectedSectionId: string;
  selectedSlotId: string;
  selectedTeacherId: string;
  slots: AttendanceSlotItem[];
  slotsLoaded: boolean;
  requireConfiguredSlots?: boolean;
  onSlotsDiscovered?: (discovered: AttendanceSlotItem[]) => void;
  showToast: (msg: string, type?: string) => void;
  t: (key: string, fallback: string, params?: Record<string, any>) => string;
}

export function useTeacherAttendance({
  activeTenantId,
  selectedYear,
  selectedMonth,
  startDate,
  endDate,
  academicYearName = '',
  academicYearStart = '',
  academicYearEnd = '',
  enrichedDaysHeader,
  isAdmin,
  selectedDeptId,
  selectedClassId,
  selectedSectionId,
  selectedSlotId,
  selectedTeacherId,
  slots,
  slotsLoaded,
  requireConfiguredSlots = true,
  onSlotsDiscovered,
  showToast,
  t,
}: UseTeacherAttendanceParams) {
  const { language } = useTranslation('common');
  const { departments, classes, sections, groups, teachers, metadataLoaded } =
    useAttendanceMetadata(activeTenantId, { includeTeachers: true });

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [matrixData, setMatrixData] = useState<TeacherMatrixData>({
    days_header: [],
    teachers_matrix: [],
  });
  const [timingPolicy, setTimingPolicy] = useState<any>(() =>
    attendanceTimingPolicyStore.getPolicy(activeTenantId)
  );

  const activeReqRef = useRef<number>(0);
  const slotsRef = useRef<AttendanceSlotItem[]>(slots);
  slotsRef.current = slots;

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

  // Fetch Teacher Class Conduction Matrix
  const loadMatrix = useCallback(async () => {
    if (!metadataLoaded) return;

    if (requireConfiguredSlots && slotsLoaded && slotsRef.current.length === 0) {
      setIsLoading(false);
      setMatrixData({
        days_header: enrichedDaysHeader || [],
        teachers_matrix: [],
        periods: [],
        total_teachers: 0,
      });
      return;
    }

    const reqId = ++activeReqRef.current;
    setIsLoading(true);
    try {
      const excludedCategories =
        periodCategoriesStore.getAttendanceExcludedCategoryCodes(activeTenantId);

      const params: Record<string, any> = {
        institution_id: activeTenantId || undefined,
        year: selectedYear,
        month: selectedMonth,
        academic_year: academicYearName || undefined,
        ay_start: academicYearStart || undefined,
        ay_end: academicYearEnd || undefined,
        excluded_slot_types:
          excludedCategories.length > 0 ? excludedCategories.join(',') : undefined,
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
      if (selectedSectionId && selectedSectionId !== 'ALL') {
        params.section_id = selectedSectionId;
      }
      if (selectedSlotId && selectedSlotId !== 'ALL') {
        params.period_slot_id = selectedSlotId;
      }
      if (selectedTeacherId && selectedTeacherId !== 'ALL') {
        params.teacher_id = selectedTeacherId;
      }

      // Extract deduplicated teacher-period assignments configured in Class Routine so Teacher
      // Class Conduction syncs seamlessly with both Period Slots and Weekly Class Routines.
      const routineAssignments: Array<Record<string, any>> = [];
      try {
        const rawRoutine = localStorage.getItem(`spr_class_routines_${activeTenantId || 'default'}_v1`);
        const entries = rawRoutine ? JSON.parse(rawRoutine) : [];
        if (Array.isArray(entries)) {
          const seenPairs = new Set<string>();
          for (const entry of entries) {
            const pId = entry?.periodId ? String(entry.periodId) : '';
            const tId = entry?.teacherId ? String(entry.teacherId) : '';
            if (!pId || !tId) continue;
            const pairKey = `${pId}__${tId}__${entry.classId || ''}__${entry.sectionId || ''}`;
            if (seenPairs.has(pairKey)) continue;
            seenPairs.add(pairKey);
            routineAssignments.push({
              period_slot_id: pId,
              period_order: entry.periodNumber || null,
              class_id: entry.classId || null,
              section_id: entry.sectionId && entry.sectionId !== 'ALL' ? entry.sectionId : null,
              teacher_id: tId,
              subject_name: entry.subjectName || '',
            });
          }
        }
      } catch {}

      const res = await getTeacherAttendanceMatrix(params, routineAssignments);
      if (reqId === activeReqRef.current) {
        setMatrixData(res || { days_header: [], teachers_matrix: [] });
      }
    } catch (err) {
      if (reqId === activeReqRef.current) {
        console.error('Failed to load teacher class attendance matrix:', err);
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
    metadataLoaded,
    requireConfiguredSlots,
    slotsLoaded,
    activeTenantId,
    selectedYear,
    selectedMonth,
    startDate,
    endDate,
    academicYearName,
    academicYearStart,
    academicYearEnd,
    selectedDeptId,
    selectedClassId,
    selectedSectionId,
    selectedSlotId,
    selectedTeacherId,
    enrichedDaysHeader,
    onSlotsDiscovered,
    showToast,
    t,
  ]);

  useEffect(() => {
    void loadMatrix();
  }, [loadMatrix]);

  const prevSlotsLenRef = useRef<number>(slots.length);
  useEffect(() => {
    const prevLen = prevSlotsLenRef.current;
    prevSlotsLenRef.current = slots.length;
    if (requireConfiguredSlots && prevLen === 0 && slots.length > 0) {
      void loadMatrix();
    }
  }, [requireConfiguredSlots, slots.length, loadMatrix]);

  useEffect(() => {
    const handleSync = () => void loadMatrix();
    window.addEventListener('spr_attendance_updated', handleSync);
    window.addEventListener('spr_period_slots_updated', handleSync);
    window.addEventListener('spr_class_routines_updated', handleSync);
    window.addEventListener('spr_tenant_changed', handleSync);
    window.addEventListener('spr_universal_sync_completed', handleSync);
    return () => {
      window.removeEventListener('spr_attendance_updated', handleSync);
      window.removeEventListener('spr_period_slots_updated', handleSync);
      window.removeEventListener('spr_class_routines_updated', handleSync);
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

  // Enrich rows ONCE (Single Source of Truth precomputed daily_statuses + ordinal period slot labels)
  const enrichedTeacherRows = useMemo<TeacherMatrixRow[]>(() => {
    const rawRows = matrixData.teachers_matrix || [];
    const nowDate = new Date();
    const slotOrderMap = new Map<string, number>();
    [...(slots || []), ...(matrixData?.periods || [])].forEach((sl: any) => {
      const ord = Number(sl?.order ?? sl?.period_order);
      if (sl?.id !== undefined && Number.isFinite(ord) && ord > 0) {
        slotOrderMap.set(String(sl.id), ord);
      }
    });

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
          const rawCell =
            dailyStatuses[fullDateStr] ?? (d.day !== undefined ? dailyStatuses[d.day] : '');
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

      const localizedPeriodName =
        getLocalizedValue(row.period_name_i18n, language) || row.period_name || '';
      const resolvedOrder =
        row.period_order ??
        (row.period_slot_id ? slotOrderMap.get(String(row.period_slot_id)) : null) ??
        null;

      return {
        ...row,
        period_name: formatClassPeriodShortName(localizedPeriodName, resolvedOrder),
        slot_context: [row.class_name, row.section_name].filter(Boolean).join(' • '),
        time: undefined,
        effective_from:
          row.effective_from || row.joining_date || t('teacherAttendance.sessionStart', 'Session Start'),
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
  }, [
    matrixData.teachers_matrix,
    matrixData?.periods,
    slots,
    resolvedDaysHeader,
    selectedYear,
    selectedMonth,
    timingPolicy,
    isAdmin,
    language,
    t,
  ]);

  const filteredTeacherRows = useMemo<TeacherMatrixRow[]>(() => {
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

    if (selectedSlotId && selectedSlotId !== 'ALL') {
      const selectedSlotIds = String(selectedSlotId)
        .split(',')
        .map((id) => id.trim())
        .filter((id) => id && id !== 'ALL');
      if (selectedSlotIds.length > 0) {
        const selectedSlotSet = new Set(selectedSlotIds);
        const targetNormNames = new Set(
          selectedSlotIds
            .map((sid) => {
              const sl = (slots || []).find((s) => String(s.id) === sid);
              return sl ? formatClassPeriodShortName(sl.name, sl.order ?? sl.period_order).toLowerCase() : '';
            })
            .filter(Boolean)
        );
        rows = rows.filter(
          (r) =>
            (r.period_slot_id && selectedSlotSet.has(String(r.period_slot_id))) ||
            (r.period_name && targetNormNames.has(String(r.period_name).toLowerCase()))
        );
      }
    }

    // Recompute period_count & serial_number cleanly after all filters
    const teacherSeqMap = new Map<string, number>();
    const teacherRowCountMap = new Map<string, number>();
    let seq = 0;
    rows.forEach((r) => {
      const tKey = String(r.teacher_id || r.id || '');
      if (!teacherSeqMap.has(tKey)) {
        seq += 1;
        teacherSeqMap.set(tKey, seq);
      }
      teacherRowCountMap.set(tKey, (teacherRowCountMap.get(tKey) || 0) + 1);
    });

    return rows.map((r) => {
      const tKey = String(r.teacher_id || r.id || '');
      const span = teacherRowCountMap.get(tKey) || 1;
      return {
        ...r,
        serial_number: teacherSeqMap.get(tKey) || r.serial_number,
        period_count: span,
        checkpoint_count: span,
      };
    });
  }, [enrichedTeacherRows, selectedTeacherId, selectedSlotId, slots]);

  const uniqueTeachersCount = useMemo(() => {
    const set = new Set<string>();
    (filteredTeacherRows || []).forEach((r) => {
      if (r.teacher_id) set.add(String(r.teacher_id));
      else if (r.id) set.add(String(r.id));
    });
    return set.size;
  }, [filteredTeacherRows]);

  const filteredTeacherIds = useMemo(
    () =>
      Array.from(
        new Set(
          (filteredTeacherRows || [])
            .map((r) => String(r.teacher_id || r.staff_id || r.id))
            .filter(Boolean)
        )
      ),
    [filteredTeacherRows]
  );

  const teacherRollMap = useMemo(() => {
    const map: Record<string, string | number> = {};
    (filteredTeacherRows || []).forEach((r, idx) => {
      const tid = String(r.teacher_id || r.staff_id || r.id || '');
      const roll = r.serial_number ?? r.roll_number ?? idx + 1;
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
        row.employee_id || row.serial_number || row.roll_number || idx + 1,
        row.name || '',
        row.class_name || '',
        `${row.period_name || ''}${row.start_time ? ` (${row.start_time} - ${row.end_time || '--:--'})` : ''}`,
        ...dayCells,
        row.totals?.present ?? 0,
        row.totals?.late ?? 0,
        row.totals?.absent ?? 0,
        row.totals?.on_leave ?? 0,
        `${row.totals?.conduction_rate ?? 0}%`,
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
  };
}
