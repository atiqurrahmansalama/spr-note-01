import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import { useTenant } from './TenantContext';
import { academicYearsStore, getAcademicYearStatus } from '@/stores/academic';
import { getBranches } from '../api/academy';

export interface AcademicBranchItem {
  id: string | number;
  name?: string;
  branch_type?: string;
  campus_type?: string;
  is_deleted?: boolean;
  [key: string]: any;
}

export interface AcademicTermItem {
  id: string | number;
  name?: string;
  startDate?: string;
  endDate?: string;
  isCurrent?: boolean;
  [key: string]: any;
}

export interface AcademicYearItem {
  id: string | number;
  name?: string;
  startDate?: string;
  endDate?: string;
  isCurrent?: boolean;
  terms?: AcademicTermItem[];
  [key: string]: any;
}

export interface AcademicSessionContextValue {
  branches: AcademicBranchItem[];
  academicYears: AcademicYearItem[];
  terms: AcademicTermItem[];
  activeBranch: AcademicBranchItem | null;
  activeYear: AcademicYearItem | null;
  activeSemester: AcademicTermItem | null;
  activeBranchId: string;
  activeYearId: string;
  activeSemesterId: string | number;
  setActiveBranch: (branch: AcademicBranchItem | string | number) => void;
  setActiveYear: (year: AcademicYearItem | string | number) => void;
  setActiveSemester: (semester: AcademicTermItem | string | number) => void;
  refreshAcademicYears: () => void;
  refreshBranches: () => Promise<void>;
  isSessionReady: boolean;
}

const AcademicSessionContext = createContext<AcademicSessionContextValue | null>(null);

const getBranchStorageKey = (tid?: string) => `spr_active_branch_id_${tid || 'default'}`;
const getYearStorageKey = (tid?: string) => `spr_active_academic_year_id_${tid || 'default'}`;
const getSemesterStorageKey = (tid?: string) => `spr_active_semester_id_${tid || 'default'}`;

export interface AcademicSessionProviderProps {
  children: React.ReactNode;
}

export function AcademicSessionProvider({ children }: AcademicSessionProviderProps): React.JSX.Element {
  const { activeTenantId } = useTenant();
  const tenantId = activeTenantId || 'default';

  const [branches, setBranches] = useState<AcademicBranchItem[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYearItem[]>([]);
  const [isSessionReady, setIsSessionReady] = useState<boolean>(false);

  // Persisted selections — strictly tenant-scoped localStorage keys
  const [activeBranchId, setActiveBranchIdState] = useState<string>(
    () => localStorage.getItem(getBranchStorageKey(tenantId)) || ''
  );
  const [activeYearId, setActiveYearIdState] = useState<string>(
    () => localStorage.getItem(getYearStorageKey(tenantId)) || ''
  );
  const [activeSemesterId, setActiveSemesterIdState] = useState<string>(
    () => localStorage.getItem(getSemesterStorageKey(tenantId)) || ''
  );

  // ─── Setters with Persistence ─────────────────────────────────────────────

  const setActiveBranch = useCallback(
    (branch: AcademicBranchItem | string | number) => {
      const id = typeof branch === 'object' ? branch?.id || '' : branch;
      setActiveBranchIdState(String(id));
      try {
        localStorage.setItem(getBranchStorageKey(tenantId), String(id));
      } catch {
        // ignore
      }
      window.dispatchEvent(
        new CustomEvent('spr_active_session_changed', {
          detail: { type: 'branch', id, tenantId },
        })
      );
    },
    [tenantId]
  );

  const setActiveYear = useCallback(
    (year: AcademicYearItem | string | number) => {
      const id = typeof year === 'object' ? year?.id || '' : year;
      setActiveYearIdState(String(id));
      // Reset semester when year changes
      setActiveSemesterIdState('');
      try {
        localStorage.setItem(getYearStorageKey(tenantId), String(id));
        localStorage.removeItem(getSemesterStorageKey(tenantId));
      } catch {
        // ignore
      }
      window.dispatchEvent(
        new CustomEvent('spr_active_session_changed', {
          detail: { type: 'year', id, tenantId },
        })
      );
    },
    [tenantId]
  );

  const setActiveSemester = useCallback(
    (semester: AcademicTermItem | string | number) => {
      const id = typeof semester === 'object' ? semester?.id || '' : semester;
      setActiveSemesterIdState(String(id));
      try {
        localStorage.setItem(getSemesterStorageKey(tenantId), String(id));
      } catch {
        // ignore
      }
      window.dispatchEvent(
        new CustomEvent('spr_active_session_changed', {
          detail: { type: 'semester', id, tenantId },
        })
      );
    },
    [tenantId]
  );

  // ─── Load Academic Years (Local Store + Event Sync) ──────────────────────

  const loadAcademicYears = useCallback(() => {
    const years = (academicYearsStore.getAcademicYears(tenantId) || []) as AcademicYearItem[];
    setAcademicYears(years);

    // Auto-select active year based on current date (today) or tenant-scoped persisted preference
    const savedYearId = localStorage.getItem(getYearStorageKey(tenantId));
    const dateBasedActiveYear = years.find((y) => getAcademicYearStatus(y.startDate, y.endDate) === 'ACTIVE');

    let currentYear: AcademicYearItem | undefined;
    if (savedYearId) {
      currentYear = years.find((y) => String(y.id) === savedYearId);
    }
    // If no saved year or not found in list, default strictly to current date's active year
    if (!currentYear && years.length > 0) {
      currentYear = dateBasedActiveYear || years.find((y) => y.isCurrent) || years[0];
    }

    if (currentYear) {
      setActiveYearIdState(String(currentYear.id));
      try {
        localStorage.setItem(getYearStorageKey(tenantId), String(currentYear.id));
      } catch {
        // ignore
      }

      // Auto-select current semester/term based on current date
      const savedSemesterId = localStorage.getItem(getSemesterStorageKey(tenantId));
      const today = new Date().toISOString().split('T')[0];
      const dateBasedTerm = currentYear.terms?.find(
        (t) => t.startDate && t.endDate && today >= t.startDate && today <= t.endDate
      );

      let currentTerm: AcademicTermItem | undefined;
      if (savedSemesterId) {
        currentTerm = currentYear.terms?.find((t) => String(t.id) === savedSemesterId);
      }
      if (!currentTerm) {
        currentTerm = dateBasedTerm || currentYear.terms?.find((t) => t.isCurrent) || currentYear.terms?.[0];
      }

      if (currentTerm) {
        setActiveSemesterIdState(String(currentTerm.id));
        try {
          localStorage.setItem(getSemesterStorageKey(tenantId), String(currentTerm.id));
        } catch {
          // ignore
        }
      } else {
        setActiveSemesterIdState('');
      }
    } else {
      setActiveYearIdState('');
      setActiveSemesterIdState('');
    }
  }, [tenantId]);

  // ─── Load Branches (API) ─────────────────────────────────────────────────

  const loadBranches = useCallback(async () => {
    try {
      if (typeof getBranches === 'function') {
        const params: Record<string, any> = { type: 'ALL' };
        if (tenantId && tenantId !== 'default' && tenantId !== 'ALL') {
          params.institution = tenantId;
        }
        const result = await getBranches(params);
        const list = (Array.isArray(result) ? result : result?.results || []) as AcademicBranchItem[];
        const activeBranches = list.filter((b) => !b.is_deleted);
        setBranches(activeBranches);

        // Auto-select first branch if nothing persisted or saved branch is not in activeBranches
        const branchStorageKey = getBranchStorageKey(tenantId);
        const savedBranchId = localStorage.getItem(branchStorageKey);
        const existsInCurrent = activeBranches.some((b) => String(b.id) === savedBranchId);
        if ((!savedBranchId || !existsInCurrent) && activeBranches.length > 0) {
          const main =
            activeBranches.find((b) => b.branch_type === 'MAIN_CAMPUS' || b.campus_type === 'MAIN_CAMPUS') ||
            activeBranches[0];
          setActiveBranchIdState(String(main.id));
          try {
            localStorage.setItem(branchStorageKey, String(main.id));
          } catch {
            // ignore
          }
        } else if (existsInCurrent && savedBranchId) {
          setActiveBranchIdState(savedBranchId);
        } else {
          setActiveBranchIdState('');
        }
      }
    } catch {
      // Branch API might not exist in all setups — gracefully degrade
    }
  }, [tenantId]);

  // ─── Initial Load & Pristine Tenant Context Switching ────────────────────

  useEffect(() => {
    setIsSessionReady(false);
    setBranches([]);
    setActiveBranchIdState(localStorage.getItem(getBranchStorageKey(tenantId)) || '');

    const init = async () => {
      loadAcademicYears();
      await loadBranches();
      setIsSessionReady(true);
    };

    init();
  }, [tenantId, loadAcademicYears, loadBranches]);

  // ─── React to System-Wide Update Events ──────────────────────────────────

  useEffect(() => {
    const handleYearsUpdate = () => loadAcademicYears();
    const handleBranchUpdate = () => loadBranches();
    const handleTenantChange = () => {
      loadAcademicYears();
      loadBranches();
    };

    window.addEventListener('spr_academic_years_updated', handleYearsUpdate);
    window.addEventListener('spr_branches_updated', handleBranchUpdate);
    window.addEventListener('spr_tenant_changed', handleTenantChange);

    return () => {
      window.removeEventListener('spr_academic_years_updated', handleYearsUpdate);
      window.removeEventListener('spr_branches_updated', handleBranchUpdate);
      window.removeEventListener('spr_tenant_changed', handleTenantChange);
    };
  }, [loadAcademicYears, loadBranches]);

  // ─── Derived Values ───────────────────────────────────────────────────────

  const activeBranch = useMemo(() => {
    if (!branches || branches.length === 0) return null;
    const found = branches.find((b) => String(b.id) === activeBranchId);
    if (found) return found;
    return (
      branches.find((b) => b.branch_type === 'MAIN_CAMPUS' || b.campus_type === 'MAIN_CAMPUS') || branches[0] || null
    );
  }, [branches, activeBranchId]);

  const activeYear = useMemo(
    () =>
      academicYears.find((y) => String(y.id) === activeYearId) ||
      academicYears.find((y) => y.isCurrent) ||
      academicYears[0] ||
      null,
    [academicYears, activeYearId]
  );

  const terms = useMemo(() => activeYear?.terms || [], [activeYear]);

  const activeSemester = useMemo(
    () =>
      terms.find((t) => String(t.id) === activeSemesterId) ||
      terms.find((t) => t.isCurrent) ||
      terms[0] ||
      null,
    [terms, activeSemesterId]
  );

  // ─── Context Value ────────────────────────────────────────────────────────

  const contextValue = useMemo<AcademicSessionContextValue>(
    () => ({
      branches,
      academicYears,
      terms,
      activeBranch,
      activeYear,
      activeSemester,
      activeBranchId,
      activeYearId,
      activeSemesterId: activeSemester?.id || activeSemesterId,
      setActiveBranch,
      setActiveYear,
      setActiveSemester,
      refreshAcademicYears: loadAcademicYears,
      refreshBranches: loadBranches,
      isSessionReady,
    }),
    [
      branches,
      academicYears,
      terms,
      activeBranch,
      activeYear,
      activeSemester,
      activeBranchId,
      activeYearId,
      activeSemesterId,
      setActiveBranch,
      setActiveYear,
      setActiveSemester,
      loadAcademicYears,
      loadBranches,
      isSessionReady,
    ]
  );

  return <AcademicSessionContext.Provider value={contextValue}>{children}</AcademicSessionContext.Provider>;
}

export function useAcademicSession(): AcademicSessionContextValue {
  const ctx = useContext(AcademicSessionContext);
  if (!ctx) {
    throw new Error('useAcademicSession must be used within an AcademicSessionProvider.');
  }
  return ctx;
}

export default AcademicSessionContext;
