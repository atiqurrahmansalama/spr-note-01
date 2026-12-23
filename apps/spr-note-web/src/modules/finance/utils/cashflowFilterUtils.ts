import type {
  MoneyReceipt,
  FinancialVoucher,
  StudentInvoice,
  StaffPayslip,
  StaffPayrollRun,
  InstitutionalFund,
} from '../types';

export type CashflowDatePreset =
  | 'LAST_14_DAYS'
  | 'THIS_MONTH'
  | 'LAST_30_DAYS'
  | 'LAST_90_DAYS'
  | 'THIS_YEAR'
  | 'ALL_TIME'
  | 'CUSTOM';

export type CashflowPartyType = 'ALL' | 'STUDENT' | 'STAFF' | 'DONOR';

export interface CashflowFilterState {
  datePreset: CashflowDatePreset;
  dateFrom: string;
  dateTo: string;
  partyType: CashflowPartyType;
  studentId: string;
  staffId: string;
  paymentMethod: string;
  fundId: string;
  className: string;
  voucherType: string;
  search: string;
}

export const DEFAULT_CASHFLOW_FILTERS: CashflowFilterState = {
  datePreset: 'LAST_14_DAYS',
  dateFrom: '',
  dateTo: '',
  partyType: 'ALL',
  studentId: 'ALL',
  staffId: 'ALL',
  paymentMethod: 'ALL',
  fundId: 'ALL',
  className: 'ALL',
  voucherType: 'ALL',
  search: '',
};

export interface FilterSelectOption {
  value: string;
  label: string;
  subLabel?: string;
}

export interface FilteredCashflowResult {
  receipts: MoneyReceipt[];
  vouchers: FinancialVoucher[];
  invoices: StudentInvoice[];
  payslips: StaffPayslip[];
  effectiveDateFrom: string;
  effectiveDateTo: string;
  isDefaultRange: boolean;
  totalMatchedCount: number;
  activeFilterCount: number;
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Resolves inclusive YYYY-MM-DD date boundaries from the selected preset or custom inputs.
 */
export function resolveDateBounds(
  filters: Pick<CashflowFilterState, 'datePreset' | 'dateFrom' | 'dateTo'>
): { from: string; to: string } {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  switch (filters.datePreset) {
    case 'LAST_14_DAYS': {
      const start = new Date(today);
      start.setDate(start.getDate() - 13);
      return { from: toIsoDate(start), to: toIsoDate(today) };
    }
    case 'THIS_MONTH': {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      return { from: toIsoDate(start), to: toIsoDate(today) };
    }
    case 'LAST_30_DAYS': {
      const start = new Date(today);
      start.setDate(start.getDate() - 29);
      return { from: toIsoDate(start), to: toIsoDate(today) };
    }
    case 'LAST_90_DAYS': {
      const start = new Date(today);
      start.setDate(start.getDate() - 89);
      return { from: toIsoDate(start), to: toIsoDate(today) };
    }
    case 'THIS_YEAR': {
      const start = new Date(today.getFullYear(), 0, 1);
      return { from: toIsoDate(start), to: toIsoDate(today) };
    }
    case 'CUSTOM':
      return { from: filters.dateFrom || '', to: filters.dateTo || '' };
    case 'ALL_TIME':
    default:
      return { from: '', to: '' };
  }
}

function isWithinDateRange(rawDate: string | undefined | null, from: string, to: string): boolean {
  const clean = String(rawDate || '').slice(0, 10);
  if (!clean) return !from && !to;
  if (from && clean < from) return false;
  if (to && clean > to) return false;
  return true;
}

/**
 * Counts how many non-default filter constraints are currently applied.
 */
export function countActiveCashflowFilters(filters: CashflowFilterState): number {
  let count = 0;
  if (filters.datePreset !== DEFAULT_CASHFLOW_FILTERS.datePreset) count += 1;
  if (filters.partyType !== 'ALL') count += 1;
  if (filters.studentId !== 'ALL') count += 1;
  if (filters.staffId !== 'ALL') count += 1;
  if (filters.paymentMethod !== 'ALL') count += 1;
  if (filters.fundId !== 'ALL') count += 1;
  if (filters.className !== 'ALL') count += 1;
  if (filters.voucherType !== 'ALL') count += 1;
  if (filters.search.trim()) count += 1;
  return count;
}

/**
 * Single Source of Truth filter engine for Finance Overview analytics.
 * Ensures Cashflow Trends, Distribution Breakdown, and match counters remain 100% synchronized.
 */
export function filterCashflowDataset(params: {
  filters: CashflowFilterState;
  receipts: MoneyReceipt[];
  vouchers: FinancialVoucher[];
  invoices: StudentInvoice[];
  payslips: StaffPayslip[];
  payrollRuns?: StaffPayrollRun[];
  funds?: InstitutionalFund[];
}): FilteredCashflowResult {
  const { filters, receipts, vouchers, invoices, payslips, payrollRuns = [], funds = [] } = params;
  const { from, to } = resolveDateBounds(filters);
  const query = filters.search.trim().toLowerCase();
  const activeCount = countActiveCashflowFilters(filters);

  const selectedFund =
    filters.fundId !== 'ALL' ? funds.find((f) => f.id === filters.fundId) : undefined;
  const selectedFundName = (selectedFund?.name || '').toLowerCase();

  // Map payroll run id -> processed_date for accurate chronological staff salary filtering
  const payrollDateByRunId = new Map<string, string>();
  payrollRuns.forEach((run) => {
    if (run.id && run.processed_date) {
      payrollDateByRunId.set(run.id, String(run.processed_date).slice(0, 10));
    }
  });

  // 1. Filter student money receipts
  const allowReceipts =
    filters.partyType !== 'STAFF' &&
    filters.partyType !== 'DONOR' &&
    filters.staffId === 'ALL' &&
    (filters.voucherType === 'ALL' || filters.voucherType === 'RV');

  const filteredReceipts = allowReceipts
    ? receipts.filter((rec) => {
        if (!isWithinDateRange(rec.payment_date, from, to)) return false;
        if (filters.studentId !== 'ALL' && rec.student !== filters.studentId) return false;
        if (
          filters.paymentMethod !== 'ALL' &&
          String(rec.payment_method || '').toUpperCase() !== filters.paymentMethod
        ) {
          return false;
        }
        if (
          filters.className !== 'ALL' &&
          String(rec.class_name || '') !== filters.className
        ) {
          return false;
        }
        if (selectedFund) {
          const recFund = String(rec.fund_name || '').toLowerCase();
          if (!recFund || !selectedFundName || !recFund.includes(selectedFundName)) {
            return false;
          }
        }
        if (query) {
          const haystack = [
            rec.receipt_number,
            rec.invoice_number,
            rec.student_name,
            rec.student_uniq_id,
            rec.transaction_ref,
            rec.remarks,
            rec.payment_method,
            rec.class_name,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(query)) return false;
        }
        return true;
      })
    : [];

  // 2. Filter general ledger vouchers (RV donations, PV expenses, JV, CV)
  const allowVouchers =
    filters.studentId === 'ALL' &&
    filters.className === 'ALL' &&
    filters.paymentMethod === 'ALL' &&
    filters.staffId === 'ALL';

  const filteredVouchers = allowVouchers
    ? vouchers.filter((v) => {
        if (!isWithinDateRange(v.date, from, to)) return false;
        if (filters.voucherType !== 'ALL' && v.voucher_type !== filters.voucherType) {
          return false;
        }

        const isStudentReceiptVoucher =
          v.voucher_type === 'RV' && String(v.reference_no || '').startsWith('REC-');
        const isPayrollVoucher = String(v.reference_no || '').toUpperCase().startsWith('PAYROLL-');

        if (filters.partyType === 'STUDENT' && !isStudentReceiptVoucher) return false;
        if (filters.partyType === 'STAFF' && !isPayrollVoucher) return false;
        if (filters.partyType === 'DONOR' && (isStudentReceiptVoucher || isPayrollVoucher)) {
          return false;
        }

        if (filters.fundId !== 'ALL') {
          const matchesFund = (v.entries || []).some(
            (e) =>
              e.fund === filters.fundId ||
              (selectedFundName && String(e.fund_name || '').toLowerCase() === selectedFundName)
          );
          if (!matchesFund) return false;
        }

        if (query) {
          const haystack = [
            v.voucher_number,
            v.reference_no,
            v.narration,
            v.voucher_type,
            v.created_by_name,
            ...(v.entries || []).map((e) => `${e.account_name || ''} ${e.fund_name || ''} ${e.description || ''}`),
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(query)) return false;
        }
        return true;
      })
    : [];

  // 3. Filter student invoices
  const allowInvoices =
    filters.partyType !== 'STAFF' &&
    filters.partyType !== 'DONOR' &&
    filters.staffId === 'ALL' &&
    filters.paymentMethod === 'ALL' &&
    filters.fundId === 'ALL' &&
    filters.voucherType === 'ALL';

  const filteredInvoices = allowInvoices
    ? invoices.filter((inv) => {
        if (!isWithinDateRange(inv.issue_date, from, to)) return false;
        if (filters.studentId !== 'ALL' && inv.student !== filters.studentId) return false;
        if (filters.className !== 'ALL' && String(inv.class_name || '') !== filters.className) {
          return false;
        }
        if (query) {
          const haystack = [
            inv.invoice_number,
            inv.student_name,
            inv.student_uniq_id,
            inv.billing_month,
            inv.class_name,
            inv.remarks,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(query)) return false;
        }
        return true;
      })
    : [];

  // 4. Filter staff payslips (used directly when Staff filter or Staff party type is active)
  const allowPayslips =
    (filters.partyType === 'STAFF' || filters.staffId !== 'ALL') &&
    filters.studentId === 'ALL' &&
    filters.className === 'ALL' &&
    filters.fundId === 'ALL' &&
    (filters.voucherType === 'ALL' || filters.voucherType === 'PV');

  const filteredPayslips = allowPayslips
    ? payslips.filter((slip) => {
        const slipDate =
          payrollDateByRunId.get(slip.payroll_run) || String(slip.created_at || '').slice(0, 10);
        if (!isWithinDateRange(slipDate, from, to)) return false;
        if (filters.staffId !== 'ALL' && slip.staff !== filters.staffId) return false;
        if (
          filters.paymentMethod !== 'ALL' &&
          String(slip.payment_method || '').toUpperCase() !== filters.paymentMethod
        ) {
          return false;
        }
        if (query) {
          const haystack = [
            slip.payslip_number,
            slip.staff_name,
            slip.staff_employee_id,
            slip.designation,
            slip.department_name,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(query)) return false;
        }
        return true;
      })
    : [];

  // Helper: attach resolved processed_date onto payslips for trend grouping when needed
  const totalMatchedCount =
    filteredReceipts.length +
    filteredVouchers.length +
    filteredInvoices.length +
    filteredPayslips.length;

  return {
    receipts: filteredReceipts,
    vouchers: filteredVouchers,
    invoices: filteredInvoices,
    payslips: filteredPayslips,
    effectiveDateFrom: from,
    effectiveDateTo: to,
    isDefaultRange: filters.datePreset === 'LAST_14_DAYS',
    totalMatchedCount,
    activeFilterCount: activeCount,
  };
}

/**
 * Extracts unique student options from billing receipts and invoices.
 */
export function extractStudentOptions(
  invoices: StudentInvoice[],
  receipts: MoneyReceipt[]
): FilterSelectOption[] {
  const map = new Map<string, FilterSelectOption>();
  invoices.forEach((inv) => {
    if (!inv.student) return;
    if (!map.has(inv.student)) {
      map.set(inv.student, {
        value: inv.student,
        label: inv.student_name || inv.student_uniq_id || 'Student',
        subLabel: [inv.student_uniq_id, inv.class_name].filter(Boolean).join(' • '),
      });
    }
  });
  receipts.forEach((rec) => {
    if (!rec.student) return;
    if (!map.has(rec.student)) {
      map.set(rec.student, {
        value: rec.student,
        label: rec.student_name || rec.student_uniq_id || 'Student',
        subLabel: [rec.student_uniq_id, rec.class_name].filter(Boolean).join(' • '),
      });
    }
  });
  return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
}

/**
 * Extracts unique staff options from payroll payslips.
 */
export function extractStaffOptions(payslips: StaffPayslip[]): FilterSelectOption[] {
  const map = new Map<string, FilterSelectOption>();
  payslips.forEach((slip) => {
    if (!slip.staff) return;
    if (!map.has(slip.staff)) {
      map.set(slip.staff, {
        value: slip.staff,
        label: slip.staff_name || slip.staff_employee_id || 'Staff',
        subLabel: [slip.staff_employee_id, slip.designation].filter(Boolean).join(' • '),
      });
    }
  });
  return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
}

/**
 * Extracts unique class names from invoices and receipts.
 */
export function extractClassOptions(
  invoices: StudentInvoice[],
  receipts: MoneyReceipt[]
): FilterSelectOption[] {
  const classes = new Set<string>();
  invoices.forEach((inv) => {
    if (inv.class_name) classes.add(inv.class_name);
  });
  receipts.forEach((rec) => {
    if (rec.class_name) classes.add(rec.class_name);
  });
  return Array.from(classes)
    .sort((a, b) => a.localeCompare(b))
    .map((name) => ({ value: name, label: name }));
}
