import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  getGuardianList,
  getGuardianKpis,
  deleteGuardianProfile,
  toggleGuardianPortal,
  resetGuardianCredentials,
  triggerAdmissionAccountsBackfill,
} from '@/api/guardians';
import { useToast } from '@/context/ToastContext';
import type {
  GuardianCredentialResetPayload,
  GuardianDirectoryFilterState,
  GuardianKpis,
  GuardianRecord,
} from '../types';

export interface UseGuardianDirectoryResult {
  guardians: GuardianRecord[];
  filteredGuardians: GuardianRecord[];
  kpis: GuardianKpis;
  loading: boolean;
  isRefreshing: boolean;
  isSyncingAccounts: boolean;
  filters: GuardianDirectoryFilterState;
  setFilter: <K extends keyof GuardianDirectoryFilterState>(
    key: K,
    value: GuardianDirectoryFilterState[K]
  ) => void;
  resetFilters: () => void;
  hasActiveFilters: boolean;
  activeFilterCount: number;
  reload: (silent?: boolean) => Promise<void>;
  handleTogglePortal: (guardian: GuardianRecord) => Promise<void>;
  handleResetCredentials: (guardian: GuardianRecord) => Promise<GuardianCredentialResetPayload | null>;
  handleDeleteGuardian: (guardian: GuardianRecord) => Promise<void>;
  handleSyncAdmissionAccounts: () => Promise<any>;
}

const DEFAULT_FILTERS: GuardianDirectoryFilterState = {
  search: '',
  portal_status: 'ALL',
  ward_filter: 'ALL',
  department_id: 'ALL',
  class_id: 'ALL',
};

export interface UseGuardianDirectoryOptions {
  classDepartmentMap?: Record<string, string>;
}

/**
 * Shared stateful hook powering Guardian Directory, Credential Center,
 * KPI aggregation, filtering, portal toggling, credential resets, and backfill sync.
 */
export function useGuardianDirectory(
  options: UseGuardianDirectoryOptions = {}
): UseGuardianDirectoryResult {
  const { classDepartmentMap = {} } = options;
  const { showToast } = useToast();
  const [guardians, setGuardians] = useState<GuardianRecord[]>([]);
  const [kpis, setKpis] = useState<GuardianKpis>({
    total_guardians: 0,
    active_portal: 0,
    disabled_portal: 0,
    multi_ward_guardians: 0,
    total_linked_students: 0,
    total_communications: 0,
  });
  const [filters, setFilters] = useState<GuardianDirectoryFilterState>(DEFAULT_FILTERS);
  const [loading, setLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isSyncingAccounts, setIsSyncingAccounts] = useState<boolean>(false);

  const reload = useCallback(async (silent = false) => {
    if (silent) setIsRefreshing(true);
    else setLoading(true);
    try {
      const [listData, kpiData] = await Promise.all([
        getGuardianList(),
        getGuardianKpis(),
      ]);
      setGuardians(listData);
      setKpis(kpiData);
    } catch (err: any) {
      showToast(err?.message || 'Failed to load guardians.', 'error');
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, [showToast]);

  useEffect(() => {
    reload(false);
  }, [reload]);

  const setFilter = useCallback(
    <K extends keyof GuardianDirectoryFilterState>(
      key: K,
      value: GuardianDirectoryFilterState[K]
    ) => {
      setFilters((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  const resetFilters = useCallback(() => {
    setFilters(DEFAULT_FILTERS);
  }, []);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.search.trim()) count++;
    if (filters.portal_status !== 'ALL') count++;
    if (filters.ward_filter !== 'ALL') count++;
    if (filters.department_id !== 'ALL') count++;
    if (filters.class_id !== 'ALL') count++;
    return count;
  }, [filters]);

  const filteredGuardians = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return guardians.filter((g) => {
      if (q) {
        const haystacks = [
          g.name_en,
          g.name_bn,
          g.guardian_code,
          g.phone_number,
          g.email,
          g.alternate_phone,
          g.nid_no,
          ...(g.wards || []).flatMap((w) => [w.name, w.name_en, w.uniq_id, w.student_id_card_number]),
        ]
          .filter(Boolean)
          .map((s) => String(s).toLowerCase());
        if (!haystacks.some((s) => s.includes(q))) return false;
      }

      if (filters.portal_status === 'active' && !(g.portal_enabled && g.is_user_active !== false)) {
        return false;
      }
      if (filters.portal_status === 'disabled' && g.portal_enabled && g.is_user_active !== false) {
        return false;
      }

      if (filters.ward_filter === 'multi' && g.wards_count < 2) return false;
      if (filters.ward_filter === 'single' && g.wards_count !== 1) return false;
      if (filters.ward_filter === 'unlinked' && g.wards_count > 0) return false;

      if (filters.department_id !== 'ALL') {
        const hasDepartment = (g.wards || []).some((w) => {
          const resolvedDeptId =
            w.department_id || (w.class_id ? classDepartmentMap[String(w.class_id)] : undefined);
          return String(resolvedDeptId || '') === String(filters.department_id);
        });
        if (!hasDepartment) return false;
      }

      if (filters.class_id !== 'ALL') {
        const hasClass = (g.wards || []).some(
          (w) => String(w.class_id || '') === String(filters.class_id)
        );
        if (!hasClass) return false;
      }

      return true;
    });
  }, [guardians, filters, classDepartmentMap]);

  const handleTogglePortal = useCallback(
    async (guardian: GuardianRecord) => {
      const nextState = !(guardian.portal_enabled && guardian.is_user_active !== false);
      try {
        const updated = await toggleGuardianPortal(guardian.id, nextState);
        setGuardians((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
        showToast(
          nextState ? 'Guardian portal login enabled.' : 'Guardian portal login disabled.',
          'success'
        );
      } catch (err: any) {
        showToast(err?.message || 'Failed to update portal access.', 'error');
      }
    },
    [showToast]
  );

  const handleResetCredentials = useCallback(
    async (guardian: GuardianRecord): Promise<GuardianCredentialResetPayload | null> => {
      try {
        const creds = await resetGuardianCredentials(guardian.id);
        await reload(true);
        showToast('Portal password reset successfully.', 'success');
        return creds;
      } catch (err: any) {
        showToast(err?.message || 'Failed to reset credentials.', 'error');
        return null;
      }
    },
    [reload, showToast]
  );

  const handleDeleteGuardian = useCallback(
    async (guardian: GuardianRecord) => {
      try {
        await deleteGuardianProfile(guardian.id);
        setGuardians((prev) => prev.filter((g) => g.id !== guardian.id));
        showToast('Guardian profile moved to archive.', 'success');
      } catch (err: any) {
        showToast(err?.message || 'Failed to remove guardian.', 'error');
      }
    },
    [showToast]
  );

  const handleSyncAdmissionAccounts = useCallback(async () => {
    setIsSyncingAccounts(true);
    try {
      const summary = await triggerAdmissionAccountsBackfill(false);
      await reload(true);
      showToast(
        `Synced ${summary.student_accounts_created} student and ${summary.guardian_accounts_created} guardian accounts.`,
        'success'
      );
      return summary;
    } catch (err: any) {
      showToast(err?.message || 'Failed to synchronize admission accounts.', 'error');
      return null;
    } finally {
      setIsSyncingAccounts(false);
    }
  }, [reload, showToast]);

  return {
    guardians,
    filteredGuardians,
    kpis,
    loading,
    isRefreshing,
    isSyncingAccounts,
    filters,
    setFilter,
    resetFilters,
    hasActiveFilters: activeFilterCount > 0,
    activeFilterCount,
    reload,
    handleTogglePortal,
    handleResetCredentials,
    handleDeleteGuardian,
    handleSyncAdmissionAccounts,
  };
}
