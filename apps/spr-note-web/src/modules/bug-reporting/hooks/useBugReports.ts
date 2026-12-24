import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createBugReport,
  deleteBugReport,
  getBugReports,
  getBugReportSummary,
  triageBugReport,
  updateBugReport,
} from '@/api/bugReports';
import { useTenant } from '@/context/TenantContext';
import { useToast } from '@/context/ToastContext';
import { useGlobalPageSearch } from '@/hooks/useGlobalPageSearch';
import { useGlobalRefreshListener } from '@/hooks/useGlobalRefresh';
import { auth as authStore } from '@/utils/localStore';
import { isUserAcademyAdmin, isUserSuperAdmin } from '@/utils/roleUtils';
import { useBugReportingTranslation } from '../locales';
import type {
  BugReportFormPayload,
  BugReportItem,
  BugReportStatus,
  BugReportSummary,
} from '../types';

const DEFAULT_SUMMARY: BugReportSummary = {
  total_count: 0,
  new_count: 0,
  investigating_count: 0,
  resolved_count: 0,
  blocker_count: 0,
};

export function useBugReports() {
  const { activeTenantId } = useTenant();
  const { showToast } = useToast();
  const { t } = useBugReportingTranslation();
  const [globalQuery, setGlobalQuery] = useGlobalPageSearch();

  const [reports, setReports] = useState<BugReportItem[]>([]);
  const [summary, setSummary] = useState<BugReportSummary>(DEFAULT_SUMMARY);
  const [loading, setLoading] = useState<boolean>(true);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [severityFilter, setSeverityFilter] = useState<string>('ALL');

  const isAdmin = useMemo(() => {
    const user = authStore.getUser();
    if (!user) return false;
    return isUserSuperAdmin(user) || isUserAcademyAdmin(user);
  }, [activeTenantId]);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const [listRes, sumRes] = await Promise.allSettled([
        getBugReports({
          status: statusFilter,
          severity: severityFilter,
          search: globalQuery,
        }),
        getBugReportSummary(),
      ]);
      if (listRes.status === 'fulfilled') setReports(listRes.value);
      if (sumRes.status === 'fulfilled' && sumRes.value) setSummary(sumRes.value);
    } catch (err: any) {
      showToast(err?.message || 'Failed to load bug reports', 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, severityFilter, globalQuery, activeTenantId, showToast]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  useGlobalRefreshListener(() => {
    void loadReports();
  });

  const handleSaveReport = useCallback(
    async (payload: BugReportFormPayload, existingId?: string) => {
      if (existingId) {
        await updateBugReport(existingId, payload);
        showToast(t('updateSuccess', 'Bug report updated successfully.'), 'success');
      } else {
        await createBugReport(payload);
        showToast(t('createSuccess', 'Bug report submitted successfully.'), 'success');
      }
      await loadReports();
    },
    [loadReports, showToast, t]
  );

  const handleTriage = useCallback(
    async (id: string, status: BugReportStatus, adminNotes?: string) => {
      const updated = await triageBugReport(id, status, adminNotes);
      showToast(t('updateSuccess', 'Bug report updated successfully.'), 'success');
      await loadReports();
      return updated;
    },
    [loadReports, showToast, t]
  );

  const handleDelete = useCallback(
    async (id: string) => {
      await deleteBugReport(id);
      showToast(t('deleteSuccess', 'Bug report deleted.'), 'success');
      await loadReports();
    },
    [loadReports, showToast, t]
  );

  const hasActiveFilters =
    statusFilter !== 'ALL' ||
    severityFilter !== 'ALL' ||
    Boolean(globalQuery.trim());

  const activeFilterCount =
    (statusFilter !== 'ALL' ? 1 : 0) +
    (severityFilter !== 'ALL' ? 1 : 0) +
    (globalQuery.trim() ? 1 : 0);

  const resetFilters = useCallback(() => {
    setStatusFilter('ALL');
    setSeverityFilter('ALL');
    setGlobalQuery('');
  }, [setGlobalQuery]);

  return {
    reports,
    summary,
    loading,
    isAdmin,
    globalQuery,
    statusFilter,
    setStatusFilter,
    severityFilter,
    setSeverityFilter,
    hasActiveFilters,
    activeFilterCount,
    resetFilters,
    handleSaveReport,
    handleTriage,
    handleDelete,
  };
}
