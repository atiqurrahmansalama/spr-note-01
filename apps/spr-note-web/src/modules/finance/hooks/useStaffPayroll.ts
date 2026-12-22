import { useState, useEffect, useCallback } from 'react';
import { financeApi } from '@/api/financeApi';
import { useTenant } from '@/context/TenantContext';
import { readFinanceCache, writeFinanceCache } from '../utils/financeCache';
import type {
  StaffPayrollRun,
  StaffPayslip,
  StaffSalaryAdvance,
  StaffPayHead,
  StaffSalaryStructureItem,
} from '../types';

export interface UseStaffPayrollOptions {
  enabled?: boolean;
}

export function useStaffPayroll(options: UseStaffPayrollOptions = {}) {
  const { enabled = true } = options;
  const { activeTenantId } = useTenant();
  const initial = readFinanceCache(activeTenantId);

  const [payrollRuns, setPayrollRuns] = useState<StaffPayrollRun[]>(
    () => initial.payrollRuns || []
  );
  const [payslips, setPayslips] = useState<StaffPayslip[]>(() => initial.payslips || []);
  const [advances, setAdvances] = useState<StaffSalaryAdvance[]>(() => initial.advances || []);
  const [payHeads, setPayHeads] = useState<StaffPayHead[]>(() => initial.payHeads || []);
  const [salaryStructures, setSalaryStructures] = useState<StaffSalaryStructureItem[]>(
    () => initial.salaryStructures || []
  );
  const [loading, setLoading] = useState<boolean>(() => !initial.payslips);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const cached = readFinanceCache(activeTenantId);
    setPayrollRuns(cached.payrollRuns || []);
    setPayslips(cached.payslips || []);
    setAdvances(cached.advances || []);
    setPayHeads(cached.payHeads || []);
    setSalaryStructures(cached.salaryStructures || []);
    setLoading(!cached.payslips);
  }, [activeTenantId]);

  const fetchPayrollData = useCallback(
    async (force = false) => {
      if (!enabled && !force) return;
      const hasCache = Boolean(readFinanceCache(activeTenantId).payslips);
      if (!hasCache) setLoading(true);
      setRefreshing(true);
      setError(null);
      try {
        const [runsData, slipsData, advData, headData, structData] = await Promise.all([
          financeApi.getPayrollRuns(),
          financeApi.getPayslips(),
          financeApi.getSalaryAdvances(),
          financeApi.getPayHeads(),
          financeApi.getSalaryStructures(),
        ]);
        setPayrollRuns(runsData);
        setPayslips(slipsData);
        setAdvances(advData);
        setPayHeads(headData);
        setSalaryStructures(structData);
        writeFinanceCache(activeTenantId, {
          payrollRuns: runsData,
          payslips: slipsData,
          advances: advData,
          payHeads: headData,
          salaryStructures: structData,
        });
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to fetch payroll data');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activeTenantId, enabled]
  );

  useEffect(() => {
    if (enabled) {
      fetchPayrollData();
    }
  }, [enabled, fetchPayrollData]);

  useEffect(() => {
    const handleTenantChange = () => {
      if (enabled) fetchPayrollData(true);
    };
    window.addEventListener('spr_tenant_changed', handleTenantChange);
    return () => window.removeEventListener('spr_tenant_changed', handleTenantChange);
  }, [enabled, fetchPayrollData]);

  const processPayrollMonth = async (month: string) => {
    const res = await financeApi.processPayrollMonth(month);
    await fetchPayrollData(true);
    return res;
  };

  const requestAdvance = async (payload: Partial<StaffSalaryAdvance>) => {
    const res = await financeApi.createSalaryAdvance(payload);
    await fetchPayrollData(true);
    return res;
  };

  const disburseAdvance = async (advanceId: string) => {
    const res = await financeApi.disburseAdvance(advanceId);
    await fetchPayrollData(true);
    return res;
  };

  const createPayHead = async (payload: Partial<StaffPayHead>) => {
    const res = await financeApi.createPayHead(payload);
    await fetchPayrollData(true);
    return res;
  };

  const updatePayHead = async (id: string, payload: Partial<StaffPayHead>) => {
    const res = await financeApi.updatePayHead(id, payload);
    await fetchPayrollData(true);
    return res;
  };

  const deletePayHead = async (id: string) => {
    await financeApi.deletePayHead(id);
    await fetchPayrollData(true);
  };

  const createSalaryStructure = async (payload: Partial<StaffSalaryStructureItem>) => {
    const res = await financeApi.createSalaryStructure(payload);
    await fetchPayrollData(true);
    return res;
  };

  const updateSalaryStructure = async (id: string, payload: Partial<StaffSalaryStructureItem>) => {
    const res = await financeApi.updateSalaryStructure(id, payload);
    await fetchPayrollData(true);
    return res;
  };

  const deleteSalaryStructure = async (id: string) => {
    await financeApi.deleteSalaryStructure(id);
    await fetchPayrollData(true);
  };

  return {
    payrollRuns,
    payslips,
    advances,
    payHeads,
    salaryStructures,
    loading,
    refreshing,
    error,
    refreshPayroll: () => fetchPayrollData(true),
    processPayrollMonth,
    requestAdvance,
    disburseAdvance,
    createPayHead,
    updatePayHead,
    deletePayHead,
    createSalaryStructure,
    updateSalaryStructure,
    deleteSalaryStructure,
  };
}
