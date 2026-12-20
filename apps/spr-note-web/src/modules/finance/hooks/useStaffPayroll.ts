import { useState, useEffect, useCallback } from 'react';
import { financeApi } from '@/api/financeApi';
import { useTenant } from '@/context/TenantContext';
import type {
  StaffPayrollRun,
  StaffPayslip,
  StaffSalaryAdvance,
  StaffPayHead,
  StaffSalaryStructureItem,
} from '../types';

export function useStaffPayroll() {
  const { activeTenantId } = useTenant();
  const [payrollRuns, setPayrollRuns] = useState<StaffPayrollRun[]>([]);
  const [payslips, setPayslips] = useState<StaffPayslip[]>([]);
  const [advances, setAdvances] = useState<StaffSalaryAdvance[]>([]);
  const [payHeads, setPayHeads] = useState<StaffPayHead[]>([]);
  const [salaryStructures, setSalaryStructures] = useState<StaffSalaryStructureItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchPayrollData = useCallback(async () => {
    setLoading(true);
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
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to fetch payroll data');
    } finally {
      setLoading(false);
    }
  }, [activeTenantId]);

  useEffect(() => {
    fetchPayrollData();
  }, [fetchPayrollData]);

  useEffect(() => {
    const handleTenantChange = () => {
      fetchPayrollData();
    };
    window.addEventListener('spr_tenant_changed', handleTenantChange);
    return () => window.removeEventListener('spr_tenant_changed', handleTenantChange);
  }, [fetchPayrollData]);

  const processPayrollMonth = async (month: string) => {
    const res = await financeApi.processPayrollMonth(month);
    await fetchPayrollData();
    return res;
  };

  const requestAdvance = async (payload: Partial<StaffSalaryAdvance>) => {
    const res = await financeApi.createSalaryAdvance(payload);
    await fetchPayrollData();
    return res;
  };

  const disburseAdvance = async (advanceId: string) => {
    const res = await financeApi.disburseAdvance(advanceId);
    await fetchPayrollData();
    return res;
  };

  const createPayHead = async (payload: Partial<StaffPayHead>) => {
    const res = await financeApi.createPayHead(payload);
    await fetchPayrollData();
    return res;
  };

  const updatePayHead = async (id: string, payload: Partial<StaffPayHead>) => {
    const res = await financeApi.updatePayHead(id, payload);
    await fetchPayrollData();
    return res;
  };

  const deletePayHead = async (id: string) => {
    await financeApi.deletePayHead(id);
    await fetchPayrollData();
  };

  const createSalaryStructure = async (payload: Partial<StaffSalaryStructureItem>) => {
    const res = await financeApi.createSalaryStructure(payload);
    await fetchPayrollData();
    return res;
  };

  const updateSalaryStructure = async (id: string, payload: Partial<StaffSalaryStructureItem>) => {
    const res = await financeApi.updateSalaryStructure(id, payload);
    await fetchPayrollData();
    return res;
  };

  const deleteSalaryStructure = async (id: string) => {
    await financeApi.deleteSalaryStructure(id);
    await fetchPayrollData();
  };

  return {
    payrollRuns,
    payslips,
    advances,
    payHeads,
    salaryStructures,
    loading,
    error,
    refreshPayroll: fetchPayrollData,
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
