import { useState, useEffect, useCallback } from 'react';
import { financeApi } from '@/api/financeApi';
import { useTenant } from '@/context/TenantContext';
import type {
  ChartOfAccount,
  FinancialVoucher,
  InstitutionalFund,
  FiscalYear,
  DepartmentBudget,
  FinancialAuditLog,
  TrialBalanceReportData,
  IncomeExpenseReportData,
  DuesAgingReportData,
} from '../types';

export function useGeneralLedger() {
  const { activeTenantId } = useTenant();
  const [accounts, setAccounts] = useState<ChartOfAccount[]>([]);
  const [vouchers, setVouchers] = useState<FinancialVoucher[]>([]);
  const [funds, setFunds] = useState<InstitutionalFund[]>([]);
  const [fiscalYears, setFiscalYears] = useState<FiscalYear[]>([]);
  const [budgets, setBudgets] = useState<DepartmentBudget[]>([]);
  const [auditLogs, setAuditLogs] = useState<FinancialAuditLog[]>([]);
  const [trialBalance, setTrialBalance] = useState<TrialBalanceReportData | null>(null);
  const [incomeExpense, setIncomeExpense] = useState<IncomeExpenseReportData | null>(null);
  const [duesAging, setDuesAging] = useState<DuesAgingReportData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchLedgerData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [accData, vchData, fndData, fyData, bdgData, logData] = await Promise.all([
        financeApi.getAccounts(),
        financeApi.getVouchers(),
        financeApi.getFunds(),
        financeApi.getFiscalYears(),
        financeApi.getBudgets(),
        financeApi.getAuditLogs(),
      ]);
      setAccounts(accData);
      setVouchers(vchData);
      setFunds(fndData);
      setFiscalYears(fyData);
      setBudgets(bdgData);
      setAuditLogs(logData);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to fetch general ledger data');
    } finally {
      setLoading(false);
    }
  }, [activeTenantId]);

  useEffect(() => {
    fetchLedgerData();
  }, [fetchLedgerData]);

  useEffect(() => {
    const handleTenantChange = () => {
      fetchLedgerData();
    };
    window.addEventListener('spr_tenant_changed', handleTenantChange);
    return () => window.removeEventListener('spr_tenant_changed', handleTenantChange);
  }, [fetchLedgerData]);

  const createVoucher = async (payload: Record<string, unknown>) => {
    const res = await financeApi.createVoucher(payload);
    await fetchLedgerData();
    return res;
  };

  const reverseVoucher = async (voucherId: string) => {
    const res = await financeApi.reverseVoucher(voucherId);
    await fetchLedgerData();
    return res;
  };

  const createAccount = async (payload: Partial<ChartOfAccount>) => {
    const res = await financeApi.createAccount(payload);
    await fetchLedgerData();
    return res;
  };

  const createFund = async (payload: Partial<InstitutionalFund>) => {
    const res = await financeApi.createFund(payload);
    await fetchLedgerData();
    return res;
  };

  const updateFund = async (id: string, payload: Partial<InstitutionalFund>) => {
    const res = await financeApi.updateFund(id, payload);
    await fetchLedgerData();
    return res;
  };

  const createFiscalYear = async (payload: Partial<FiscalYear>) => {
    const res = await financeApi.createFiscalYear(payload);
    await fetchLedgerData();
    return res;
  };

  const updateFiscalYear = async (id: string, payload: Partial<FiscalYear>) => {
    const res = await financeApi.updateFiscalYear(id, payload);
    await fetchLedgerData();
    return res;
  };

  const createBudget = async (payload: Partial<DepartmentBudget>) => {
    const res = await financeApi.createBudget(payload);
    await fetchLedgerData();
    return res;
  };

  const updateBudget = async (id: string, payload: Partial<DepartmentBudget>) => {
    const res = await financeApi.updateBudget(id, payload);
    await fetchLedgerData();
    return res;
  };

  const deleteBudget = async (id: string) => {
    await financeApi.deleteBudget(id);
    await fetchLedgerData();
  };

  const fetchTrialBalance = useCallback(async () => {
    const data = await financeApi.getTrialBalance();
    setTrialBalance(data);
    return data;
  }, []);

  const fetchIncomeExpense = useCallback(async () => {
    const data = await financeApi.getIncomeExpenseStatement();
    setIncomeExpense(data);
    return data;
  }, []);

  const fetchDuesAging = useCallback(async () => {
    const data = await financeApi.getDuesAgingReport();
    setDuesAging(data);
    return data;
  }, []);

  return {
    accounts,
    vouchers,
    funds,
    fiscalYears,
    budgets,
    auditLogs,
    trialBalance,
    incomeExpense,
    duesAging,
    loading,
    error,
    refreshLedger: fetchLedgerData,
    createVoucher,
    reverseVoucher,
    createAccount,
    createFund,
    updateFund,
    createFiscalYear,
    updateFiscalYear,
    createBudget,
    updateBudget,
    deleteBudget,
    fetchTrialBalance,
    fetchIncomeExpense,
    fetchDuesAging,
  };
}
