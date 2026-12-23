import { useState, useEffect, useCallback } from 'react';
import { financeApi } from '@/api/financeApi';
import { useTenant } from '@/context/TenantContext';
import { readFinanceCache, writeFinanceCache } from '../utils/financeCache';
import type {
  ChartOfAccount,
  FinancialVoucher,
  InstitutionalFund,
  FiscalYear,
  DepartmentBudget,
  FinancialAuditLog,
  TrialBalanceReportData,
  IncomeExpenseReportData,
  BalanceSheetReportData,
  CashFlowStatementData,
  DayBookReportData,
  DuesAgingReportData,
} from '../types';

export interface UseGeneralLedgerOptions {
  enabled?: boolean;
}

export function useGeneralLedger(options: UseGeneralLedgerOptions = {}) {
  const { enabled = true } = options;
  const { activeTenantId } = useTenant();
  const initial = readFinanceCache(activeTenantId);

  const [accounts, setAccounts] = useState<ChartOfAccount[]>(() => initial.accounts || []);
  const [vouchers, setVouchers] = useState<FinancialVoucher[]>(() => initial.vouchers || []);
  const [funds, setFunds] = useState<InstitutionalFund[]>(() => initial.funds || []);
  const [fiscalYears, setFiscalYears] = useState<FiscalYear[]>(() => initial.fiscalYears || []);
  const [budgets, setBudgets] = useState<DepartmentBudget[]>(() => initial.budgets || []);
  const [auditLogs, setAuditLogs] = useState<FinancialAuditLog[]>(() => initial.auditLogs || []);
  const [trialBalance, setTrialBalance] = useState<TrialBalanceReportData | null>(
    () => initial.trialBalance || null
  );
  const [incomeExpense, setIncomeExpense] = useState<IncomeExpenseReportData | null>(
    () => initial.incomeExpense || null
  );
  const [balanceSheet, setBalanceSheet] = useState<BalanceSheetReportData | null>(
    () => initial.balanceSheet || null
  );
  const [cashFlow, setCashFlow] = useState<CashFlowStatementData | null>(
    () => initial.cashFlow || null
  );
  const [dayBook, setDayBook] = useState<DayBookReportData | null>(
    () => initial.dayBook || null
  );
  const [duesAging, setDuesAging] = useState<DuesAgingReportData | null>(
    () => initial.duesAging || null
  );
  const [loading, setLoading] = useState<boolean>(() => !initial.vouchers);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const cached = readFinanceCache(activeTenantId);
    setAccounts(cached.accounts || []);
    setVouchers(cached.vouchers || []);
    setFunds(cached.funds || []);
    setFiscalYears(cached.fiscalYears || []);
    setBudgets(cached.budgets || []);
    setAuditLogs(cached.auditLogs || []);
    setTrialBalance(cached.trialBalance || null);
    setIncomeExpense(cached.incomeExpense || null);
    setBalanceSheet(cached.balanceSheet || null);
    setCashFlow(cached.cashFlow || null);
    setDayBook(cached.dayBook || null);
    setDuesAging(cached.duesAging || null);
    setLoading(!cached.vouchers);
  }, [activeTenantId]);

  const fetchLedgerData = useCallback(
    async (force = false) => {
      if (!enabled && !force) return;
      const hasCache = Boolean(readFinanceCache(activeTenantId).vouchers);
      if (!hasCache) setLoading(true);
      setRefreshing(true);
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
        writeFinanceCache(activeTenantId, {
          accounts: accData,
          vouchers: vchData,
          funds: fndData,
          fiscalYears: fyData,
          budgets: bdgData,
          auditLogs: logData,
        });
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to fetch general ledger data');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activeTenantId, enabled]
  );

  useEffect(() => {
    if (enabled) {
      fetchLedgerData();
    }
  }, [enabled, fetchLedgerData]);

  useEffect(() => {
    const handleTenantChange = () => {
      if (enabled) fetchLedgerData(true);
    };
    window.addEventListener('spr_tenant_changed', handleTenantChange);
    return () => window.removeEventListener('spr_tenant_changed', handleTenantChange);
  }, [enabled, fetchLedgerData]);

  const createVoucher = async (payload: Record<string, unknown>) => {
    const res = await financeApi.createVoucher(payload);
    await fetchLedgerData(true);
    return res;
  };

  const reverseVoucher = async (voucherId: string, reason = '') => {
    const res = await financeApi.reverseVoucher(voucherId, reason);
    await fetchLedgerData(true);
    return res;
  };

  const approveVoucher = async (voucherId: string) => {
    const res = await financeApi.approveVoucher(voucherId);
    await fetchLedgerData(true);
    return res;
  };

  const rejectVoucher = async (voucherId: string, reason = '') => {
    const res = await financeApi.rejectVoucher(voucherId, reason);
    await fetchLedgerData(true);
    return res;
  };

  const reconcileBalances = async () => {
    const res = await financeApi.reconcileBalances();
    await fetchLedgerData(true);
    return res;
  };

  const createAccount = async (payload: Partial<ChartOfAccount>) => {
    const res = await financeApi.createAccount(payload);
    await fetchLedgerData(true);
    return res;
  };

  const createFund = async (payload: Partial<InstitutionalFund>) => {
    const res = await financeApi.createFund(payload);
    await fetchLedgerData(true);
    return res;
  };

  const updateFund = async (id: string, payload: Partial<InstitutionalFund>) => {
    const res = await financeApi.updateFund(id, payload);
    await fetchLedgerData(true);
    return res;
  };

  const createFiscalYear = async (payload: Partial<FiscalYear>) => {
    const res = await financeApi.createFiscalYear(payload);
    await fetchLedgerData(true);
    return res;
  };

  const updateFiscalYear = async (id: string, payload: Partial<FiscalYear>) => {
    const res = await financeApi.updateFiscalYear(id, payload);
    await fetchLedgerData(true);
    return res;
  };

  const createBudget = async (payload: Partial<DepartmentBudget>) => {
    const res = await financeApi.createBudget(payload);
    await fetchLedgerData(true);
    return res;
  };

  const updateBudget = async (id: string, payload: Partial<DepartmentBudget>) => {
    const res = await financeApi.updateBudget(id, payload);
    await fetchLedgerData(true);
    return res;
  };

  const deleteBudget = async (id: string) => {
    await financeApi.deleteBudget(id);
    await fetchLedgerData(true);
  };

  const fetchTrialBalance = useCallback(async (params: Record<string, unknown> = {}) => {
    const data = await financeApi.getTrialBalance(params);
    setTrialBalance(data);
    if (Object.keys(params).length === 0) writeFinanceCache(activeTenantId, { trialBalance: data });
    return data;
  }, [activeTenantId]);

  const fetchIncomeExpense = useCallback(async (params: Record<string, unknown> = {}) => {
    const data = await financeApi.getIncomeExpenseStatement(params);
    setIncomeExpense(data);
    if (Object.keys(params).length === 0) writeFinanceCache(activeTenantId, { incomeExpense: data });
    return data;
  }, [activeTenantId]);

  const fetchBalanceSheet = useCallback(async (params: Record<string, unknown> = {}) => {
    const data = await financeApi.getBalanceSheet(params);
    setBalanceSheet(data);
    if (Object.keys(params).length === 0) writeFinanceCache(activeTenantId, { balanceSheet: data });
    return data;
  }, [activeTenantId]);

  const fetchCashFlow = useCallback(async (params: Record<string, unknown> = {}) => {
    const data = await financeApi.getCashFlowStatement(params);
    setCashFlow(data);
    if (Object.keys(params).length === 0) writeFinanceCache(activeTenantId, { cashFlow: data });
    return data;
  }, [activeTenantId]);

  const fetchDayBook = useCallback(async (params: Record<string, unknown> = {}) => {
    const data = await financeApi.getDayBook(params);
    setDayBook(data);
    if (Object.keys(params).length === 0) writeFinanceCache(activeTenantId, { dayBook: data });
    return data;
  }, [activeTenantId]);

  const fetchDuesAging = useCallback(async () => {
    const data = await financeApi.getDuesAgingReport();
    setDuesAging(data);
    writeFinanceCache(activeTenantId, { duesAging: data });
    return data;
  }, [activeTenantId]);

  return {
    accounts,
    vouchers,
    funds,
    fiscalYears,
    budgets,
    auditLogs,
    trialBalance,
    incomeExpense,
    balanceSheet,
    cashFlow,
    dayBook,
    duesAging,
    loading,
    refreshing,
    error,
    refreshLedger: () => fetchLedgerData(true),
    createVoucher,
    reverseVoucher,
    approveVoucher,
    rejectVoucher,
    reconcileBalances,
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
    fetchBalanceSheet,
    fetchCashFlow,
    fetchDayBook,
    fetchDuesAging,
  };
}
