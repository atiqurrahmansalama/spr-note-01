import { useState, useEffect, useCallback } from 'react';
import { financeApi } from '@/api/financeApi';
import { useTenant } from '@/context/TenantContext';
import { readFinanceCache, writeFinanceCache } from '../utils/financeCache';
import type {
  StudentInvoice,
  MoneyReceipt,
  FeeHead,
  FeeStructure,
  StudentFeeWaiver,
} from '../types';

export interface UseStudentBillingOptions {
  enabled?: boolean;
}

export function useStudentBilling(options: UseStudentBillingOptions = {}) {
  const { enabled = true } = options;
  const { activeTenantId } = useTenant();
  const initial = readFinanceCache(activeTenantId);

  const [invoices, setInvoices] = useState<StudentInvoice[]>(() => initial.invoices || []);
  const [receipts, setReceipts] = useState<MoneyReceipt[]>(() => initial.receipts || []);
  const [feeHeads, setFeeHeads] = useState<FeeHead[]>(() => initial.feeHeads || []);
  const [feeStructures, setFeeStructures] = useState<FeeStructure[]>(
    () => initial.feeStructures || []
  );
  const [waivers, setWaivers] = useState<StudentFeeWaiver[]>(() => initial.waivers || []);
  const [loading, setLoading] = useState<boolean>(() => !initial.invoices);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const cached = readFinanceCache(activeTenantId);
    setInvoices(cached.invoices || []);
    setReceipts(cached.receipts || []);
    setFeeHeads(cached.feeHeads || []);
    setFeeStructures(cached.feeStructures || []);
    setWaivers(cached.waivers || []);
    setLoading(!cached.invoices);
  }, [activeTenantId]);

  const fetchBillingData = useCallback(
    async (force = false) => {
      if (!enabled && !force) return;
      const hasCache = Boolean(readFinanceCache(activeTenantId).invoices);
      if (!hasCache) setLoading(true);
      setRefreshing(true);
      setError(null);
      try {
        const [invData, recData, headData, structData, wavData] = await Promise.all([
          financeApi.getInvoices(),
          financeApi.getReceipts(),
          financeApi.getFeeHeads(),
          financeApi.getFeeStructures(),
          financeApi.getWaivers(),
        ]);
        setInvoices(invData);
        setReceipts(recData);
        setFeeHeads(headData);
        setFeeStructures(structData);
        setWaivers(wavData);
        writeFinanceCache(activeTenantId, {
          invoices: invData,
          receipts: recData,
          feeHeads: headData,
          feeStructures: structData,
          waivers: wavData,
        });
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to fetch billing data');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activeTenantId, enabled]
  );

  useEffect(() => {
    if (enabled) {
      fetchBillingData();
    }
  }, [enabled, fetchBillingData]);

  useEffect(() => {
    const handleTenantChange = () => {
      if (enabled) fetchBillingData(true);
    };
    window.addEventListener('spr_tenant_changed', handleTenantChange);
    return () => window.removeEventListener('spr_tenant_changed', handleTenantChange);
  }, [enabled, fetchBillingData]);

  const collectPayment = async (payload: {
    student_id: string;
    amount_paid: number | string;
    payment_method: string;
    payment_date?: string;
    invoice_id?: string;
    cashier_shift?: string;
    remarks?: string;
  }) => {
    const receipt = await financeApi.collectPosPayment(payload);
    await fetchBillingData(true);
    return receipt;
  };

  const cancelReceipt = async (receiptId: string, reason = '') => {
    const res = await financeApi.cancelReceipt(receiptId, reason);
    await fetchBillingData(true);
    return res;
  };

  const runBatchBilling = async (payload: {
    billing_month: string;
    billing_months?: string[];
    custom_monthly_amount?: number | string;
    due_date: string;
    student_id?: string;
    department_id?: string;
    class_id?: string;
    section_id?: string;
    group_id?: string;
    branch_id?: string;
  }) => {
    const res = await financeApi.generateBatchInvoices(payload);
    await fetchBillingData(true);
    return res;
  };

  const createWaiver = async (payload: Partial<StudentFeeWaiver>) => {
    const res = await financeApi.grantWaiver(payload);
    await fetchBillingData(true);
    return res;
  };

  const createFeeHead = async (payload: Partial<FeeHead>) => {
    const res = await financeApi.createFeeHead(payload);
    await fetchBillingData(true);
    return res;
  };

  const updateFeeHead = async (id: string, payload: Partial<FeeHead>) => {
    const res = await financeApi.updateFeeHead(id, payload);
    await fetchBillingData(true);
    return res;
  };

  const deleteFeeHead = async (id: string) => {
    await financeApi.deleteFeeHead(id);
    await fetchBillingData(true);
  };

  const createFeeStructure = async (payload: Partial<FeeStructure>) => {
    const res = await financeApi.createFeeStructure(payload);
    await fetchBillingData(true);
    return res;
  };

  const updateFeeStructure = async (id: string, payload: Partial<FeeStructure>) => {
    const res = await financeApi.updateFeeStructure(id, payload);
    await fetchBillingData(true);
    return res;
  };

  const deleteFeeStructure = async (id: string) => {
    await financeApi.deleteFeeStructure(id);
    await fetchBillingData(true);
  };

  return {
    invoices,
    receipts,
    feeHeads,
    feeStructures,
    waivers,
    loading,
    refreshing,
    error,
    refreshBilling: () => fetchBillingData(true),
    collectPayment,
    cancelReceipt,
    runBatchBilling,
    createWaiver,
    createFeeHead,
    updateFeeHead,
    deleteFeeHead,
    createFeeStructure,
    updateFeeStructure,
    deleteFeeStructure,
  };
}
