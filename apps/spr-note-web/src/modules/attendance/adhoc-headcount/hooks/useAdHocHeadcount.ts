import { useState, useEffect, useCallback, useMemo } from 'react';
import { fetchWithAuth } from '@/utils/authService';
import type {
  AdHocHeadcountSession,
  HeadcountStudentItem,
  HeadcountClassOption,
  HeadcountGroupOption,
  CreateHeadcountSessionPayload,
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
  const [loading, setLoading] = useState<boolean>(false);
  const [creating, setCreating] = useState<boolean>(false);

  const [activeSession, setActiveSession] = useState<AdHocHeadcountSession | null>(null);
  const [sessionStudents, setSessionStudents] = useState<HeadcountStudentItem[]>([]);
  const [verifiedIds, setVerifiedIds] = useState<Set<string>>(new Set());
  const [sessionSearch, setSessionSearch] = useState<string>('');
  const [savingSession, setSavingSession] = useState<boolean>(false);

  // Reset active inspection when switching tenants
  useEffect(() => {
    setActiveSession(null);
    setSessionStudents([]);
    setVerifiedIds(new Set());
    setSessionSearch('');
  }, [activeTenantId]);

  const fetchSessions = useCallback(async () => {
    setLoading(true);
    try {
      const [sessRes, clsRes, grpRes] = await Promise.allSettled([
        fetchWithAuth('/api/v1/attendance/adhoc-headcounts/'),
        fetchWithAuth('/api/v1/classes/'),
        fetchWithAuth('/api/v1/groups/'),
      ]);

      if (sessRes.status === 'fulfilled' && sessRes.value?.ok) {
        const data = await sessRes.value.json();
        setSessions(data?.results || (Array.isArray(data) ? data : []));
      }
      if (clsRes.status === 'fulfilled' && clsRes.value?.ok) {
        const data = await clsRes.value.json();
        setClasses(data?.results || (Array.isArray(data) ? data : []));
      }
      if (grpRes.status === 'fulfilled' && grpRes.value?.ok) {
        const data = await grpRes.value.json();
        setGroups(data?.results || (Array.isArray(data) ? data : []));
      }
    } catch (err: any) {
      showToast(err?.message || t('toastLoadFailed', 'Failed to load headcount sessions.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast, t]);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions, activeTenantId]);

  const openSession = useCallback(async (session: AdHocHeadcountSession) => {
    setActiveSession(session);
    setVerifiedIds(new Set((session.verified_student_ids || []).map(String)));

    try {
      let stUrl = '/api/v1/students/?is_active=true&page_size=500';
      if (session.student_class) stUrl += `&class_id=${session.student_class}`;
      if (session.student_group) stUrl += `&group_id=${session.student_group}`;
      const res = await fetchWithAuth(stUrl);
      if (res && res.ok) {
        const data = await res.json();
        setSessionStudents(data?.results || (Array.isArray(data) ? data : []));
      } else {
        setSessionStudents([]);
      }
    } catch {
      setSessionStudents([]);
    }
  }, []);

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
        let stUrl = `/api/v1/students/?is_active=true&page_size=500`;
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
        await fetchSessions();
        if (resData) {
          await openSession(resData);
        }
        return true;
      } catch (err: any) {
        showToast(err?.message || t('toastCreateFailed', 'Failed to create inspection session.'), 'error');
        return false;
      } finally {
        setCreating(false);
      }
    },
    [activeSemester, activeYear, fetchSessions, openSession, showToast, t]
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

  const filteredStudents = useMemo(() => {
    const q = sessionSearch.trim().toLowerCase();
    if (!q) return sessionStudents;
    return sessionStudents.filter((s) => {
      const dispName = resolveHeadcountStudentName(s, language).toLowerCase();
      return dispName.includes(q) || String(s.roll_number || '').toLowerCase().includes(q);
    });
  }, [sessionStudents, sessionSearch, language]);

  const handleExportActiveCsv = useCallback(() => {
    if (!activeSession || !sessionStudents.length) {
      showToast(t('toastExportEmpty', 'No students in active inspection to export.'), 'warning');
      return;
    }

    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = [
      t('colRoll', 'Roll'),
      t('colStudentName', 'Student Name'),
      t('colGroup', 'Group'),
      t('colStatus', 'Status'),
    ];

    const lines = [headers.map(esc).join(',')];
    for (const st of sessionStudents) {
      const verified = verifiedIds.has(String(st.id));
      lines.push(
        [
          st.roll_number || '--',
          resolveHeadcountStudentName(st, language),
          st.group_name || '--',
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
    classes,
    groups,
    loading,
    creating,
    activeSession,
    sessionStudents,
    filteredStudents,
    verifiedIds,
    sessionSearch,
    setSessionSearch,
    savingSession,
    fetchSessions,
    openSession,
    createSession,
    toggleStudentVerification,
    handleVerifyAll,
    handleClearSelection,
    handleSaveActiveSession,
    handleExportActiveCsv,
    handleQrStudentScanned,
  };
}
