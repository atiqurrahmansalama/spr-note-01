import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  getStaffList,
  getStaffAttendance,
  bulkPunchAttendance,
  saveSingleStaffAttendance,
} from '@/api/staff';
import {
  enqueueMutation,
  getOutboxPendingCount,
  processUniversalOutbox,
} from '@/offline';
import { getAttendanceCellTimingState } from '@/utils/attendanceTimingEngine';
import { attendanceTimingPolicyStore } from '@/utils/localStore';
import type { DayHeaderItem, AttendanceRowItem } from '@/modules/attendance/shared';

export interface StaffRosterItem {
  id: string;
  user_id?: string | number | null;
  employee_id?: string | number | null;
  full_name?: string;
  name?: string;
  name_en?: string;
  name_bn?: string;
  name_ar?: string;
  name_ur?: string;
  name_i18n?: Record<string, string>;
  designation?: string;
  staff_type?: string;
  department?: string | { id?: string | number; name?: string } | null;
  department_id?: string | number | null;
  department_name?: string | null;
  joining_date?: string | null;
  phone_number?: string | null;
  is_active?: boolean;
  is_deleted?: boolean;
  [key: string]: any;
}

export interface StaffDailyRecordEntry {
  id?: string | number;
  status: string;
  in_time?: string | null;
  out_time?: string | null;
  remarks?: string;
}

export interface StaffCellMeta {
  timingState?: any;
  record?: StaffDailyRecordEntry | null;
}

export interface StaffDailyRowItem extends AttendanceRowItem {
  id: string;
  user_id?: string | number | null;
  employee_id: string | number;
  name: string;
  sub_title: string;
  name_i18n?: Record<string, string>;
  staff_designation: string;
  staff_category_label: string;
  department_name: string;
  schedule_time: string;
  role_title: string;
  staff_type: string;
  joining_date: string | null;
  phone_number?: string | null;
  daily_statuses: Record<string, any>;
  record_ids: Record<string, string | number | undefined>;
  cell_meta: Record<string, StaffCellMeta>;
  totals: {
    present: number;
    absent: number;
    late: number;
    on_leave: number;
    total_recorded: number;
    attendance_rate: number;
  };
}

export interface UseStaffDailyAttendanceParams {
  activeTenantId?: string | null;
  academicYearName?: string | null;
  startDate: string;
  endDate: string;
  enrichedDaysHeader: DayHeaderItem[];
  isAdmin: boolean;
  userProfile: Record<string, any>;
  departmentFilter: string;
  roleFilter: string;
  staffMemberFilter: string;
  language: string;
  showToast: (msg: string, type?: string) => void;
  t: (key: string, fallback: string, params?: Record<string, any>) => string;
}

const STATUS_CYCLE = ['PRESENT', 'ABSENT', 'LATE', 'ON_LEAVE'] as const;

export function normalizeMultiFilterValue(
  nextVal: string | string[] | null | undefined,
  prevVal: string,
  allValue = 'ALL'
): string {
  if (!Array.isArray(nextVal)) {
    const str = String(nextVal ?? '').trim();
    return str || allValue;
  }
  const clean = nextVal
    .map(String)
    .map((s) => s.trim())
    .filter(Boolean);
  if (clean.length === 0) return allValue;
  if (clean.includes(allValue)) {
    const prevParts =
      prevVal && prevVal !== allValue ? prevVal.split(',').filter(Boolean) : [];
    if (prevParts.length > 0) return allValue;
    const withoutAll = clean.filter((v) => v !== allValue);
    return withoutAll.length > 0 ? withoutAll.join(',') : allValue;
  }
  return clean.join(',');
}

function parseFilterSet(raw: string): Set<string> {
  if (!raw || raw === 'ALL') return new Set<string>();
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s && s !== 'ALL')
  );
}

function resolveStaffDepartmentId(staff: StaffRosterItem): string {
  if (staff.department_id) return String(staff.department_id);
  if (staff.department && typeof staff.department === 'object') {
    return staff.department.id ? String(staff.department.id) : '';
  }
  return staff.department ? String(staff.department) : '';
}

function resolveStaffDepartmentName(staff: StaffRosterItem): string {
  if (staff.department_name) return staff.department_name;
  if (staff.department && typeof staff.department === 'object' && staff.department.name) {
    return staff.department.name;
  }
  return '';
}

function resolveStaffCategory(staff: StaffRosterItem): 'TEACHING' | 'GENERAL' {
  const explicit = String(staff.staff_type || '').toUpperCase();
  if (explicit === 'TEACHING') return 'TEACHING';
  if (explicit === 'GENERAL' || explicit === 'ADMIN' || explicit === 'SUPPORT') return 'GENERAL';
  const desig = String(staff.designation || '').toLowerCase();
  if (
    desig.includes('teacher') ||
    desig.includes('ustadh') ||
    desig.includes('muallim') ||
    desig.includes('qari') ||
    desig.includes('faculty')
  ) {
    return 'TEACHING';
  }
  return 'GENERAL';
}

function resolveStaffDisplayName(staff: StaffRosterItem, lang: string): string {
  if (staff.name_i18n && typeof staff.name_i18n === 'object' && staff.name_i18n[lang]) {
    return staff.name_i18n[lang];
  }
  if (lang === 'bn' && staff.name_bn) return staff.name_bn;
  if (lang === 'ar' && staff.name_ar) return staff.name_ar;
  if (lang === 'ur' && staff.name_ur) return staff.name_ur;
  return staff.full_name || staff.name_en || staff.name || 'Unknown Staff';
}

function buildRecordKey(staffId: string | number, dateStr: string): string {
  return `${String(staffId)}__${dateStr}`;
}

export function useStaffDailyAttendance({
  activeTenantId,
  academicYearName = '',
  startDate,
  endDate,
  enrichedDaysHeader,
  isAdmin,
  userProfile,
  departmentFilter,
  roleFilter,
  staffMemberFilter,
  language,
  showToast,
  t,
}: UseStaffDailyAttendanceParams) {
  const cacheKey = useMemo(
    () => `spr_staff_daily_att_cache_${activeTenantId || 'default'}_${academicYearName || 'active'}`,
    [activeTenantId, academicYearName]
  );

  const [staffList, setStaffList] = useState<StaffRosterItem[]>(() => {
    try {
      const raw = localStorage.getItem(cacheKey);
      const parsed = raw ? JSON.parse(raw) : null;
      return Array.isArray(parsed?.staffList) ? parsed.staffList : [];
    } catch {
      return [];
    }
  });

  const [recordsMap, setRecordsMap] = useState<Record<string, StaffDailyRecordEntry>>(() => {
    try {
      const raw = localStorage.getItem(cacheKey);
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed?.recordsMap && typeof parsed.recordsMap === 'object' ? parsed.recordsMap : {};
    } catch {
      return {};
    }
  });

  const [isLoading, setIsLoading] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem(cacheKey);
      const parsed = raw ? JSON.parse(raw) : null;
      return !(Array.isArray(parsed?.staffList) && parsed.staffList.length > 0);
    } catch {
      return true;
    }
  });
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  const [timingPolicy, setTimingPolicy] = useState<any>(() =>
    attendanceTimingPolicyStore.getPolicy(activeTenantId)
  );

  const activeRequestRef = useRef<number>(0);
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;
  const tRef = useRef(t);
  tRef.current = t;
  const staffCountRef = useRef(staffList.length);
  staffCountRef.current = staffList.length;
  const recordsMapRef = useRef(recordsMap);
  recordsMapRef.current = recordsMap;

  // Sync timing policy reactively
  useEffect(() => {
    let mounted = true;
    attendanceTimingPolicyStore.fetchRemotePolicy(activeTenantId).then((res: any) => {
      if (res && mounted) setTimingPolicy(res);
    });
    const onPolicyUpdate = (e: any) => {
      if (mounted) {
        setTimingPolicy(e.detail || attendanceTimingPolicyStore.getPolicy(activeTenantId));
      }
    };
    window.addEventListener('spr_attendance_timing_policy_updated', onPolicyUpdate);
    return () => {
      mounted = false;
      window.removeEventListener('spr_attendance_timing_policy_updated', onPolicyUpdate);
    };
  }, [activeTenantId]);

  // Reset in-memory state immediately when switching tenants
  useEffect(() => {
    try {
      const raw = localStorage.getItem(cacheKey);
      const parsed = raw ? JSON.parse(raw) : null;
      setStaffList(Array.isArray(parsed?.staffList) ? parsed.staffList : []);
      setRecordsMap(
        parsed?.recordsMap && typeof parsed.recordsMap === 'object' ? parsed.recordsMap : {}
      );
    } catch {
      setStaffList([]);
      setRecordsMap({});
    }
  }, [cacheKey]);

  const persistLocalCache = useCallback(
    (nextStaff: StaffRosterItem[], nextRecords: Record<string, StaffDailyRecordEntry>) => {
      try {
        localStorage.setItem(
          cacheKey,
          JSON.stringify({ staffList: nextStaff, recordsMap: nextRecords })
        );
      } catch {}
    },
    [cacheKey]
  );

  // Outbox count tracking (strictly scoped to attendance modules & normalized tenant)
  const outboxTenantId = useMemo(
    () => (activeTenantId && activeTenantId !== 'ALL' ? String(activeTenantId) : undefined),
    [activeTenantId]
  );

  const refreshPendingOutbox = useCallback(() => {
    getOutboxPendingCount(outboxTenantId, ['attendance', 'attendance_qr', 'staff_attendance'])
      .then(setPendingSyncCount)
      .catch(() => {});
  }, [outboxTenantId]);

  useEffect(() => {
    refreshPendingOutbox();
    const handleOutboxEvt = () => refreshPendingOutbox();
    window.addEventListener('spr_outbox_mutation_enqueued', handleOutboxEvt);
    window.addEventListener('spr_outbox_mutation_synced', handleOutboxEvt);
    window.addEventListener('spr_universal_sync_completed', handleOutboxEvt);
    return () => {
      window.removeEventListener('spr_outbox_mutation_enqueued', handleOutboxEvt);
      window.removeEventListener('spr_outbox_mutation_synced', handleOutboxEvt);
      window.removeEventListener('spr_universal_sync_completed', handleOutboxEvt);
    };
  }, [refreshPendingOutbox]);

  // Fetch roster + attendance from backend (stable callback — never loops on t/showToast identity)
  const loadData = useCallback(async () => {
    if (!startDate || !endDate) {
      setIsLoading(false);
      return;
    }
    const reqId = ++activeRequestRef.current;
    setIsLoading((prev) => prev && staffCountRef.current === 0);

    try {
      const [staffRes, attRes] = await Promise.all([
        getStaffList({ page_size: 500, is_active: true }),
        getStaffAttendance({ start_date: startDate, end_date: endDate, page_size: 2000 }),
      ]);

      if (reqId !== activeRequestRef.current) return;

      const normalizedStaff: StaffRosterItem[] = Array.isArray(staffRes)
        ? staffRes
        : Array.isArray(staffRes?.results)
        ? staffRes.results
        : [];
      const activeStaff = normalizedStaff.filter((s) => !s.is_deleted && s.is_active !== false);

      const attRows: any[] = Array.isArray(attRes)
        ? attRes
        : Array.isArray(attRes?.results)
        ? attRes.results
        : [];

      const fetchedRecords: Record<string, StaffDailyRecordEntry> = {};
      for (const rec of attRows) {
        if (!rec?.staff || !rec?.date) continue;
        fetchedRecords[buildRecordKey(rec.staff, rec.date)] = {
          id: rec.id,
          status: rec.status || 'PRESENT',
          in_time: rec.in_time || null,
          out_time: rec.out_time || null,
          remarks: rec.remarks || '',
        };
      }

      const merged = { ...recordsMapRef.current, ...fetchedRecords };
      recordsMapRef.current = merged;
      setRecordsMap(merged);
      setStaffList(activeStaff);
      persistLocalCache(activeStaff, merged);
    } catch (err) {
      if (reqId === activeRequestRef.current) {
        console.warn('[useStaffDailyAttendance] Fetch error, preserving cached data:', err);
        showToastRef.current(
          tRef.current(
            'dailyAttendance.loadError',
            'Failed to load staff attendance register. Using cached data where available.'
          ),
          'warning'
        );
      }
    } finally {
      if (reqId === activeRequestRef.current) {
        setIsLoading(false);
      }
    }
  }, [startDate, endDate, persistLocalCache]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const onReload = () => loadData();
    window.addEventListener('spr_universal_sync_completed', onReload);
    window.addEventListener('online', onReload);
    window.addEventListener('spr_tenant_changed', onReload);
    return () => {
      window.removeEventListener('spr_universal_sync_completed', onReload);
      window.removeEventListener('online', onReload);
      window.removeEventListener('spr_tenant_changed', onReload);
    };
  }, [loadData]);

  // Pre-filter eligible staff list by Department & Role (also powers dynamic Staff Member dropdown)
  const deptAndRoleFilteredStaff = useMemo(() => {
    const deptSet = parseFilterSet(departmentFilter);
    const roleSet = parseFilterSet(roleFilter);

    return staffList.filter((s) => {
      if (deptSet.size > 0 && !deptSet.has(resolveStaffDepartmentId(s))) {
        return false;
      }
      if (roleSet.size > 0 && !roleSet.has(resolveStaffCategory(s))) {
        return false;
      }
      return true;
    });
  }, [staffList, departmentFilter, roleFilter]);

  const filteredStaff = useMemo(() => {
    const staffSet = parseFilterSet(staffMemberFilter);
    if (staffSet.size === 0) return deptAndRoleFilteredStaff;
    return deptAndRoleFilteredStaff.filter((s) => staffSet.has(String(s.id)));
  }, [deptAndRoleFilteredStaff, staffMemberFilter]);

  const staffSelectOptions = useMemo(
    () =>
      deptAndRoleFilteredStaff.map((s) => ({
        value: String(s.id),
        label: `${resolveStaffDisplayName(s, language)}${s.employee_id ? ` (${s.employee_id})` : ''}`,
      })),
    [deptAndRoleFilteredStaff, language]
  );

  // Single Source of Truth precomputed matrix rows for AttendanceTable (O(1) cell reads)
  const staffRows: StaffDailyRowItem[] = useMemo(() => {
    const nowDate = new Date();
    const startTime = timingPolicy?.staff_duty_start_time || '08:00';
    const endTime = timingPolicy?.staff_duty_end_time || '17:00';

    return filteredStaff.map((staff) => {
      const daily_statuses: Record<string, any> = {};
      const record_ids: Record<string, string | number | undefined> = {};
      const cell_meta: Record<string, StaffCellMeta> = {};

      let present = 0;
      let absent = 0;
      let late = 0;
      let on_leave = 0;
      let total_recorded = 0;

      for (const dh of enrichedDaysHeader) {
        const dStr = dh.date;
        if (!dStr) continue;

        const key = buildRecordKey(staff.id, dStr);
        const rawRec = recordsMap[key] || null;
        if (rawRec?.id) {
          record_ids[dStr] = rawRec.id;
        }

        const isHolidayOrWeekend = Boolean(dh.is_holiday || dh.is_weekend || dh.is_disabled);
        const timingState = getAttendanceCellTimingState({
          moduleType: 'STAFF',
          targetDate: dStr,
          startTime,
          endTime,
          policy: timingPolicy,
          isAdmin,
          currentStatus: rawRec?.status || '',
          effectiveStartDate: staff.joining_date || null,
          nowDate,
        });

        cell_meta[dStr] = { timingState, record: rawRec };

        let resolvedStatus = rawRec?.status || '';
        if (!resolvedStatus) {
          if (timingState.state === 'BEFORE_ONBOARDING') {
            resolvedStatus = 'NOT_APPLICABLE';
          } else if (isHolidayOrWeekend) {
            resolvedStatus = 'HOLIDAY';
          } else if (timingState.displayStatus) {
            resolvedStatus = timingState.displayStatus;
          }
        }

        if (resolvedStatus) {
          daily_statuses[dStr] = rawRec
            ? {
                status: resolvedStatus,
                in_time: rawRec.in_time,
                out_time: rawRec.out_time,
                remarks: rawRec.remarks,
              }
            : resolvedStatus;

          if (resolvedStatus === 'PRESENT') {
            present += 1;
            total_recorded += 1;
          } else if (resolvedStatus === 'ABSENT') {
            absent += 1;
            total_recorded += 1;
          } else if (resolvedStatus === 'LATE') {
            late += 1;
            total_recorded += 1;
          } else if (resolvedStatus === 'ON_LEAVE' || resolvedStatus === 'LEAVE') {
            on_leave += 1;
            total_recorded += 1;
          }
        }
      }

      const attendance_rate =
        total_recorded > 0 ? Math.round(((present + late) / total_recorded) * 100) : 0;

      const categoryKey = resolveStaffCategory(staff);
      const categoryLabel =
        categoryKey === 'TEACHING'
          ? t('dailyAttendance.teachingStaff', 'Teaching Staff')
          : t('dailyAttendance.generalStaff', 'General & Admin Staff');
      const roleLabel = staff.designation ? String(staff.designation).trim() : '';

      return {
        id: String(staff.id),
        user_id: staff.user_id ?? null,
        employee_id: staff.employee_id || '—',
        name: resolveStaffDisplayName(staff, language),
        sub_title: staff.employee_id ? String(staff.employee_id) : '—',
        name_i18n: staff.name_i18n,
        staff_designation: roleLabel || categoryLabel,
        staff_category_label: categoryLabel,
        department_name: resolveStaffDepartmentName(staff),
        schedule_time: roleLabel || categoryLabel,
        role_title: roleLabel ? categoryLabel : '',
        staff_type: categoryKey,
        joining_date: staff.joining_date || null,
        phone_number: staff.phone_number || null,
        daily_statuses,
        record_ids,
        cell_meta,
        totals: {
          present,
          absent,
          late,
          on_leave,
          total_recorded,
          attendance_rate,
        },
      };
    });
  }, [filteredStaff, enrichedDaysHeader, recordsMap, timingPolicy, isAdmin, language, t]);

  const checkIsSelfStaff = useCallback(
    (staffRow: StaffDailyRowItem): boolean => {
      if (isAdmin) return true;
      const myProfileId = userProfile?.staff_id ? String(userProfile.staff_id) : '';
      const myUserId = userProfile?.id ? String(userProfile.id) : '';
      const myPhone = userProfile?.phone_number ? String(userProfile.phone_number) : '';

      if (myProfileId && String(staffRow.id) === myProfileId) return true;
      if (myUserId && staffRow.user_id && String(staffRow.user_id) === myUserId) return true;
      if (myPhone && staffRow.phone_number && String(staffRow.phone_number) === myPhone) return true;
      return false;
    },
    [isAdmin, userProfile]
  );

  // Optimistic update + Backend persistence (Bulk Punch for Admin, ModelViewSet for self) + Outbox fallback
  const commitAttendanceUpdate = useCallback(
    async (
      staffId: string | number,
      dateStr: string,
      status: string,
      inTime?: string | null,
      remarks?: string
    ) => {
      const recKey = buildRecordKey(staffId, dateStr);
      const existingRec = recordsMap[recKey];

      const optimisticEntry: StaffDailyRecordEntry = {
        id: existingRec?.id,
        status,
        in_time: inTime !== undefined ? inTime : existingRec?.in_time || null,
        out_time: existingRec?.out_time || null,
        remarks: remarks !== undefined ? remarks : existingRec?.remarks || '',
      };

      const nextRecords = { ...recordsMapRef.current, [recKey]: optimisticEntry };
      recordsMapRef.current = nextRecords;
      setRecordsMap(nextRecords);
      persistLocalCache(staffList, nextRecords);

      const bulkPayload = {
        date: dateStr,
        records: [
          {
            staff_id: staffId,
            status,
            in_time: optimisticEntry.in_time,
            out_time: optimisticEntry.out_time,
            remarks: optimisticEntry.remarks,
          },
        ],
      };

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        await enqueueMutation({
          module: 'staff_attendance',
          tenantId: outboxTenantId,
          action: 'CREATE',
          endpoint: isAdmin ? '/api/v1/staff/attendance/bulk-punch/' : '/api/v1/staff/attendance/',
          payload: isAdmin
            ? bulkPayload
            : {
                staff: staffId,
                date: dateStr,
                status,
                in_time: optimisticEntry.in_time,
                remarks: optimisticEntry.remarks,
              },
        });
        showToast(
          t(
            'dailyAttendance.savedOffline',
            'Offline: Attendance saved locally and queued for sync.'
          ),
          'warning'
        );
        return;
      }

      try {
        if (isAdmin) {
          await bulkPunchAttendance(bulkPayload);
        } else {
          const saved = await saveSingleStaffAttendance({
            id: existingRec?.id || null,
            staff: staffId,
            date: dateStr,
            status,
            in_time: optimisticEntry.in_time,
            remarks: optimisticEntry.remarks,
          });
          if (saved?.id) {
            const updated = {
              ...recordsMapRef.current,
              [recKey]: { ...optimisticEntry, id: saved.id },
            };
            recordsMapRef.current = updated;
            setRecordsMap(updated);
            persistLocalCache(staffList, updated);
          }
        }
      } catch (err) {
        console.warn('[useStaffDailyAttendance] Save error, queueing in outbox:', err);
        await enqueueMutation({
          module: 'staff_attendance',
          tenantId: outboxTenantId,
          action: 'CREATE',
          endpoint: isAdmin ? '/api/v1/staff/attendance/bulk-punch/' : '/api/v1/staff/attendance/',
          payload: isAdmin
            ? bulkPayload
            : {
                staff: staffId,
                date: dateStr,
                status,
                in_time: optimisticEntry.in_time,
                remarks: optimisticEntry.remarks,
              },
        });
        showToast(
          t(
            'dailyAttendance.savedOffline',
            'Offline: Attendance saved locally and queued for sync.'
          ),
          'warning'
        );
      }
    },
    [recordsMap, persistLocalCache, staffList, isAdmin, showToast, t]
  );

  const handleToggleCell = useCallback(
    (staffId: string | number, dateStr: string, currentStatus?: string) => {
      const targetRow = staffRows.find((r) => String(r.id) === String(staffId));
      if (!targetRow) return;

      const cellTiming = targetRow.cell_meta?.[dateStr]?.timingState;
      const joiningBound = targetRow.joining_date || '';
      if (
        currentStatus === 'NOT_APPLICABLE' ||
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

      const dayObj = enrichedDaysHeader.find((d) => d.date === dateStr);
      if (dayObj?.is_holiday) {
        showToast(
          t(
            'dailyAttendance.holidayAutoLock',
            'Scheduled holiday: {{title}}. Staff attendance is automatically marked as Holiday.',
            { title: dayObj.holiday_title || 'Holiday' }
          ),
          'info'
        );
        return;
      }
      if (dayObj?.is_weekend) {
        showToast(
          t(
            'dailyAttendance.weekendAutoLock',
            'Scheduled weekend ({{day}}). Staff attendance is automatically recorded as Weekend.',
            { day: dayObj.weekday || '' }
          ),
          'info'
        );
        return;
      }

      if (!checkIsSelfStaff(targetRow)) {
        showToast(
          t(
            'dailyAttendance.permissionSelfOnly',
            'Staff members may only record their own daily attendance.'
          ),
          'warning'
        );
        return;
      }

      if (cellTiming && !cellTiming.isEditable) {
        showToast(cellTiming.tooltip || 'This date cell is locked by timing policy.', 'warning');
        return;
      }

      const allowed =
        Array.isArray(cellTiming?.allowedStatuses) && cellTiming.allowedStatuses.length > 0
          ? cellTiming.allowedStatuses
          : [...STATUS_CYCLE];

      const idx = allowed.indexOf(currentStatus || '');
      const nextStatus = allowed[(idx + 1) % allowed.length];

      const now = new Date();
      const nowTimeStr = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}`;
      const inTime = nextStatus === 'PRESENT' || nextStatus === 'LATE' ? nowTimeStr : null;

      void commitAttendanceUpdate(staffId, dateStr, nextStatus, inTime);
    },
    [staffRows, enrichedDaysHeader, checkIsSelfStaff, commitAttendanceUpdate, showToast, t]
  );

  const handleSyncOutbox = useCallback(async () => {
    setIsSyncing(true);
    try {
      const result = await processUniversalOutbox({
        force: true,
        tenantId: outboxTenantId,
        module: ['attendance', 'attendance_qr', 'staff_attendance'],
      });
      await refreshPendingOutbox();
      if (result.failedCount > 0) {
        const firstErr =
          result.errors?.[0]?.reason || 'Server rejected one or more staff attendance records';
        showToast(
          t('dailyAttendance.syncIncomplete', 'Sync incomplete ({{count}} failed): {{err}}', {
            count: result.failedCount,
            err: firstErr,
          }),
          'error'
        );
      } else {
        if (result.remainingCount === 0) setPendingSyncCount(0);
        showToast(
          t('dailyAttendance.syncSuccess', 'All pending offline staff attendance updates synced.'),
          'success'
        );
        await loadData();
      }
    } catch {
      showToast(
        t(
          'dailyAttendance.syncRetryError',
          'Could not reach server. Pending updates will retry automatically.'
        ),
        'error'
      );
    } finally {
      setIsSyncing(false);
    }
  }, [outboxTenantId, refreshPendingOutbox, loadData, showToast, t]);

  const handleExportCsv = useCallback(() => {
    if (!staffRows.length) {
      showToast(
        t('dailyAttendance.exportEmpty', 'No staff records available to export.'),
        'warning'
      );
      return;
    }

    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const dateCols = enrichedDaysHeader.map((d) => d.date || String(d.day || ''));
    const headers = [
      t('dailyAttendance.csvEmpId', 'Employee ID'),
      t('dailyAttendance.csvStaffName', 'Staff Name'),
      t('dailyAttendance.csvDepartment', 'Department'),
      t('dailyAttendance.csvRole', 'Designation'),
      t('dailyAttendance.csvPresent', 'Present'),
      t('dailyAttendance.csvAbsent', 'Absent'),
      t('dailyAttendance.csvLate', 'Late'),
      t('dailyAttendance.csvLeave', 'Leave'),
      ...dateCols,
    ];

    const lines = [headers.map(esc).join(',')];
    for (const row of staffRows) {
      const cells = [
        row.employee_id,
        row.name,
        row.department_name,
        row.staff_designation,
        row.totals.present,
        row.totals.absent,
        row.totals.late,
        row.totals.on_leave,
        ...dateCols.map((dKey) => {
          const val = row.daily_statuses?.[dKey];
          return typeof val === 'object' ? val?.status || '' : val || '';
        }),
      ];
      lines.push(cells.map(esc).join(','));
    }

    const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `staff_daily_attendance_${startDate}_${endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    showToast(
      t('dailyAttendance.exportSuccess', 'Staff attendance CSV exported ({{count}} records).', {
        count: staffRows.length,
      }),
      'success'
    );
  }, [staffRows, enrichedDaysHeader, startDate, endDate, showToast, t]);

  return {
    staffList,
    staffRows,
    staffSelectOptions,
    timingPolicy,
    isLoading,
    pendingSyncCount,
    isSyncing,
    loadData,
    commitAttendanceUpdate,
    handleToggleCell,
    handleSyncOutbox,
    handleExportCsv,
  };
}
