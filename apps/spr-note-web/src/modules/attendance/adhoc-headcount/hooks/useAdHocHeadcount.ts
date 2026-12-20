import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { fetchWithAuth } from '@/utils/authService';
import type {
  AdHocHeadcountSession,
  HeadcountStudentItem,
  HeadcountClassOption,
  HeadcountGroupOption,
  CreateHeadcountSessionPayload,
  UpdateHeadcountSessionPayload,
  HeadcountStudentStatusFilter,
  HistorySessionStatusFilter,
} from '../types';

export interface UseAdHocHeadcountParams {
  activeTenantId?: string | null;
  activeYear?: { name?: string; startDate?: string; endDate?: string } | null;
  activeSemester?: { startDate?: string; endDate?: string } | null;
  language: string;
  showToast: (msg: string, type?: string) => void;
  t: (key: string, fallback: string, params?: Record<string, any>) => string;
}

export function resolveHeadcountStudentName(st: HeadcountStudentItem, lang: string): string {
  if (st.name_i18n && typeof st.name_i18n === 'object' && st.name_i18n[lang]) {
    return st.name_i18n[lang];
  }
  if (lang === 'bn' && st.name_bn) return st.name_bn;
  if (lang === 'ar' && st.name_ar) return st.name_ar;
  if (lang === 'ur' && st.name_ur) return st.name_ur;
  return st.name || st.name_en || '—';
}

export function useAdHocHeadcount({
  activeTenantId,
  activeYear,
  activeSemester,
  language,
  showToast,
  t,
}: UseAdHocHeadcountParams) {
  const [sessions, setSessions] = useState<AdHocHeadcountSession[]>([]);
  const [classes, setClasses] = useState<HeadcountClassOption[]>([]);
  const [groups, setGroups] = useState<HeadcountGroupOption[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingStudents, setLoadingStudents] = useState<boolean>(false);
  const [creating, setCreating] = useState<boolean>(false);
  const [updatingSession, setUpdatingSession] = useState<boolean>(false);
  const [deletingSession, setDeletingSession] = useState<boolean>(false);

  const [activeSession, setActiveSession] = useState<AdHocHeadcountSession | null>(null);
  const [sessionStudents, setSessionStudents] = useState<HeadcountStudentItem[]>([]);
  const [verifiedIds, setVerifiedIds] = useState<Set<string>>(new Set());
  const [sessionSearch, setSessionSearch] = useState<string>('');
  const [studentStatusFilter, setStudentStatusFilter] =
    useState<HeadcountStudentStatusFilter>('ALL');
  const [historySearch, setHistorySearch] = useState<string>('');
  const [historyClassFilter, setHistoryClassFilter] = useState<string>('ALL');
  const [historyStatusFilter, setHistoryStatusFilter] =
    useState<HistorySessionStatusFilter>('ALL');
  const [savingSession, setSavingSession] = useState<boolean>(false);

  const activeSessionRef = useRef<AdHocHeadcountSession | null>(null);
  activeSessionRef.current = activeSession;
  const studentReqIdRef = useRef<number>(0);

  const tenantQuery =
    activeTenantId && activeTenantId !== 'ALL' ? `&institution=${activeTenantId}` : '';

  const openSession = useCallback(
    async (session: AdHocHeadcountSession) => {
      const reqId = ++studentReqIdRef.current;
      setActiveSession(session);
      setVerifiedIds(new Set((session.verified_student_ids || []).map(String)));
      setStudentStatusFilter('ALL');
      setSessionSearch('');
      setLoadingStudents(true);

      try {
        let stUrl = `/api/v1/students/?is_active=true&page_size=500${tenantQuery}`;
        if (session.student_class) stUrl += `&class_id=${session.student_class}`;
        if (session.student_group) stUrl += `&group_id=${session.student_group}`;
        const res = await fetchWithAuth(stUrl);
        if (reqId !== studentReqIdRef.current) return;
        if (res && res.ok) {
          const data = await res.json();
          setSessionStudents(data?.results || (Array.isArray(data) ? data : []));
        } else {
          setSessionStudents([]);
        }
      } catch {
        if (reqId === studentReqIdRef.current) {
          setSessionStudents([]);
        }
      } finally {
        if (reqId === studentReqIdRef.current) {
          setLoadingStudents(false);
        }
      }
    },
    [tenantQuery]
  );

  const fetchSessions = useCallback(async () => {
    setLoading(true);
    try {
      const instParam =
        activeTenantId && activeTenantId !== 'ALL' ? `?institution=${activeTenantId}` : '';
      const lookupParam =
        activeTenantId && activeTenantId !== 'ALL'
          ? `?page_size=500&all=true&institution=${activeTenantId}`
          : '?page_size=500&all=true';

      const [sessRes, clsRes, grpRes] = await Promise.allSettled([
        fetchWithAuth(`/api/v1/attendance/adhoc-headcounts/${instParam}`),
        fetchWithAuth(`/api/v1/classes/${lookupParam}`),
        fetchWithAuth(`/api/v1/groups/${lookupParam}`),
      ]);

      let nextSessions: AdHocHeadcountSession[] = [];
      if (sessRes.status === 'fulfilled' && sessRes.value?.ok) {
        const data = await sessRes.value.json();
        nextSessions = data?.results || (Array.isArray(data) ? data : []);
        setSessions(nextSessions);
      }
      if (clsRes.status === 'fulfilled' && clsRes.value?.ok) {
        const data = await clsRes.value.json();
        setClasses(data?.results || (Array.isArray(data) ? data : []));
      }
      if (grpRes.status === 'fulfilled' && grpRes.value?.ok) {
        const data = await grpRes.value.json();
        setGroups(data?.results || (Array.isArray(data) ? data : []));
      }

      // Auto-select latest inspection if none is active or active no longer exists
      const curActive = activeSessionRef.current;
      const stillPresent = curActive
        ? nextSessions.find((s) => String(s.id) === String(curActive.id))
        : null;
      if (stillPresent) {
        setActiveSession(stillPresent);
      } else if (nextSessions.length > 0) {
        void openSession(nextSessions[0]);
      } else {
        setActiveSession(null);
        setSessionStudents([]);
        setVerifiedIds(new Set());
      }
    } catch (err: any) {
      showToast(err?.message || t('toastLoadFailed', 'Failed to load headcount sessions.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [activeTenantId, openSession, showToast, t]);

  // Reset inspection state cleanly on tenant change before fetching
  useEffect(() => {
    setActiveSession(null);
    activeSessionRef.current = null;
    setSessionStudents([]);
    setVerifiedIds(new Set());
    setSessionSearch('');
    setStudentStatusFilter('ALL');
    setHistoryClassFilter('ALL');
    setHistoryStatusFilter('ALL');
    setHistorySearch('');
    void fetchSessions();
  }, [activeTenantId, fetchSessions]);

  const createSession = useCallback(
    async ({ title, classId, groupId, notes }: CreateHeadcountSessionPayload): Promise<boolean> => {
      if (!title.trim()) {
        showToast(t('toastEnterTitle', 'Please enter a session title.'), 'warning');
        return false;
      }

      const todayStr = new Date().toISOString().split('T')[0];
      const minDate = activeSemester?.startDate || activeYear?.startDate || '';
      const maxDate = activeSemester?.endDate || activeYear?.endDate || '';
      if ((minDate && todayStr < minDate) || (maxDate && todayStr > maxDate)) {
        showToast(
          t(
            'toastOutsideAcademicYear',
            'Headcount sessions cannot be initiated outside the active Academic Year ({{year}}).',
            { year: activeYear?.name || t('sessionFallbackYear', 'Active Session') }
          ),
          'warning'
        );
        return false;
      }

      setCreating(true);
      try {
        let stUrl = `/api/v1/students/?is_active=true&page_size=500${tenantQuery}`;
        if (classId) stUrl += `&class_id=${classId}`;
        if (groupId && groupId !== 'ALL') stUrl += `&group_id=${groupId}`;
        const stRes = await fetchWithAuth(stUrl);
        const stData = stRes && stRes.ok ? await stRes.json() : {};
        const stList = stData?.results || (Array.isArray(stData) ? stData : []);

        const payload = {
          title: title.trim(),
          student_class: classId || null,
          student_group: groupId && groupId !== 'ALL' ? groupId : null,
          total_expected: stList.length,
          total_verified: 0,
          verified_student_ids: [],
          notes: notes.trim(),
        };

        const res = await fetchWithAuth('/api/v1/attendance/adhoc-headcounts/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        const resData = res && res.ok ? await res.json() : null;
        showToast(t('toastSessionStarted', 'Headcount session started.'), 'success');
        if (resData) {
          activeSessionRef.current = resData;
          setActiveSession(resData);
          setSessionStudents(stList);
          setVerifiedIds(new Set());
        }
        await fetchSessions();
        return true;
      } catch (err: any) {
        showToast(err?.message || t('toastCreateFailed', 'Failed to create inspection session.'), 'error');
        return false;
      } finally {
        setCreating(false);
      }
    },
    [activeSemester, activeYear, tenantQuery, fetchSessions, showToast, t]
  );

  const updateSession = useCallback(
    async ({ id, title, notes }: UpdateHeadcountSessionPayload): Promise<boolean> => {
      if (!title.trim()) {
        showToast(t('toastEnterTitle', 'Please enter a session title.'), 'warning');
        return false;
      }
      setUpdatingSession(true);
      try {
        const res = await fetchWithAuth(`/api/v1/attendance/adhoc-headcounts/${id}/`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: title.trim(),
            notes: notes.trim(),
          }),
        });
        if (!res?.ok) throw new Error('Update failed');
        const updated = await res.json();
        showToast(t('toastSessionUpdated', 'Inspection details updated.'), 'success');
        if (activeSessionRef.current && String(activeSessionRef.current.id) === String(id)) {
          setActiveSession(updated);
        }
        await fetchSessions();
        return true;
      } catch (err: any) {
        showToast(
          err?.message || t('toastUpdateFailed', 'Failed to update inspection details.'),
          'error'
        );
        return false;
      } finally {
        setUpdatingSession(false);
      }
    },
    [fetchSessions, showToast, t]
  );

  const deleteSession = useCallback(
    async (session: AdHocHeadcountSession): Promise<boolean> => {
      setDeletingSession(true);
      try {
        const res = await fetchWithAuth(`/api/v1/attendance/adhoc-headcounts/${session.id}/`, {
          method: 'DELETE',
        });
        if (!res?.ok) throw new Error('Delete failed');
        showToast(t('toastSessionDeleted', 'Inspection session removed.'), 'success');
        if (activeSessionRef.current && String(activeSessionRef.current.id) === String(session.id)) {
          activeSessionRef.current = null;
          setActiveSession(null);
          setSessionStudents([]);
          setVerifiedIds(new Set());
        }
        await fetchSessions();
        return true;
      } catch (err: any) {
        showToast(
          err?.message || t('toastDeleteFailed', 'Failed to delete inspection session.'),
          'error'
        );
        return false;
      } finally {
        setDeletingSession(false);
      }
    },
    [fetchSessions, showToast, t]
  );

  const toggleStudentVerification = useCallback((studentId: string | number) => {
    const key = String(studentId);
    setVerifiedIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const handleVerifyAll = useCallback(() => {
    setVerifiedIds(new Set(sessionStudents.map((s) => String(s.id))));
  }, [sessionStudents]);

  const handleClearSelection = useCallback(() => {
    setVerifiedIds(new Set());
  }, []);

  const handleSaveActiveSession = useCallback(async () => {
    if (!activeSession) return;
    setSavingSession(true);
    try {
      const rawIds = Array.from(verifiedIds).map((id) => {
        const asNum = Number(id);
        return Number.isNaN(asNum) ? id : asNum;
      });
      const res = await fetchWithAuth(
        `/api/v1/attendance/adhoc-headcounts/${activeSession.id}/verify-students/`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            verified_student_ids: rawIds,
            notes: activeSession.notes || '',
          }),
        }
      );
      const resData = res && res.ok ? await res.json() : null;
      showToast(t('toastSaved', 'Headcount verification saved.'), 'success');
      if (resData) setActiveSession(resData);
      await fetchSessions();
    } catch (err: any) {
      showToast(err?.message || t('toastSaveFailed', 'Failed to save verification.'), 'error');
    } finally {
      setSavingSession(false);
    }
  }, [activeSession, verifiedIds, fetchSessions, showToast, t]);

  const hasUnsavedChanges = useMemo(() => {
    if (!activeSession) return false;
    const savedSet = new Set((activeSession.verified_student_ids || []).map(String));
    if (savedSet.size !== verifiedIds.size) return true;
    for (const id of verifiedIds) {
      if (!savedSet.has(id)) return true;
    }
    return false;
  }, [activeSession, verifiedIds]);

  const filteredSessions = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return sessions.filter((sess) => {
      if (historyClassFilter !== 'ALL') {
        if (String(sess.student_class || '') !== String(historyClassFilter)) return false;
      }
      if (historyStatusFilter === 'COMPLETED') {
        if ((sess.total_expected || 0) <= 0 || (sess.total_verified || 0) < sess.total_expected) {
          return false;
        }
      } else if (historyStatusFilter === 'IN_PROGRESS') {
        if ((sess.total_expected || 0) > 0 && (sess.total_verified || 0) >= sess.total_expected) {
          return false;
        }
      }
      if (q) {
        const hay = `${sess.title || ''} ${sess.student_class_name || ''} ${sess.notes || ''} ${sess.conducted_by_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sessions, historyClassFilter, historyStatusFilter, historySearch]);

  const filteredStudents = useMemo(() => {
    const q = sessionSearch.trim().toLowerCase();
    return sessionStudents.filter((s) => {
      const isVerified = verifiedIds.has(String(s.id));
      if (studentStatusFilter === 'VERIFIED' && !isVerified) return false;
      if (studentStatusFilter === 'PENDING' && isVerified) return false;
      if (q) {
        const dispName = resolveHeadcountStudentName(s, language).toLowerCase();
        return (
          dispName.includes(q) ||
          String(s.roll_number || '')
            .toLowerCase()
            .includes(q)
        );
      }
      return true;
    });
  }, [sessionStudents, verifiedIds, studentStatusFilter, sessionSearch, language]);

  const kpiStats = useMemo(() => {
    const totalExpected = sessionStudents.length;
    const verifiedCount = verifiedIds.size;
    const pendingCount = Math.max(0, totalExpected - verifiedCount);
    const percent = totalExpected > 0 ? Math.round((verifiedCount / totalExpected) * 100) : 0;
    return {
      totalInspections: sessions.length,
      totalExpected,
      verifiedCount,
      pendingCount,
      percent,
    };
  }, [sessions.length, sessionStudents.length, verifiedIds.size]);

  const handleExportActiveCsv = useCallback(() => {
    if (!activeSession || !sessionStudents.length) {
      showToast(t('toastExportEmpty', 'No students in active inspection to export.'), 'warning');
      return;
    }

    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = [
      t('colRoll', 'Roll'),
      t('colStudentName', 'Student Name'),
      t('colGroup', 'Group / Class'),
      t('colStatus', 'Status'),
    ];

    const lines = [headers.map(esc).join(',')];
    for (const st of sessionStudents) {
      const verified = verifiedIds.has(String(st.id));
      lines.push(
        [
          st.roll_number || '--',
          resolveHeadcountStudentName(st, language),
          st.group_name || st.class_name || '--',
          verified ? t('csvStatusVerified', 'Verified') : t('csvStatusMissing', 'Not Verified'),
        ]
          .map(esc)
          .join(',')
      );
    }

    const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `headcount_${String(activeSession.id)}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    showToast(
      t('toastExportSuccess', 'Headcount CSV exported ({{count}} students).', {
        count: sessionStudents.length,
      }),
      'success'
    );
  }, [activeSession, sessionStudents, verifiedIds, language, showToast, t]);

  const handleQrStudentScanned = useCallback(
    (studentId: string | number) => {
      setVerifiedIds((prev) => {
        const next = new Set(prev);
        next.add(String(studentId));
        return next;
      });
      void fetchSessions();
    },
    [fetchSessions]
  );

  return {
    sessions,
    filteredSessions,
    classes,
    groups,
    loading,
    loadingStudents,
    creating,
    updatingSession,
    deletingSession,
    activeSession,
    sessionStudents,
    filteredStudents,
    verifiedIds,
    hasUnsavedChanges,
    sessionSearch,
    setSessionSearch,
    studentStatusFilter,
    setStudentStatusFilter,
    historySearch,
    setHistorySearch,
    historyClassFilter,
    setHistoryClassFilter,
    historyStatusFilter,
    setHistoryStatusFilter,
    savingSession,
    kpiStats,
    fetchSessions,
    openSession,
    createSession,
    updateSession,
    deleteSession,
    toggleStudentVerification,
    handleVerifyAll,
    handleClearSelection,
    handleSaveActiveSession,
    handleExportActiveCsv,
    handleQrStudentScanned,
  };
}
