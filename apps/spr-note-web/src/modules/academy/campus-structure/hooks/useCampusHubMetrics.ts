import { useState, useEffect, useCallback } from 'react';
import { getBranchMetrics } from '@/api/academy';
import { getInstitutionMetrics } from '@/api/institutions';
import { academicYearsStore } from '@/utils/localStore';
import type { BranchMetrics, InstitutionMetrics, AcademicYearMetrics } from '../types';

const DEFAULT_BRANCH_METRICS: BranchMetrics = {
  total_branches: 0,
  main_campuses: 0,
  sub_branches: 0,
  total_capacity: 0,
  total_sections: 0,
  total_students: 0,
  active_in_charges: 0,
};

const DEFAULT_INST_METRICS: InstitutionMetrics = {
  total_institutions: 0,
  verified_institutions: 0,
  total_active_students: 0,
  total_staff: 0,
};

const DEFAULT_YEAR_METRICS: AcademicYearMetrics = {
  total_years: 0,
  active_year_name: 'None',
  total_terms: 0,
  avg_terms_per_year: 0,
};

function getMetricsCacheKey(tenantId: string | number | null | undefined): string {
  return `spr_campus_hub_metrics_${tenantId || 'default'}_v2`;
}

export function useCampusHubMetrics(activeTenantId: string | number | null | undefined) {
  const initialSnapshot = (() => {
    try {
      const raw = localStorage.getItem(getMetricsCacheKey(activeTenantId));
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          branchMetrics: parsed.branchMetrics || DEFAULT_BRANCH_METRICS,
          instMetrics: parsed.instMetrics || DEFAULT_INST_METRICS,
        };
      }
    } catch {
      // ignore storage errors
    }
    return {
      branchMetrics: DEFAULT_BRANCH_METRICS,
      instMetrics: DEFAULT_INST_METRICS,
    };
  })();

  const [branchMetrics, setBranchMetrics] = useState<BranchMetrics>(initialSnapshot.branchMetrics);
  const [instMetrics, setInstMetrics] = useState<InstitutionMetrics>(initialSnapshot.instMetrics);
  const [academicYearMetrics, setAcademicYearMetrics] = useState<AcademicYearMetrics>(DEFAULT_YEAR_METRICS);

  const loadAllMetrics = useCallback(async () => {
    let nextBr = DEFAULT_BRANCH_METRICS;
    let nextInst = DEFAULT_INST_METRICS;

    try {
      const [brRes, instRes] = await Promise.allSettled([
        getBranchMetrics(),
        getInstitutionMetrics(),
      ]);

      if (brRes.status === 'fulfilled' && brRes.value) {
        nextBr = brRes.value;
        setBranchMetrics(nextBr);
      }
      if (instRes.status === 'fulfilled' && instRes.value) {
        nextInst = instRes.value;
        setInstMetrics(nextInst);
      }

      try {
        localStorage.setItem(
          getMetricsCacheKey(activeTenantId),
          JSON.stringify({ branchMetrics: nextBr, instMetrics: nextInst })
        );
      } catch {
        // ignore quota errors
      }
    } catch {
      // graceful fallback
    }

    try {
      const tenantStr = activeTenantId != null ? String(activeTenantId) : undefined;
      const years = academicYearsStore.getAcademicYears(tenantStr);
      const activeYear = academicYearsStore.getActiveYear(tenantStr);
      const totalTerms = years.reduce((acc: number, y: any) => acc + (y.terms?.length || 0), 0);
      setAcademicYearMetrics({
        total_years: years.length,
        active_year_name: activeYear ? activeYear.name : 'None',
        total_terms: totalTerms,
        avg_terms_per_year: years.length > 0 ? (totalTerms / years.length).toFixed(1) : 0,
      });
    } catch {
      // ignore localStore errors
    }
  }, [activeTenantId]);

  useEffect(() => {
    loadAllMetrics();

    const handleRefresh = () => loadAllMetrics();
    window.addEventListener('spr_tenant_changed', handleRefresh);
    window.addEventListener('spr_academic_years_updated', handleRefresh);
    window.addEventListener('spr_branches_updated', handleRefresh);
    return () => {
      window.removeEventListener('spr_tenant_changed', handleRefresh);
      window.removeEventListener('spr_academic_years_updated', handleRefresh);
      window.removeEventListener('spr_branches_updated', handleRefresh);
    };
  }, [loadAllMetrics]);

  return {
    branchMetrics,
    instMetrics,
    academicYearMetrics,
    loadAllMetrics,
  };
}
