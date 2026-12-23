import { useState, useEffect, useCallback } from 'react';
import { useTenant } from '@/context/TenantContext';
import {
  financePoliciesStore,
  type FinancePolicyConfig,
} from '@/stores/financePoliciesStore';
import { useFinanceTranslation } from '../locales';

/**
 * Single Source of Truth hook for institutional currency symbol, code, and formatting.
 * Automatically stays synchronized when Finance Policies are updated.
 */
export function useFinanceCurrency() {
  const { activeTenantId } = useTenant() as { activeTenantId?: string | null };
  const { formatNumber } = useFinanceTranslation();

  const [policy, setPolicy] = useState<FinancePolicyConfig>(() =>
    financePoliciesStore.getPolicies(activeTenantId)
  );

  useEffect(() => {
    setPolicy(financePoliciesStore.getPolicies(activeTenantId));
    const handlePolicyUpdate = (e: Event) => {
      const detail = (e as CustomEvent<FinancePolicyConfig>).detail;
      setPolicy(detail || financePoliciesStore.getPolicies(activeTenantId));
    };
    window.addEventListener('spr_finance_policies_updated', handlePolicyUpdate);
    return () => window.removeEventListener('spr_finance_policies_updated', handlePolicyUpdate);
  }, [activeTenantId]);

  const symbol = policy.currency_symbol || '৳';
  const code = policy.currency_code || 'BDT';

  const formatMoney = useCallback(
    (
      amount: number | string | null | undefined,
      options?: { decimals?: number; showSign?: boolean }
    ) => {
      const num = Number(amount || 0);
      const safeNum = Number.isFinite(num) ? num : 0;
      const decimals = options?.decimals ?? 0;
      const absFormatted = formatNumber(
        Math.abs(safeNum).toLocaleString(undefined, {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        })
      );
      const sign =
        safeNum < 0 ? '-' : options?.showSign && safeNum > 0 ? '+' : '';
      return `${sign}${symbol} ${absFormatted}`;
    },
    [symbol, formatNumber]
  );

  return {
    symbol,
    code,
    policy,
    formatMoney,
  };
}
