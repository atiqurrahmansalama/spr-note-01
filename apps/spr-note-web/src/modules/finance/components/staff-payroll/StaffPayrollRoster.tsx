import React, { useState, useMemo } from 'react';
import FilterBox from '@/components/ui/FilterBox';
import DataTable, { type Column } from '@/components/ui/DataTable';
import CustomInput from '@/components/ui/custom-input';
import CustomButton from '@/components/ui/CustomButton';
import SegmentedSwitch from '@/components/ui/SegmentedSwitch';
import EmptyState from '@/components/ui/EmptyState';
import {
  CalculatorIcon,
  PrinterIcon,
  PlusIcon,
  SearchIcon,
  WalletIcon,
  CheckCircleIcon,
} from '@/components/ui/Icons';
import { useToast } from '@/context/ToastContext';
import { useFinanceTranslation } from '../../locales';
import { FinanceSkeleton } from '../FinanceSkeleton';
import type { StaffPayrollRun, StaffPayslip, StaffSalaryAdvance } from '../../types';

interface StaffPayrollRosterProps {
  payrollRuns: StaffPayrollRun[];
  payslips: StaffPayslip[];
  advances: StaffSalaryAdvance[];
  loading?: boolean;
  onRefresh: () => void;
  onOpenPayslip: (slip: StaffPayslip) => void;
  onOpenRunPayroll: () => void;
  onOpenAdvance: () => void;
  onDisburseAdvance: (advanceId: string) => Promise<unknown>;
}

export const StaffPayrollRoster: React.FC<StaffPayrollRosterProps> = ({
  payrollRuns,
  payslips,
  advances,
  loading = false,
  onRefresh,
  onOpenPayslip,
  onOpenRunPayroll,
  onOpenAdvance,
  onDisburseAdvance,
}) => {
  const { t, formatNumber } = useFinanceTranslation();
  const { showToast } = useToast() as any;

  const [subView, setSubView] = useState<'payslips' | 'runs' | 'advances'>('payslips');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [disbursingId, setDisbursingId] = useState<string | null>(null);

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
          <CustomButton
            size="xs"
            variant="sub"
            icon={PrinterIcon}
            onClick={() => onOpenPayslip(slip)}
          >
            {t('payslip', 'Payslip')}
          </CustomButton>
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
            <CustomButton
              size="xs"
              variant="primary"
              icon={CheckCircleIcon}
              loading={disbursingId === adv.id}
              onClick={() => handleDisburse(adv.id)}
            >
              {t('disburse', 'Disburse')}
            </CustomButton>
          ) : (
            <span className="text-[11px] theme-text-secondary">—</span>
          ),
      },
    ],
    [t, formatNumber, disbursingId]
  );

  return (
    <div className="@container space-y-4">
      <FilterBox
        primaryRow={
          <div className="grid grid-cols-1 @[640px]:grid-cols-2 gap-3 items-end">
            <CustomInput
              label={t('searchPlaceholder', 'Search')}
              icon={SearchIcon}
              value={searchTerm}
              onChange={(val: string) => setSearchTerm(String(val ?? ''))}
              placeholder="Search employee, ID, or payslip #..."
            />
            <div className="flex items-end">
              <SegmentedSwitch
                value={subView}
                onChange={(v: any) => setSubView(v)}
                options={[
                  { value: 'payslips', label: `${t('payslips', 'Payslips')} (${payslips.length})` },
                  { value: 'runs', label: `${t('payrollRuns', 'Runs')} (${payrollRuns.length})` },
                  { value: 'advances', label: `${t('advances', 'Advances')} (${advances.length})` },
                ]}
              />
            </div>
          </div>
        }
        hasActiveFilters={Boolean(searchTerm)}
        onResetFilters={() => setSearchTerm('')}
        onRefresh={onRefresh}
        isRefreshing={loading}
        footerActions={
          <div className="flex items-center gap-2 flex-wrap">
            <CustomButton
              size="sm"
              variant="primary"
              icon={PlusIcon}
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
          </div>
        }
      />

      {loading ? (
        <FinanceSkeleton compact />
      ) : subView === 'payslips' ? (
        filteredPayslips.length === 0 ? (
          <EmptyState
            icon={CalculatorIcon}
            title={t('noRecordsFound', 'No payslips generated yet')}
            description="Run monthly payroll to automatically compute base pay, allowances, and advances."
          />
        ) : (
          <div className="rounded-3xl theme-bg-surface border-0 shadow-xs overflow-hidden p-2">
            <DataTable data={filteredPayslips} columns={payslipColumns} rowKey="id" />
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
          <div className="rounded-3xl theme-bg-surface border-0 shadow-xs overflow-hidden p-2">
            <DataTable data={payrollRuns} columns={runColumns} rowKey="id" />
          </div>
        )
      ) : filteredAdvances.length === 0 ? (
        <EmptyState
          icon={WalletIcon}
          title={t('noRecordsFound', 'No salary advances recorded')}
          description="Submit an advance request or loan recovery plan for any staff member."
        />
      ) : (
        <div className="rounded-3xl theme-bg-surface border-0 shadow-xs overflow-hidden p-2">
          <DataTable data={filteredAdvances} columns={advanceColumns} rowKey="id" />
        </div>
      )}
    </div>
  );
};
