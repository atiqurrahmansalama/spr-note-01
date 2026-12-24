import axios from 'axios';
import apiClient from './axios';
import { API_BASE_URL } from '../config/api';
import type {
  FinanceKpis,
  ChartOfAccount,
  FinancialVoucher,
  FeeHead,
  FeeStructure,
  StudentFeeWaiver,
  StudentInvoice,
  MoneyReceipt,
  StaffPayHead,
  StaffSalaryStructureItem,
  StaffSalaryAdvance,
  StaffPayrollRun,
  StaffPayslip,
  DepartmentBudget,
  InstitutionalFund,
  FiscalYear,
  FinancialAuditLog,
  TrialBalanceReportData,
  IncomeExpenseReportData,
  BalanceSheetReportData,
  CashFlowStatementData,
  DayBookReportData,
  ReconcileBalancesResult,
  DuesAgingReportData,
} from '../modules/finance/types';

function unwrapList<T>(data: T[] | { results?: T[] } | null | undefined): T[] {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.results)) return data.results;
  return [];
}

function extractApiError(error: unknown, fallback = 'Request failed'): Error {
  if (axios.isAxiosError(error)) {
    const payload = error.response?.data as
      | { error?: string; detail?: string; message?: string; non_field_errors?: string[] }
      | undefined;
    if (payload?.error) return new Error(payload.error);
    if (payload?.detail) return new Error(payload.detail);
    if (payload?.message) return new Error(payload.message);
    if (Array.isArray(payload?.non_field_errors) && payload.non_field_errors[0]) {
      return new Error(payload.non_field_errors[0]);
    }
    if (payload && typeof payload === 'object') {
      const firstKey = Object.keys(payload)[0];
      const val = (payload as Record<string, unknown>)[firstKey];
      if (Array.isArray(val) && val[0]) return new Error(`${firstKey}: ${String(val[0])}`);
      if (typeof val === 'string') return new Error(`${firstKey}: ${val}`);
    }
    return new Error(error.message || fallback);
  }
  return error instanceof Error ? error : new Error(fallback);
}

async function runRequest<T>(promise: Promise<{ data: T }>, fallback?: string): Promise<T> {
  try {
    const res = await promise;
    return res.data;
  } catch (err) {
    throw extractApiError(err, fallback);
  }
}

export const financeApi = {
  // 1. Dashboard & KPIs
  getDashboardKpis: async (): Promise<FinanceKpis> =>
    runRequest(apiClient.get('/api/v1/finance/dashboard/kpis/'), 'Failed to load KPIs'),

  // 2. Chart of Accounts & General Ledger
  getAccounts: async (params: Record<string, unknown> = {}): Promise<ChartOfAccount[]> =>
    unwrapList(
      await runRequest<ChartOfAccount[] | { results?: ChartOfAccount[] }>(
        apiClient.get('/api/v1/finance/accounts/', { params })
      )
    ),

  getAccountTree: async (): Promise<ChartOfAccount[]> =>
    runRequest(apiClient.get('/api/v1/finance/accounts/tree-structure/')),

  createAccount: async (payload: Partial<ChartOfAccount>): Promise<ChartOfAccount> =>
    runRequest(apiClient.post('/api/v1/finance/accounts/', payload)),

  updateAccount: async (id: string, payload: Partial<ChartOfAccount>): Promise<ChartOfAccount> =>
    runRequest(apiClient.patch(`/api/v1/finance/accounts/${id}/`, payload)),

  deleteAccount: async (id: string): Promise<void> =>
    runRequest(apiClient.delete(`/api/v1/finance/accounts/${id}/`)),

  // 3. Vouchers
  getVouchers: async (params: Record<string, unknown> = {}): Promise<FinancialVoucher[]> =>
    unwrapList(
      await runRequest<FinancialVoucher[] | { results?: FinancialVoucher[] }>(
        apiClient.get('/api/v1/finance/vouchers/', { params })
      )
    ),

  createVoucher: async (payload: Record<string, unknown>): Promise<FinancialVoucher> =>
    runRequest(apiClient.post('/api/v1/finance/vouchers/', payload)),

  reverseVoucher: async (voucherId: string, reason = ''): Promise<FinancialVoucher> =>
    runRequest(apiClient.post(`/api/v1/finance/vouchers/${voucherId}/reverse-voucher/`, { reason })),

  approveVoucher: async (voucherId: string): Promise<FinancialVoucher> =>
    runRequest(apiClient.post(`/api/v1/finance/vouchers/${voucherId}/approve-voucher/`)),

  rejectVoucher: async (voucherId: string, reason = ''): Promise<FinancialVoucher> =>
    runRequest(apiClient.post(`/api/v1/finance/vouchers/${voucherId}/reject-voucher/`, { reason })),

  reconcileBalances: async (): Promise<ReconcileBalancesResult> =>
    runRequest(apiClient.post('/api/v1/finance/vouchers/reconcile-balances/')),

  // 4. Funds & Fiscal Years
  getFunds: async (): Promise<InstitutionalFund[]> =>
    unwrapList(
      await runRequest<InstitutionalFund[] | { results?: InstitutionalFund[] }>(
        apiClient.get('/api/v1/finance/funds/')
      )
    ),

  createFund: async (payload: Partial<InstitutionalFund>): Promise<InstitutionalFund> =>
    runRequest(apiClient.post('/api/v1/finance/funds/', payload)),

  updateFund: async (id: string, payload: Partial<InstitutionalFund>): Promise<InstitutionalFund> =>
    runRequest(apiClient.patch(`/api/v1/finance/funds/${id}/`, payload)),

  deleteFund: async (id: string): Promise<void> =>
    runRequest(apiClient.delete(`/api/v1/finance/funds/${id}/`)),

  getFiscalYears: async (): Promise<FiscalYear[]> =>
    unwrapList(
      await runRequest<FiscalYear[] | { results?: FiscalYear[] }>(
        apiClient.get('/api/v1/finance/fiscal-years/')
      )
    ),

  createFiscalYear: async (payload: Partial<FiscalYear>): Promise<FiscalYear> =>
    runRequest(apiClient.post('/api/v1/finance/fiscal-years/', payload)),

  updateFiscalYear: async (id: string, payload: Partial<FiscalYear>): Promise<FiscalYear> =>
    runRequest(apiClient.patch(`/api/v1/finance/fiscal-years/${id}/`, payload)),

  deleteFiscalYear: async (id: string): Promise<void> =>
    runRequest(apiClient.delete(`/api/v1/finance/fiscal-years/${id}/`)),

  // 5. Department Budgets
  getBudgets: async (params: Record<string, unknown> = {}): Promise<DepartmentBudget[]> =>
    unwrapList(
      await runRequest<DepartmentBudget[] | { results?: DepartmentBudget[] }>(
        apiClient.get('/api/v1/finance/budgets/', { params })
      )
    ),

  createBudget: async (payload: Partial<DepartmentBudget>): Promise<DepartmentBudget> =>
    runRequest(apiClient.post('/api/v1/finance/budgets/', payload)),

  updateBudget: async (id: string, payload: Partial<DepartmentBudget>): Promise<DepartmentBudget> =>
    runRequest(apiClient.patch(`/api/v1/finance/budgets/${id}/`, payload)),

  deleteBudget: async (id: string): Promise<void> =>
    runRequest(apiClient.delete(`/api/v1/finance/budgets/${id}/`)),

  // 6. Fee Heads & Structures
  getFeeHeads: async (): Promise<FeeHead[]> =>
    unwrapList(
      await runRequest<FeeHead[] | { results?: FeeHead[] }>(
        apiClient.get('/api/v1/finance/fee-heads/')
      )
    ),

  createFeeHead: async (payload: Partial<FeeHead>): Promise<FeeHead> =>
    runRequest(apiClient.post('/api/v1/finance/fee-heads/', payload)),

  updateFeeHead: async (id: string, payload: Partial<FeeHead>): Promise<FeeHead> =>
    runRequest(apiClient.patch(`/api/v1/finance/fee-heads/${id}/`, payload)),

  deleteFeeHead: async (id: string): Promise<void> =>
    runRequest(apiClient.delete(`/api/v1/finance/fee-heads/${id}/`)),

  getFeeStructures: async (): Promise<FeeStructure[]> =>
    unwrapList(
      await runRequest<FeeStructure[] | { results?: FeeStructure[] }>(
        apiClient.get('/api/v1/finance/fee-structures/')
      )
    ),

  createFeeStructure: async (payload: Partial<FeeStructure>): Promise<FeeStructure> =>
    runRequest(apiClient.post('/api/v1/finance/fee-structures/', payload)),

  updateFeeStructure: async (id: string, payload: Partial<FeeStructure>): Promise<FeeStructure> =>
    runRequest(apiClient.patch(`/api/v1/finance/fee-structures/${id}/`, payload)),

  deleteFeeStructure: async (id: string): Promise<void> =>
    runRequest(apiClient.delete(`/api/v1/finance/fee-structures/${id}/`)),

  // 7. Student Invoices & Batch Billing
  getInvoices: async (params: Record<string, unknown> = {}): Promise<StudentInvoice[]> =>
    unwrapList(
      await runRequest<StudentInvoice[] | { results?: StudentInvoice[] }>(
        apiClient.get('/api/v1/finance/invoices/', { params })
      )
    ),

  generateBatchInvoices: async (payload: {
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
  }): Promise<{ message: string; created_count: number; skipped_count: number }> =>
    runRequest(apiClient.post('/api/v1/finance/invoices/batch-generate/', payload)),

  // 8. Waivers
  getWaivers: async (): Promise<StudentFeeWaiver[]> =>
    unwrapList(
      await runRequest<StudentFeeWaiver[] | { results?: StudentFeeWaiver[] }>(
        apiClient.get('/api/v1/finance/waivers/')
      )
    ),

  grantWaiver: async (payload: Partial<StudentFeeWaiver>): Promise<StudentFeeWaiver> =>
    runRequest(apiClient.post('/api/v1/finance/waivers/', payload)),

  // 9. Money Receipts & POS Cash Counter
  getReceipts: async (params: Record<string, unknown> = {}): Promise<MoneyReceipt[]> =>
    unwrapList(
      await runRequest<MoneyReceipt[] | { results?: MoneyReceipt[] }>(
        apiClient.get('/api/v1/finance/receipts/', { params })
      )
    ),

  collectPosPayment: async (payload: {
    student_id: string;
    amount_paid: number | string;
    payment_method: string;
    payment_date?: string;
    invoice_id?: string;
    cashier_shift?: string;
    remarks?: string;
  }): Promise<MoneyReceipt> =>
    runRequest(apiClient.post('/api/v1/finance/receipts/collect-pos-payment/', payload)),

  cancelReceipt: async (receiptId: string, reason = ''): Promise<MoneyReceipt> =>
    runRequest(apiClient.post(`/api/v1/finance/receipts/${receiptId}/cancel-receipt/`, { reason })),

  recordReceiptPrint: async (receiptId: string): Promise<Record<string, unknown>> =>
    runRequest(apiClient.post(`/api/v1/finance/receipts/${receiptId}/record-print/`)),

  // 10. Staff Payroll & Advances
  getPayHeads: async (): Promise<StaffPayHead[]> =>
    unwrapList(
      await runRequest<StaffPayHead[] | { results?: StaffPayHead[] }>(
        apiClient.get('/api/v1/finance/pay-heads/')
      )
    ),

  createPayHead: async (payload: Partial<StaffPayHead>): Promise<StaffPayHead> =>
    runRequest(apiClient.post('/api/v1/finance/pay-heads/', payload)),

  updatePayHead: async (id: string, payload: Partial<StaffPayHead>): Promise<StaffPayHead> =>
    runRequest(apiClient.patch(`/api/v1/finance/pay-heads/${id}/`, payload)),

  deletePayHead: async (id: string): Promise<void> =>
    runRequest(apiClient.delete(`/api/v1/finance/pay-heads/${id}/`)),

  getSalaryStructures: async (params: Record<string, unknown> = {}): Promise<StaffSalaryStructureItem[]> =>
    unwrapList(
      await runRequest<StaffSalaryStructureItem[] | { results?: StaffSalaryStructureItem[] }>(
        apiClient.get('/api/v1/finance/salary-structures/', { params })
      )
    ),

  createSalaryStructure: async (
    payload: Partial<StaffSalaryStructureItem>
  ): Promise<StaffSalaryStructureItem> =>
    runRequest(apiClient.post('/api/v1/finance/salary-structures/', payload)),

  updateSalaryStructure: async (
    id: string,
    payload: Partial<StaffSalaryStructureItem>
  ): Promise<StaffSalaryStructureItem> =>
    runRequest(apiClient.patch(`/api/v1/finance/salary-structures/${id}/`, payload)),

  deleteSalaryStructure: async (id: string): Promise<void> =>
    runRequest(apiClient.delete(`/api/v1/finance/salary-structures/${id}/`)),

  getSalaryAdvances: async (): Promise<StaffSalaryAdvance[]> =>
    unwrapList(
      await runRequest<StaffSalaryAdvance[] | { results?: StaffSalaryAdvance[] }>(
        apiClient.get('/api/v1/finance/salary-advances/')
      )
    ),

  createSalaryAdvance: async (payload: Partial<StaffSalaryAdvance>): Promise<StaffSalaryAdvance> =>
    runRequest(apiClient.post('/api/v1/finance/salary-advances/', payload)),

  disburseAdvance: async (advanceId: string): Promise<{ message: string }> =>
    runRequest(apiClient.post(`/api/v1/finance/salary-advances/${advanceId}/disburse/`)),

  getPayrollRuns: async (): Promise<StaffPayrollRun[]> =>
    unwrapList(
      await runRequest<StaffPayrollRun[] | { results?: StaffPayrollRun[] }>(
        apiClient.get('/api/v1/finance/payroll-runs/')
      )
    ),

  processPayrollMonth: async (payrollMonth: string): Promise<StaffPayrollRun> =>
    runRequest(
      apiClient.post('/api/v1/finance/payroll-runs/process-month/', {
        payroll_month: payrollMonth,
      })
    ),

  getPayslips: async (params: Record<string, unknown> = {}): Promise<StaffPayslip[]> =>
    unwrapList(
      await runRequest<StaffPayslip[] | { results?: StaffPayslip[] }>(
        apiClient.get('/api/v1/finance/payslips/', { params })
      )
    ),

  // 11. Financial Statements & Audit Trail
  getTrialBalance: async (params: Record<string, unknown> = {}): Promise<TrialBalanceReportData> =>
    runRequest(apiClient.get('/api/v1/finance/statements/trial-balance/', { params })),

  getIncomeExpenseStatement: async (params: Record<string, unknown> = {}): Promise<IncomeExpenseReportData> =>
    runRequest(apiClient.get('/api/v1/finance/statements/income-expense/', { params })),

  getBalanceSheet: async (params: Record<string, unknown> = {}): Promise<BalanceSheetReportData> =>
    runRequest(apiClient.get('/api/v1/finance/statements/balance-sheet/', { params })),

  getCashFlowStatement: async (params: Record<string, unknown> = {}): Promise<CashFlowStatementData> =>
    runRequest(apiClient.get('/api/v1/finance/statements/cash-flow/', { params })),

  getDayBook: async (params: Record<string, unknown> = {}): Promise<DayBookReportData> =>
    runRequest(apiClient.get('/api/v1/finance/statements/day-book/', { params })),

  getDuesAgingReport: async (params: Record<string, unknown> = {}): Promise<DuesAgingReportData> =>
    runRequest(apiClient.get('/api/v1/finance/statements/dues-aging/', { params })),

  getAuditLogs: async (params: Record<string, unknown> = {}): Promise<FinancialAuditLog[]> =>
    unwrapList(
      await runRequest<FinancialAuditLog[] | { results?: FinancialAuditLog[] }>(
        apiClient.get('/api/v1/finance/audit-logs/', { params })
      )
    ),

  // 12. Public Receipt Verification (Unauthenticated)
  verifyReceiptPublic: async (receiptNumber: string, token?: string): Promise<Record<string, unknown>> => {
    const cleanPath = `/api/v1/public/finance/verify-receipt/${encodeURIComponent(receiptNumber)}/${
      token ? `?token=${encodeURIComponent(token)}` : ''
    }`;
    const targetUrl = API_BASE_URL ? `${API_BASE_URL}${cleanPath}` : cleanPath;
    const res = await fetch(targetUrl);
    if (!res.ok) {
      throw new Error('Verification lookup failed');
    }
    return res.json();
  },
};
