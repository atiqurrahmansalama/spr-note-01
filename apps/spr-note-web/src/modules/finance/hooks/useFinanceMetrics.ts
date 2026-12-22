import { useState, useEffect, useCallback } from 'react';
import { financeApi } from '@/api/financeApi';
import { useTenant } from '@/context/TenantContext';
import { readFinanceCache, writeFinanceCache } from '../utils/financeCache';
import type { FinanceKpis, InstitutionalFund } from '../types';

export interface UseFinanceMetricsOptions {
  enabled?: boolean;
}

export function useFinanceMetrics(options: UseFinanceMetricsOptions = {}) {
  const { enabled = true } = options;
  const { activeTenantId } = useTenant();
  const [kpis, setKpis] = useState<FinanceKpis | null>(
    () => readFinanceCache(activeTenantId).kpis || null
  );
  const [funds, setFunds] = useState<InstitutionalFund[]>(
    () => readFinanceCache(activeTenantId).funds || []
  );
  const [loading, setLoading] = useState<boolean>(
    () => !readFinanceCache(activeTenantId).kpis
  );
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const cached = readFinanceCache(activeTenantId);
    setKpis(cached.kpis || null);
    setFunds(cached.funds || []);
    setLoading(!cached.kpis);
  }, [activeTenantId]);

  const fetchMetrics = useCallback(
    async (force = false) => {
      if (!enabled && !force) return;
      const hasCache = Boolean(readFinanceCache(activeTenantId).kpis);
      if (!hasCache) setLoading(true);
      setRefreshing(true);
      setError(null);
      try {
        const [kpiData, fundData] = await Promise.all([
          financeApi.getDashboardKpis(),
          financeApi.getFunds(),
        ]);
        setKpis(kpiData);
        setFunds(fundData);
        writeFinanceCache(activeTenantId, { kpis: kpiData, funds: fundData });
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to load financial metrics');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activeTenantId, enabled]
  );

  useEffect(() => {
    if (enabled) {
      fetchMetrics();
    }
  }, [enabled, fetchMetrics]);

  useEffect(() => {
    const handleTenantChange = () => {
      if (enabled) fetchMetrics(true);
    };
    window.addEventListener('spr_tenant_changed', handleTenantChange);
    return () => window.removeEventListener('spr_tenant_changed', handleTenantChange);
  }, [enabled, fetchMetrics]);

  return {
    kpis,
    funds,
    loading,
    refreshing,
    error,
    refreshMetrics: () => fetchMetrics(true),
  };
}
