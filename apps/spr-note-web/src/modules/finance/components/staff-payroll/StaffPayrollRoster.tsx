import React, { useState, useMemo } from 'react';
import ActionMenu from '@/components/ui/ActionMenu';
import FilterBox from '@/components/ui/FilterBox';
import DataTable, { type Column } from '@/components/ui/DataTable';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomButton from '@/components/ui/CustomButton';
import EmptyState from '@/components/ui/EmptyState';
import Pagination from '@/components/ui/Pagination';
import { ConfirmModal } from '@/components/ui/Modal';
import {
  CalculatorIcon,
  PrinterIcon,
  SearchIcon,
  WalletIcon,
  CheckCircleIcon,
  TrendingDownIcon,
  ReceiptPercentIcon,
  UndoIcon,
} from '@/components/ui/Icons';
import { useToast } from '@/context/ToastContext';
import { useFinanceTranslation } from '../../locales';
import { FinanceSkeleton } from '../FinanceSkeleton';
import type {
  StaffPayrollRun,
  StaffPayslip,
  StaffSalaryAdvance,
  StudentFeeWaiver,
  FinancialVoucher,
} from '../../types';

interface StaffPayrollRosterProps {
  payrollRuns: StaffPayrollRun[];
  payslips: StaffPayslip[];
  advances: StaffSalaryAdvance[];
  waivers?: StudentFeeWaiver[];
  vouchers?: FinancialVoucher[];
  loading?: boolean;
  onRefresh: () => void;
  onOpenPayslip: (slip: StaffPayslip) => void;
  onOpenRunPayroll: () => void;
  onOpenAdvance: () => void;
  onOpenGrantWaiver?: () => void;
  onDisburseAdvance: (advanceId: string) => Promise<unknown>;
  onReverseExpenseVoucher?: (voucherId: string) => Promise<unknown>;
}

export const StaffPayrollRoster: React.FC<StaffPayrollRosterProps> = ({
  payrollRuns,
  payslips,
  advances,
  waivers = [],
  vouchers = [],
  loading = false,
  onRefresh,
  onOpenPayslip,
  onOpenRunPayroll,
  onOpenAdvance,
  onOpenGrantWaiver,
  onDisburseAdvance,
  onReverseExpenseVoucher,
}) => {
  const { t, formatNumber } = useFinanceTranslation();
  const { showToast } = useToast() as any;

  const [subView, setSubView] = useState<'expenses' | 'payslips' | 'runs' | 'advances' | 'waivers'>('expenses');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [disbursingId, setDisbursingId] = useState<string | null>(null);
  const [reverseTarget, setReverseTarget] = useState<FinancialVoucher | null>(null);
  const [reversing, setReversing] = useState<boolean>(false);

  const institutionalExpenseVouchers = useMemo(
    () => vouchers.filter((v) => v.voucher_type === 'PV'),
    [vouchers]
  );

  const filteredExpenses = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return institutionalExpenseVouchers.filter((v) => {
      const statusOk = statusFilter === 'ALL' || v.status === statusFilter;
      const searchOk =
        !q ||
        v.voucher_number.toLowerCase().includes(q) ||
        (v.narration || '').toLowerCase().includes(q) ||
        (v.reference_no || '').toLowerCase().includes(q) ||
        (v.entries || []).some((e) => (e.account_name || '').toLowerCase().includes(q));
      return statusOk && searchOk;
    });
  }, [institutionalExpenseVouchers, searchTerm, statusFilter]);

  const filteredPayslips = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return payslips.filter(
      (slip) =>
        !q ||
        (slip.staff_name || '').toLowerCase().includes(q) ||
        (slip.staff_employee_id || '').toLowerCase().includes(q) ||
        (slip.payslip_number || '').toLowerCase().includes(q)
    );
  }, [payslips, searchTerm]);

  const filteredAdvances = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return advances.filter(
      (a) =>
        !q ||
        (a.staff_name || '').toLowerCase().includes(q) ||
        (a.staff_employee_id || '').toLowerCase().includes(q) ||
        (a.purpose || '').toLowerCase().includes(q)
    );
  }, [advances, searchTerm]);

  const filteredWaivers = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return waivers.filter(
      (w) =>
        !q ||
        (w.student_name || '').toLowerCase().includes(q) ||
        (w.fee_head_name || '').toLowerCase().includes(q) ||
        (w.reason || '').toLowerCase().includes(q)
    );
  }, [waivers, searchTerm]);

  const handleDisburse = async (advId: string) => {
    setDisbursingId(advId);
    try {
      await onDisburseAdvance(advId);
      showToast(t('advanceDisbursed', 'Salary advance marked disbursed'), 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Disbursement failed', 'error');
    } finally {
      setDisbursingId(null);
    }
  };

  const handleConfirmReverseExpense = async () => {
    if (!reverseTarget || !onReverseExpenseVoucher) return;
    setReversing(true);
    try {
      await onReverseExpenseVoucher(reverseTarget.id);
      showToast(t('voucherReversed', 'Voucher reversed cleanly'), 'success');
      setReverseTarget(null);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to reverse voucher', 'error');
    } finally {
      setReversing(false);
    }
  };

  const expenseColumns: Column<FinancialVoucher>[] = useMemo(
    () => [
      {
        key: 'voucher_number',
        header: t('voucherNumber', 'Voucher #'),
        render: (v) => (
          <div>
            <span className="font-mono font-bold text-rose-600 dark:text-rose-400 block">
              {v.voucher_number}
            </span>
            <span className="text-[10px] theme-text-secondary">{v.date}</span>
          </div>
        ),
      },
      {
        key: 'category',
        header: t('expenseCategory', 'Expense Head'),
        render: (v) => {
          const debitLeg = (v.entries || []).find((e) => e.entry_type === 'DEBIT');
          const creditLeg = (v.entries || []).find((e) => e.entry_type === 'CREDIT');
          return (
            <div>
              <span className="font-semibold theme-text-primary block">
                {debitLeg?.account_name || 'Institutional Expense'}
              </span>
              <span className="text-[11px] theme-text-secondary">
                {creditLeg?.account_name || 'Cash / Bank'}
                {debitLeg?.fund_name ? ` • ${debitLeg.fund_name}` : ''}
              </span>
            </div>
          );
        },
      },
      {
        key: 'narration',
        header: t('narration', 'Payee & Description'),
        render: (v) => (
          <div className="max-w-xs">
            <span className="text-xs theme-text-primary line-clamp-1">{v.narration}</span>
            {v.reference_no && (
              <span className="text-[10px] font-mono theme-text-secondary block">
                Ref: {v.reference_no}
              </span>
            )}
          </div>
        ),
      },
      {
        key: 'total_amount',
        header: t('amount', 'Amount'),
        align: 'right',
        render: (v) => (
          <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
            ৳ {formatNumber(Number(v.total_amount || 0))}
          </span>
        ),
      },
      {
        key: 'status',
        header: t('status', 'Status'),
        align: 'center',
        render: (v) => (
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
              v.status === 'POSTED'
                ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                : 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
            }`}
          >
            {v.status}
          </span>
        ),
      },
      ...(onReverseExpenseVoucher
        ? [
            {
              key: 'action',
              header: t('action', 'Action'),
              align: 'right' as const,
              render: (v: FinancialVoucher) =>
                v.status === 'POSTED' ? (
                  <ActionMenu
                    items={[
                      {
                        label: t('reverseVoucher', 'Reverse Voucher'),
                        icon: UndoIcon,
                        danger: true,
                        onClick: () => setReverseTarget(v),
                      },
                    ]}
                  />
                ) : (
                  <span className="text-[11px] theme-text-secondary">—</span>
                ),
            },
          ]
        : []),
    ],
    [t, formatNumber, onReverseExpenseVoucher]
  );

  const payslipColumns: Column<StaffPayslip>[] = useMemo(
    () => [
      {
        key: 'payslip_number',
        header: t('payslip', 'Payslip #'),
        render: (slip) => (
          <span className="font-mono font-bold theme-accent">{slip.payslip_number}</span>
        ),
      },
      {
        key: 'staff_name',
        header: t('employee', 'Employee'),
        render: (slip) => (
          <div>
            <span className="font-semibold theme-text-primary block">{slip.staff_name}</span>
            <span className="text-[11px] theme-text-secondary">
              {[slip.staff_employee_id, slip.designation].filter(Boolean).join(' • ')}
            </span>
          </div>
        ),
      },
      {
        key: 'base_salary',
        header: t('baseSalary', 'Base'),
        align: 'right',
        render: (slip) => (
          <span className="font-mono theme-text-primary">
            ৳ {formatNumber(Number(slip.base_salary || 0))}
          </span>
        ),
      },
      {
        key: 'total_allowances',
        header: t('allowances', 'Allowances'),
        align: 'right',
        render: (slip) => (
          <span className="font-mono text-emerald-600 dark:text-emerald-400">
            +৳ {formatNumber(Number(slip.total_allowances || 0))}
          </span>
        ),
      },
      {
        key: 'total_deductions',
        header: t('deductions', 'Deductions'),
        align: 'right',
        render: (slip) => (
          <span className="font-mono text-rose-600 dark:text-rose-400">
            -৳ {formatNumber(Number(slip.total_deductions || 0))}
          </span>
        ),
      },
      {
        key: 'net_payable',
        header: t('netPayable', 'Net Pay'),
        align: 'right',
        render: (slip) => (
          <span className="font-mono font-bold theme-text-primary">
            ৳ {formatNumber(Number(slip.net_payable || 0))}
          </span>
        ),
      },
      {
        key: 'action',
        header: t('action', 'Action'),
        align: 'right',
        render: (slip) => (
          <ActionMenu
            items={[
              {
                label: t('printReceipt', 'View & Print Payslip'),
                icon: PrinterIcon,
                onClick: () => onOpenPayslip(slip),
              },
            ]}
          />
        ),
      },
    ],
    [t, formatNumber, onOpenPayslip]
  );

  const runColumns: Column<StaffPayrollRun>[] = useMemo(
    () => [
      {
        key: 'payroll_month',
        header: t('billingMonth', 'Month'),
        render: (run) => (
          <span className="font-mono font-bold theme-accent">{run.payroll_month}</span>
        ),
      },
      {
        key: 'total_staff_count',
        header: t('employee', 'Staff Count'),
        align: 'center',
        render: (run) => (
          <span className="font-mono font-semibold theme-text-primary">
            {formatNumber(run.total_staff_count || 0)}
          </span>
        ),
      },
      {
        key: 'total_gross',
        header: t('baseSalary', 'Gross'),
        align: 'right',
        render: (run) => (
          <span className="font-mono theme-text-primary">
            ৳ {formatNumber(Number(run.total_gross || 0))}
          </span>
        ),
      },
      {
        key: 'total_net_disbursed',
        header: t('netPayable', 'Net Disbursed'),
        align: 'right',
        render: (run) => (
          <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
            ৳ {formatNumber(Number(run.total_net_disbursed || 0))}
          </span>
        ),
      },
      {
        key: 'status',
        header: t('status', 'Status'),
        align: 'center',
        render: (run) => (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
            {run.status}
          </span>
        ),
      },
    ],
    [t, formatNumber]
  );

  const advanceColumns: Column<StaffSalaryAdvance>[] = useMemo(
    () => [
      {
        key: 'staff_name',
        header: t('employee', 'Employee'),
        render: (adv) => (
          <div>
            <span className="font-semibold theme-text-primary block">
              {adv.staff_name || adv.staff}
            </span>
            <span className="text-[11px] theme-text-secondary">
              {adv.purpose || adv.staff_employee_id}
            </span>
          </div>
        ),
      },
      {
        key: 'principal_amount',
        header: t('amount', 'Principal'),
        align: 'right',
        render: (adv) => (
          <span className="font-mono font-bold theme-text-primary">
            ৳ {formatNumber(Number(adv.principal_amount || 0))}
          </span>
        ),
      },
      {
        key: 'remaining_balance',
        header: t('remaining', 'Balance'),
        align: 'right',
        render: (adv) => (
          <span className="font-mono text-amber-600 dark:text-amber-400">
            ৳ {formatNumber(Number(adv.remaining_balance || 0))}
          </span>
        ),
      },
      {
        key: 'status',
        header: t('status', 'Status'),
        align: 'center',
        render: (adv) => (
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
              adv.status === 'DISBURSED' || adv.status === 'REPAID'
                ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                : adv.status === 'REJECTED'
                ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                : 'bg-amber-500/12 text-amber-600 dark:text-amber-400'
            }`}
          >
            {adv.status}
          </span>
        ),
      },
      {
        key: 'action',
        header: t('action', 'Action'),
        align: 'right',
        render: (adv) =>
          adv.status === 'PENDING' || adv.status === 'APPROVED' ? (
            <ActionMenu
              items={[
                {
                  label: t('disburse', 'Disburse'),
                  icon: CheckCircleIcon,
                  disabled: disbursingId === adv.id,
                  onClick: () => handleDisburse(adv.id),
                },
              ]}
            />
          ) : (
            <span className="text-[11px] theme-text-secondary">—</span>
          ),
      },
    ],
    [t, formatNumber, disbursingId]
  );

  const waiverColumns: Column<StudentFeeWaiver>[] = useMemo(
    () => [
      {
        key: 'student_name',
        header: t('student', 'Student'),
        render: (w) => (
          <div>
            <span className="font-semibold theme-text-primary block">
              {w.student_name || w.student}
            </span>
            <span className="text-[11px] theme-text-secondary">{w.reason}</span>
          </div>
        ),
      },
      {
        key: 'fee_head_name',
        header: t('waiverFeeHeadCol', 'Fee Head'),
        render: (w) => (
          <span className="text-xs theme-text-secondary">
            {w.fee_head_name || 'All Tuition Fees'}
          </span>
        ),
      },
      {
        key: 'discount_value',
        header: t('amount', 'Waiver / Subsidy'),
        align: 'right',
        render: (w) => (
          <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
            {w.waiver_type === 'PERCENTAGE'
              ? `${formatNumber(Number(w.discount_value || 0))}%`
              : `৳ ${formatNumber(Number(w.discount_value || 0))}`}
          </span>
        ),
      },
      {
        key: 'valid_from',
        header: t('voucherDate', 'Effective'),
        render: (w) => <span className="text-xs theme-text-secondary">{w.valid_from}</span>,
      },
    ],
    [t, formatNumber]
  );

  const registerOptions = useMemo(
    () => [
      {
        value: 'expenses',
        label: `${t('allExpensesLabel', 'All Expenses')} (${institutionalExpenseVouchers.length})`,
      },
      { value: 'payslips', label: `${t('payslips', 'Payslips')} (${payslips.length})` },
      { value: 'runs', label: `${t('payrollRuns', 'Payroll Runs')} (${payrollRuns.length})` },
      { value: 'advances', label: `${t('advances', 'Salary Advances')} (${advances.length})` },
      { value: 'waivers', label: `${t('waivers', 'Scholarships & Waivers')} (${waivers.length})` },
    ],
    [t, institutionalExpenseVouchers.length, payslips.length, payrollRuns.length, advances.length, waivers.length]
  );

  const activeTotalCount =
    subView === 'expenses'
      ? filteredExpenses.length
      : subView === 'payslips'
      ? filteredPayslips.length
      : subView === 'runs'
      ? payrollRuns.length
      : subView === 'waivers'
      ? filteredWaivers.length
      : filteredAdvances.length;

  const totalPages = Math.max(1, Math.ceil(activeTotalCount / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pageStart = (safePage - 1) * pageSize;

  const paginatedExpenses = useMemo(
    () => filteredExpenses.slice(pageStart, pageStart + pageSize),
    [filteredExpenses, pageStart, pageSize]
  );
  const paginatedPayslips = useMemo(
    () => filteredPayslips.slice(pageStart, pageStart + pageSize),
    [filteredPayslips, pageStart, pageSize]
  );
  const paginatedRuns = useMemo(
    () => payrollRuns.slice(pageStart, pageStart + pageSize),
    [payrollRuns, pageStart, pageSize]
  );
  const paginatedWaivers = useMemo(
    () => filteredWaivers.slice(pageStart, pageStart + pageSize),
    [filteredWaivers, pageStart, pageSize]
  );
  const paginatedAdvances = useMemo(
    () => filteredAdvances.slice(pageStart, pageStart + pageSize),
    [filteredAdvances, pageStart, pageSize]
  );

  return (
    <div className="@container space-y-4">
      <FilterBox
        primaryRow={
          <div className="grid grid-cols-1 @[560px]:grid-cols-3 gap-3 items-end">
            <CustomInput
              label={t('searchPlaceholder', 'Search')}
              icon={SearchIcon}
              value={searchTerm}
              onChange={(val: string) => {
                setSearchTerm(String(val ?? ''));
                setCurrentPage(1);
              }}
              placeholder={t(
                'searchExpensePlaceholder',
                'Search expense, payee, bill #, employee, or waiver...'
              )}
            />
            <CustomSelect
              label={t('registerTypeLabel', 'Register Type')}
              value={subView}
              onChange={(v: string) => {
                setSubView(
                  (v as 'expenses' | 'payslips' | 'runs' | 'advances' | 'waivers') || 'expenses'
                );
                setStatusFilter('ALL');
                setCurrentPage(1);
              }}
              options={registerOptions}
            />
            {subView === 'expenses' ? (
              <CustomSelect
                label={t('status', 'Status')}
                value={statusFilter}
                onChange={(val: string) => {
                  setStatusFilter(val || 'ALL');
                  setCurrentPage(1);
                }}
                options={[
                  { value: 'ALL', label: t('allStatuses', 'All Statuses') },
                  { value: 'POSTED', label: 'Posted' },
                  { value: 'REVERSED', label: 'Reversed' },
                ]}
              />
            ) : (
              <div className="hidden @[560px]:block" />
            )}
          </div>
        }
        hasActiveFilters={Boolean(searchTerm || statusFilter !== 'ALL')}
        onResetFilters={() => {
          setSearchTerm('');
          setStatusFilter('ALL');
          setCurrentPage(1);
        }}
        onRefresh={onRefresh}
        isRefreshing={loading}
      >
        {/* Single-Line Expense / Payroll / Scholarship Action Controls */}
        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <CustomButton
            size="sm"
            variant="sub"
            icon={CalculatorIcon}
            onClick={onOpenRunPayroll}
          >
            {t('processPayroll', 'Run Payroll')}
          </CustomButton>
          <CustomButton
            size="sm"
            variant="sub"
            icon={WalletIcon}
            onClick={onOpenAdvance}
          >
            {t('salaryAdvance', 'Salary Advance')}
          </CustomButton>
          {onOpenGrantWaiver && (
            <CustomButton
              size="sm"
              variant="sub"
              icon={ReceiptPercentIcon}
              onClick={onOpenGrantWaiver}
            >
              {t('grantWaiver', 'Grant Waiver')}
            </CustomButton>
          )}
        </div>
      </FilterBox>

      {loading ? (
        <FinanceSkeleton compact />
      ) : subView === 'expenses' ? (
        filteredExpenses.length === 0 ? (
          <EmptyState
            icon={TrendingDownIcon}
            title={t('noRecordsFound', 'No institutional expenses recorded yet')}
            description={t(
              'expensesEmptyDesc',
              'Issue Payment Vouchers in the Expense Voucher tab or process staff payroll.'
            )}
          />
        ) : (
          <div className="space-y-4">
            <DataTable data={paginatedExpenses} columns={expenseColumns} rowKey="id" />
            <Pagination
              currentPage={safePage}
              totalItems={filteredExpenses.length}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={(nextSize) => {
                setPageSize(nextSize);
                setCurrentPage(1);
              }}
              itemLabel={t('vouchers', 'vouchers')}
            />
          </div>
        )
      ) : subView === 'payslips' ? (
        filteredPayslips.length === 0 ? (
          <EmptyState
            icon={CalculatorIcon}
            title={t('noRecordsFound', 'No payslips generated yet')}
            description="Run monthly payroll to automatically compute base pay, allowances, and advances."
          />
        ) : (
          <div className="space-y-4">
            <DataTable data={paginatedPayslips} columns={payslipColumns} rowKey="id" />
            <Pagination
              currentPage={safePage}
              totalItems={filteredPayslips.length}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={(nextSize) => {
                setPageSize(nextSize);
                setCurrentPage(1);
              }}
              itemLabel={t('payslips', 'payslips')}
            />
          </div>
        )
      ) : subView === 'runs' ? (
        payrollRuns.length === 0 ? (
          <EmptyState
            icon={CalculatorIcon}
            title={t('noRecordsFound', 'No payroll runs recorded')}
            description="Click Run Payroll to generate your first institutional payroll batch."
          />
        ) : (
          <div className="space-y-4">
            <DataTable data={paginatedRuns} columns={runColumns} rowKey="id" />
            <Pagination
              currentPage={safePage}
              totalItems={payrollRuns.length}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={(nextSize) => {
                setPageSize(nextSize);
                setCurrentPage(1);
              }}
              itemLabel={t('payrollRuns', 'runs')}
            />
          </div>
        )
      ) : subView === 'waivers' ? (
        filteredWaivers.length === 0 ? (
          <EmptyState
            icon={ReceiptPercentIcon}
            title={t('noRecordsFound', 'No scholarships or waivers found')}
            description="Scholarships & fee waivers represent institutional subsidies—grant them using the button above."
          />
        ) : (
          <div className="space-y-4">
            <DataTable data={paginatedWaivers} columns={waiverColumns} rowKey="id" />
            <Pagination
              currentPage={safePage}
              totalItems={filteredWaivers.length}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={(nextSize) => {
                setPageSize(nextSize);
                setCurrentPage(1);
              }}
              itemLabel={t('waivers', 'waivers')}
            />
          </div>
        )
      ) : filteredAdvances.length === 0 ? (
        <EmptyState
          icon={WalletIcon}
          title={t('noRecordsFound', 'No salary advances recorded')}
          description="Submit an advance request or loan recovery plan for any staff member."
        />
      ) : (
        <div className="space-y-4">
          <DataTable data={paginatedAdvances} columns={advanceColumns} rowKey="id" />
          <Pagination
            currentPage={safePage}
            totalItems={filteredAdvances.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setCurrentPage(1);
            }}
            itemLabel={t('advances', 'advances')}
          />
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(reverseTarget)}
        onClose={() => setReverseTarget(null)}
        onConfirm={handleConfirmReverseExpense}
        title={t('reverseVoucher', 'Reverse Voucher')}
        message={t(
          'confirmReverseVoucher',
          'Reverse this posted voucher and restore account balances?'
        )}
        confirmText={t('reverseVoucher', 'Reverse Voucher')}
        variant="danger"
        confirmLoading={reversing}
      />
    </div>
  );
};
