import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  getGateEntryExitLogs,
  logGatePunch,
  deleteGateEntryExitLog,
} from '@/api/attendance';
import { fetchWithAuth } from '@/utils/authService';
import type {
  GateEntryExitRawLog,
  GatePersonType,
  PairedEntryExitRow,
  ManualGatePunchPayload,
} from '../types';

export interface UseEntryExitLogsParams {
  activeTenantId?: string | null;
  entityScope?: GatePersonType;
  personId?: string | number | null;
  startDate: string;
  endDate: string;
  directionFilter?: 'ALL' | 'INSIDE' | 'ENTRY' | 'EXIT';
  searchQuery?: string;
  showToast: (msg: string, type?: string) => void;
  t: (key: string, fallback: string, params?: Record<string, any>) => string;
}

function formatTimeShort(isoStr?: string): string {
  if (!isoStr) return '—';
  try {
    const dt = new Date(isoStr);
    if (Number.isNaN(dt.getTime())) return '—';
    return dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
  } catch {
    return '—';
  }
}

function formatDurationMinutes(startIso?: string, endIso?: string): string {
  if (!startIso || !endIso) return '—';
  try {
    const s = new Date(startIso).getTime();
    const e = new Date(endIso).getTime();
    if (Number.isNaN(s) || Number.isNaN(e) || e <= s) return '—';
    const mins = Math.round((e - s) / 60000);
    if (mins < 60) return `${mins}m`;
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
  } catch {
    return '—';
  }
}

/**
 * Pure canonical pairing engine grouping chronological Gate ENTRY/EXIT punches
 * into daily Check-In / Check-Out session rows with live campus-inside status.
 */
export function pairGatePunchesByPersonAndDate(
  rawLogs: GateEntryExitRawLog[]
): PairedEntryExitRow[] {
  const buckets = new Map<string, GateEntryExitRawLog[]>();

  rawLogs.forEach((log) => {
    const dateKey = String(log.punch_time || '').slice(0, 10) || '—';
    const pType = log.person_type || (log.student ? 'STUDENT' : log.staff ? 'STAFF' : 'VISITOR');
    const pId = String(
      log.student || log.staff || log.barcode_or_rfid || log.person_name || log.id
    );
    const key = `${dateKey}__${pType}__${pId}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key)!.push(log);
  });

  const rows: PairedEntryExitRow[] = [];

  buckets.forEach((punches, key) => {
    const sorted = [...punches].sort(
      (a, b) => new Date(a.punch_time).getTime() - new Date(b.punch_time).getTime()
    );
    const latest = sorted[sorted.length - 1];
    const firstEntry = sorted.find((p) => p.direction === 'ENTRY') || null;
    const exits = sorted.filter((p) => p.direction === 'EXIT');
    const lastExit = exits.length > 0 ? exits[exits.length - 1] : null;

    const status =
      latest.direction === 'ENTRY'
        ? 'INSIDE'
        : firstEntry
        ? 'COMPLETED'
        : 'EXIT_ONLY';

    const pType =
      latest.person_type || (latest.student ? 'STUDENT' : latest.staff ? 'STAFF' : 'VISITOR');
    const personId = String(
      latest.student || latest.staff || latest.barcode_or_rfid || latest.id
    );
    const personName =
      latest.student_name || latest.staff_name || latest.person_name || 'Member';
    const personSub =
      latest.student_class_name ||
      (latest.student_roll ? `Roll #${latest.student_roll}` : '') ||
      (pType === 'STAFF' ? 'Staff / Faculty' : pType === 'VISITOR' ? 'Visitor / Pass' : '');

    const remarksList = sorted
      .map((p) => String(p.gate_pass_reason || '').trim())
      .filter(Boolean);
    const uniqueRemarks = Array.from(new Set(remarksList));

    rows.push({
      rowKey: key,
      date: String(latest.punch_time || '').slice(0, 10),
      personType: pType,
      personId,
      personCode: latest.barcode_or_rfid || '',
      personName,
      personSub,
      status,
      checkInTime: firstEntry ? formatTimeShort(firstEntry.punch_time) : '—',
      checkOutTime: lastExit ? formatTimeShort(lastExit.punch_time) : '—',
      durationLabel:
        firstEntry && lastExit
          ? formatDurationMinutes(firstEntry.punch_time, lastExit.punch_time)
          : '—',
      deviceName: latest.device_name || 'Main Gate',
      remarks: uniqueRemarks.join(' • ') || '—',
      punchCount: sorted.length,
      lastPunchDirection: latest.direction,
      rawPunches: sorted,
    });
  });

  return rows.sort((a, b) => {
    const tA = new Date(a.rawPunches[a.rawPunches.length - 1].punch_time).getTime();
    const tB = new Date(b.rawPunches[b.rawPunches.length - 1].punch_time).getTime();
    return tB - tA;
  });
}

export function useEntryExitLogs({
  activeTenantId,
  entityScope = 'ALL',
  personId = null,
  startDate,
  endDate,
  directionFilter = 'ALL',
  searchQuery = '',
  showToast,
  t,
}: UseEntryExitLogsParams) {
  const [rawLogs, setRawLogs] = useState<GateEntryExitRawLog[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [staffList, setStaffList] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [deleting, setDeleting] = useState<boolean>(false);

  const reqRef = useRef<number>(0);

  const loadDirectoryLookups = useCallback(async () => {
    const cacheKey = `spr_gate_dir_cache_${activeTenantId || 'default'}_v1`;
    if (typeof window !== 'undefined') {
      try {
        const cached = localStorage.getItem(cacheKey);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed?.students) && parsed.students.length > 0) {
            setStudents(parsed.students);
          }
          if (Array.isArray(parsed?.staff) && parsed.staff.length > 0) {
            setStaffList(parsed.staff);
          }
        }
      } catch {
        // Ignore storage read errors
      }
    }

    const tenantQ =
      activeTenantId && activeTenantId !== 'ALL' ? `&institution=${activeTenantId}` : '';
    try {
      const [stRes, sfRes] = await Promise.allSettled([
        fetchWithAuth(`/api/v1/students/?all=true&page_size=500${tenantQ}`),
        fetchWithAuth(`/api/v1/staff/?page_size=500${tenantQ}`),
      ]);
      let nextStudents: any[] = [];
      let nextStaff: any[] = [];
      if (stRes.status === 'fulfilled' && stRes.value?.ok) {
        const d = await stRes.value.json();
        nextStudents = Array.isArray(d) ? d : d?.results || [];
        setStudents(nextStudents);
      }
      if (sfRes.status === 'fulfilled' && sfRes.value?.ok) {
        const d = await sfRes.value.json();
        nextStaff = Array.isArray(d) ? d : d?.results || [];
        setStaffList(nextStaff);
      }
      if (typeof window !== 'undefined' && (nextStudents.length > 0 || nextStaff.length > 0)) {
        try {
          localStorage.setItem(
            cacheKey,
            JSON.stringify({ students: nextStudents, staff: nextStaff, updatedAt: Date.now() })
          );
        } catch {
          // Ignore quota error
        }
      }
    } catch {
      // non-blocking lookup fallback
    }
  }, [activeTenantId]);

  const fetchLogs = useCallback(async () => {
    const reqId = ++reqRef.current;
    setLoading(true);
    try {
      const params: Record<string, any> = {};
      if (startDate) params.start_date = startDate;
      if (endDate) params.end_date = endDate;
      if (entityScope && entityScope !== 'ALL') params.person_type = entityScope;
      if (personId) params.person_id = String(personId);
      if (directionFilter === 'ENTRY' || directionFilter === 'EXIT') {
        params.direction = directionFilter;
      }
      if (searchQuery.trim()) params.search = searchQuery.trim();

      const data = await getGateEntryExitLogs(params);
      if (reqId === reqRef.current) {
        const list = Array.isArray(data) ? data : data?.results || [];
        setRawLogs(list);
      }
    } catch (err: any) {
      if (reqId === reqRef.current) {
        showToast(err?.message || t('toastLoadFailed', 'Failed to load entry & exit logs.'), 'error');
      }
    } finally {
      if (reqId === reqRef.current) {
        setLoading(false);
      }
    }
  }, [startDate, endDate, entityScope, personId, directionFilter, searchQuery, showToast, t]);

  useEffect(() => {
    void loadDirectoryLookups();
  }, [loadDirectoryLookups]);

  useEffect(() => {
    void fetchLogs();
  }, [fetchLogs, activeTenantId]);

  useEffect(() => {
    const handleLiveRefresh = () => {
      void fetchLogs();
    };
    window.addEventListener('spr_attendance_updated', handleLiveRefresh);
    window.addEventListener('spr_gate_log_updated', handleLiveRefresh);
    window.addEventListener('spr_tenant_changed', handleLiveRefresh);
    return () => {
      window.removeEventListener('spr_attendance_updated', handleLiveRefresh);
      window.removeEventListener('spr_gate_log_updated', handleLiveRefresh);
      window.removeEventListener('spr_tenant_changed', handleLiveRefresh);
    };
  }, [fetchLogs]);

  const pairedRows = useMemo(() => {
    const rows = pairGatePunchesByPersonAndDate(rawLogs);
    if (directionFilter === 'INSIDE') {
      return rows.filter((r) => r.status === 'INSIDE');
    }
    return rows;
  }, [rawLogs, directionFilter]);

  const metrics = useMemo(() => {
    const insideCount = pairedRows.filter((r) => r.status === 'INSIDE').length;
    const entryCount = rawLogs.filter((l) => l.direction === 'ENTRY').length;
    const exitCount = rawLogs.filter((l) => l.direction === 'EXIT').length;
    return {
      totalSessions: pairedRows.length,
      insideCount,
      entryCount,
      exitCount,
    };
  }, [pairedRows, rawLogs]);

  const recordManualPunch = useCallback(
    async (payload: ManualGatePunchPayload): Promise<boolean> => {
      setSubmitting(true);
      try {
        const body: Record<string, any> = {
          direction: payload.direction,
          device_name: payload.deviceName || 'Main Gate',
          gate_pass_reason: payload.remarks || '',
          barcode_or_rfid: payload.barcode || '',
        };
        if (payload.punchTime) body.punch_time = payload.punchTime;
        if (payload.personType === 'STUDENT' && payload.studentId) {
          body.student_id = payload.studentId;
        } else if (payload.personType === 'STAFF' && payload.staffId) {
          body.staff_id = payload.staffId;
        } else if (payload.personName) {
          body.person_name = payload.personName;
        }

        const res = await logGatePunch(body);
        showToast(
          t('toastRecorded', 'Movement recorded ({{direction}}).', {
            direction: res?.direction || payload.direction,
          }),
          'success'
        );
        window.dispatchEvent(new CustomEvent('spr_gate_log_updated'));
        await fetchLogs();
        return true;
      } catch (err: any) {
        showToast(err?.message || t('toastRecordFailed', 'Failed to record movement.'), 'error');
        return false;
      } finally {
        setSubmitting(false);
      }
    },
    [fetchLogs, showToast, t]
  );

  const quickCheckOutRow = useCallback(
    async (row: PairedEntryExitRow) => {
      const latest = row.rawPunches[row.rawPunches.length - 1];
      return recordManualPunch({
        personType: row.personType,
        studentId: latest?.student ? String(latest.student) : undefined,
        staffId: latest?.staff ? String(latest.staff) : undefined,
        personName: row.personName,
        barcode: row.personCode,
        direction: 'EXIT',
        deviceName: row.deviceName || 'Main Gate',
        remarks: row.remarks !== '—' ? row.remarks : '',
      });
    },
    [recordManualPunch]
  );

  const deletePunch = useCallback(
    async (id: string | number): Promise<boolean> => {
      setDeleting(true);
      try {
        await deleteGateEntryExitLog(id);
        showToast(t('toastDeleted', 'Log entry removed.'), 'success');
        window.dispatchEvent(new CustomEvent('spr_gate_log_updated'));
        await fetchLogs();
        return true;
      } catch (err: any) {
        showToast(err?.message || t('toastDeleteFailed', 'Failed to remove log entry.'), 'error');
        return false;
      } finally {
        setDeleting(false);
      }
    },
    [fetchLogs, showToast, t]
  );

  const bulkCheckOutRows = useCallback(
    async (rows: PairedEntryExitRow[]): Promise<boolean> => {
      const targets = rows.filter((r) => r.status === 'INSIDE');
      if (targets.length === 0) return false;
      setSubmitting(true);
      try {
        await Promise.all(
          targets.map((row) => {
            const latest = row.rawPunches[row.rawPunches.length - 1];
            return logGatePunch({
              person_type: row.personType,
              student_id: latest?.student ? String(latest.student) : undefined,
              staff_id: latest?.staff ? String(latest.staff) : undefined,
              person_name: row.personName,
              barcode_or_rfid: row.personCode,
              direction: 'EXIT',
              device_name: row.deviceName || 'Main Gate',
              gate_pass_reason: row.remarks !== '—' ? row.remarks : '',
            });
          })
        );
        showToast(t('toastRecorded', 'Entry / Exit movement recorded.'), 'success');
        window.dispatchEvent(new CustomEvent('spr_gate_log_updated'));
        await fetchLogs();
        return true;
      } catch (err: any) {
        showToast(err?.message || t('toastRecordFailed', 'Failed to record gate movement.'), 'error');
        return false;
      } finally {
        setSubmitting(false);
      }
    },
    [fetchLogs, showToast, t]
  );

  const bulkDeleteRows = useCallback(
    async (rows: PairedEntryExitRow[]): Promise<boolean> => {
      const punchIds = rows.flatMap((r) => r.rawPunches.map((p) => p.id)).filter(Boolean);
      if (punchIds.length === 0) return false;
      setDeleting(true);
      try {
        await Promise.all(punchIds.map((pid) => deleteGateEntryExitLog(pid)));
        showToast(t('toastDeleted', 'Log entry removed.'), 'success');
        window.dispatchEvent(new CustomEvent('spr_gate_log_updated'));
        await fetchLogs();
        return true;
      } catch (err: any) {
        showToast(err?.message || t('toastDeleteFailed', 'Failed to remove log entry.'), 'error');
        return false;
      } finally {
        setDeleting(false);
      }
    },
    [fetchLogs, showToast, t]
  );

  const exportCsv = useCallback(() => {
    if (pairedRows.length === 0) {
      showToast(t('toastExportEmpty', 'No logs available to export.'), 'warning');
      return;
    }
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = [
      t('colDate', 'Date'),
      t('colMember', 'Member / Visitor'),
      t('colStatus', 'Status'),
      t('colCheckIn', 'Check In'),
      t('colCheckOut', 'Check Out'),
      t('colDuration', 'Duration'),
      t('colGateDevice', 'Gate / Device'),
      t('colRemarks', 'Remarks'),
    ];
    const lines = [headers.map(esc).join(',')];
    pairedRows.forEach((row) => {
      const statusLabel =
        row.status === 'INSIDE'
          ? t('statusInside', 'Inside Campus')
          : row.status === 'COMPLETED'
          ? t('statusCompleted', 'Checked Out')
          : t('statusExitOnly', 'Exit Logged');
      lines.push(
        [
          row.date,
          row.personName,
          statusLabel,
          row.checkInTime,
          row.checkOutTime,
          row.durationLabel,
          row.deviceName,
          row.remarks,
        ]
          .map(esc)
          .join(',')
      );
    });

    const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `entry_exit_logs_${startDate || 'all'}_${endDate || 'now'}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    showToast(
      t('toastExportSuccess', 'Entry & exit logs CSV exported ({{count}} rows).', {
        count: pairedRows.length,
      }),
      'success'
    );
  }, [pairedRows, startDate, endDate, showToast, t]);

  return {
    rawLogs,
    pairedRows,
    students,
    staffList,
    loading,
    submitting,
    deleting,
    metrics,
    fetchLogs,
    recordManualPunch,
    quickCheckOutRow,
    bulkCheckOutRows,
    deletePunch,
    bulkDeleteRows,
    exportCsv,
  };
}
