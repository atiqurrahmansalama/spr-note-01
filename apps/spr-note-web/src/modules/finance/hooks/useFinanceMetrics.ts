import { useState, useEffect, useCallback } from 'react';
import { financeApi } from '@/api/financeApi';
import { useTenant } from '@/context/TenantContext';
import type { FinanceKpis, InstitutionalFund } from '../types';

export function useFinanceMetrics() {
  const { activeTenantId } = useTenant();
  const [kpis, setKpis] = useState<FinanceKpis | null>(null);
  const [funds, setFunds] = useState<InstitutionalFund[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchMetrics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [kpiData, fundData] = await Promise.all([
        financeApi.getDashboardKpis(),
        financeApi.getFunds(),
      ]);
      setKpis(kpiData);
      setFunds(fundData);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load financial metrics');
    } finally {
      setLoading(false);
    }
  }, [activeTenantId]);

  useEffect(() => {
    fetchMetrics();
  }, [fetchMetrics]);

  useEffect(() => {
    const handleTenantChange = () => {
      fetchMetrics();
    };
    window.addEventListener('spr_tenant_changed', handleTenantChange);
    return () => window.removeEventListener('spr_tenant_changed', handleTenantChange);
  }, [fetchMetrics]);

  return {
    kpis,
    funds,
    loading,
    error,
    refreshMetrics: fetchMetrics,
  };
}
