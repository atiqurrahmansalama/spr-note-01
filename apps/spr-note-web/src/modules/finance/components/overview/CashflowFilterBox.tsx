import React, { useMemo } from 'react';
import FilterBox, { type FilterBoxScopeItem } from '@/components/ui/FilterBox';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomButton from '@/components/ui/CustomButton';
import DateRangePicker from '@/components/selectors/DateRangePicker';
import {
  UsersIcon,
  UserIcon,
  TrendingDownIcon,
  InvoiceIcon,
  CalculatorIcon,
} from '@/components/ui/Icons';
import { useFinanceTranslation } from '../../locales';
import {
  DEFAULT_CASHFLOW_FILTERS,
  extractStudentOptions,
  extractStaffOptions,
  extractClassOptions,
  countActiveCashflowFilters,
  resolveDateBounds,
  type CashflowFilterState,
  type CashflowPartyType,
} from '../../utils/cashflowFilterUtils';
import type {
  MoneyReceipt,
  StudentInvoice,
  StaffPayslip,
  InstitutionalFund,
} from '../../types';

export interface CashflowFilterBoxProps {
  filters: CashflowFilterState;
  onChange: (next: CashflowFilterState) => void;
  receipts: MoneyReceipt[];
  invoices: StudentInvoice[];
  payslips: StaffPayslip[];
  funds: InstitutionalFund[];
  onRefresh?: () => void;
  isRefreshing?: boolean;
  onOpenRecordExpense?: () => void;
  onOpenBatchBilling?: () => void;
  onOpenProcessPayroll?: () => void;
}

const PAYMENT_METHOD_VALUES = [
  'CASH',
  'BANK',
  'BKASH',
  'NAGAD',
  'ROCKET',
  'UPAY',
  'CARD',
  'CHEQUE',
  'ONLINE',
] as const;

/**
 * Enterprise Collapsible Filter Box for Finance Overview Cashflow Analytics.
 * Reuses app-standard FilterBox, DateRangePicker (with built-in Custom Range calendar),
 * and CustomSelect with @container breakpoints and zero search bar or native date inputs.
 */
export const CashflowFilterBox: React.FC<CashflowFilterBoxProps> = ({
  filters,
  onChange,
  receipts,
  invoices,
  payslips,
  funds,
  onRefresh,
  isRefreshing = false,
  onOpenRecordExpense,
  onOpenBatchBilling,
  onOpenProcessPayroll,
}) => {
  const { t } = useFinanceTranslation();

  const update = <K extends keyof CashflowFilterState>(
    key: K,
    value: CashflowFilterState[K]
  ) => {
    onChange({ ...filters, [key]: value });
  };

  const studentOptions = useMemo(
    () => [
      { value: 'ALL', label: t('allStudentsOption', 'All Students') },
      ...extractStudentOptions(invoices, receipts),
    ],
    [invoices, receipts, t]
  );

  const staffOptions = useMemo(
    () => [
      { value: 'ALL', label: t('allStaffOption', 'All Staff') },
      ...extractStaffOptions(payslips),
    ],
    [payslips, t]
  );

  const classOptions = useMemo(
    () => [
      { value: 'ALL', label: t('allClasses', 'All Classes') },
      ...extractClassOptions(invoices, receipts),
    ],
    [invoices, receipts, t]
  );

  const fundOptions = useMemo(
    () => [
      { value: 'ALL', label: t('allFundsOption', 'All Funds') },
      ...funds.map((f) => ({ value: f.id, label: f.name, subLabel: f.fund_code })),
    ],
    [funds, t]
  );

  const partyTypeOptions = useMemo(
    () => [
      { value: 'ALL', label: t('partyAll', 'All Parties') },
      { value: 'STUDENT', label: t('partyStudent', 'Students') },
      { value: 'STAFF', label: t('partyStaff', 'Staff & Payroll') },
      { value: 'DONOR', label: t('partyDonor', 'Donors & General') },
    ],
    [t]
  );

  const paymentMethodOptions = useMemo(
    () => [
      { value: 'ALL', label: t('allMethodsOption', 'All Methods') },
      ...PAYMENT_METHOD_VALUES.map((m) => ({ value: m, label: m })),
    ],
    [t]
  );

  const voucherTypeOptions = useMemo(
    () => [
      { value: 'ALL', label: t('allTypes', 'All Types') },
      { value: 'RV', label: t('receiptVoucherShort', 'Receipt (RV)') },
      { value: 'PV', label: t('paymentVoucherShort', 'Payment (PV)') },
      { value: 'JV', label: t('journalShort', 'Journal (JV)') },
      { value: 'CV', label: t('contraShort', 'Contra (CV)') },
    ],
    [t]
  );

  const effectiveBounds = useMemo(() => resolveDateBounds(filters), [filters]);
  const defaultBounds = useMemo(
    () => resolveDateBounds(DEFAULT_CASHFLOW_FILTERS),
    []
  );
  const activeCount = useMemo(() => countActiveCashflowFilters(filters), [filters]);

  const handleDateRangeSelect = (start: string, end: string) => {
    if (!start && !end) {
      onChange({
        ...filters,
        datePreset: 'ALL_TIME',
        dateFrom: '',
        dateTo: '',
      });
      return;
    }
    if (start === defaultBounds.from && end === defaultBounds.to) {
      onChange({
        ...filters,
        datePreset: DEFAULT_CASHFLOW_FILTERS.datePreset,
        dateFrom: '',
        dateTo: '',
      });
      return;
    }
    onChange({
      ...filters,
      datePreset: 'CUSTOM',
      dateFrom: start,
      dateTo: end,
    });
  };

  const scopeItems: FilterBoxScopeItem[] = useMemo(() => {
    const items: FilterBoxScopeItem[] = [];
    if (filters.studentId !== 'ALL') {
      const found = studentOptions.find((o) => o.value === filters.studentId);
      items.push({ label: t('student', 'Student'), value: found?.label || filters.studentId });
    }
    if (filters.staffId !== 'ALL') {
      const found = staffOptions.find((o) => o.value === filters.staffId);
      items.push({ label: t('employee', 'Staff'), value: found?.label || filters.staffId });
    }
    if (filters.className !== 'ALL') {
      items.push({ label: t('classLabel', 'Class'), value: filters.className });
    }
    if (filters.voucherType !== 'ALL') {
      items.push({ label: t('voucherType', 'Voucher'), value: filters.voucherType });
    }
    return items;
  }, [filters, studentOptions, staffOptions, t]);

  return (
    <FilterBox
      collapsible
      defaultExpanded={false}
      moreLabel={t('moreFiltersLabel', 'More Filters')}
      hideMoreLabel={t('hideFiltersLabel', 'Hide Filters')}
      resetLabel={t('resetFiltersLabel', 'Reset')}
      scopeItems={scopeItems}
      hasActiveFilters={activeCount > 0}
      activeFilterCount={activeCount}
      onResetFilters={() => onChange(DEFAULT_CASHFLOW_FILTERS)}
      onRefresh={onRefresh}
      isRefreshing={isRefreshing}
      primaryRow={
        <div className="grid grid-cols-1 @[480px]:grid-cols-2 @[880px]:grid-cols-4 gap-3 items-end">
          <DateRangePicker
            label={t('dateRangeLabel', 'Date Range')}
            startDate={effectiveBounds.from}
            endDate={effectiveBounds.to}
            onRangeSelect={handleDateRangeSelect}
            size="sm"
            allowAllTime
          />
          <CustomSelect
            label={t('partyTypeLabel', 'Entity / Party')}
            icon={UsersIcon}
            value={filters.partyType}
            onChange={(val: string) =>
              update('partyType', (val || 'ALL') as CashflowPartyType)
            }
            options={partyTypeOptions}
            size="sm"
          />
          <CustomSelect
            label={t('fund', 'Fund')}
            value={filters.fundId}
            onChange={(val: string) => update('fundId', val || 'ALL')}
            options={fundOptions}
            size="sm"
          />
          <CustomSelect
            label={t('paymentMethod', 'Payment Method')}
            value={filters.paymentMethod}
            onChange={(val: string) => update('paymentMethod', val || 'ALL')}
            options={paymentMethodOptions}
            size="sm"
          />
        </div>
      }
      secondaryRow={
        <div className="grid grid-cols-1 @[480px]:grid-cols-2 @[880px]:grid-cols-4 gap-3 items-end">
          <CustomSelect
            label={t('student', 'Student')}
            icon={UserIcon}
            value={filters.studentId}
            onChange={(val: string) =>
              onChange({
                ...filters,
                studentId: val || 'ALL',
                staffId: val && val !== 'ALL' ? 'ALL' : filters.staffId,
              })
            }
            options={studentOptions}
            size="sm"
          />
          <CustomSelect
            label={t('employee', 'Staff / Teacher')}
            icon={UserIcon}
            value={filters.staffId}
            onChange={(val: string) =>
              onChange({
                ...filters,
                staffId: val || 'ALL',
                studentId: val && val !== 'ALL' ? 'ALL' : filters.studentId,
              })
            }
            options={staffOptions}
            size="sm"
          />
          <CustomSelect
            label={t('classLabel', 'Class')}
            value={filters.className}
            onChange={(val: string) => update('className', val || 'ALL')}
            options={classOptions}
            size="sm"
          />
          <CustomSelect
            label={t('voucherType', 'Voucher Type')}
            value={filters.voucherType}
            onChange={(val: string) => update('voucherType', val || 'ALL')}
            options={voucherTypeOptions}
            size="sm"
          />
        </div>
      }
      footerActions={
        <div className="flex flex-wrap items-center gap-2">
          {onOpenRecordExpense && (
            <CustomButton
              size="sm"
              variant="sub"
              icon={TrendingDownIcon}
              onClick={onOpenRecordExpense}
            >
              {t('recordExpenseBtn', 'Expense Voucher')}
            </CustomButton>
          )}
          {onOpenBatchBilling && (
            <CustomButton
              size="sm"
              variant="sub"
              icon={InvoiceIcon}
              onClick={onOpenBatchBilling}
            >
              {t('batchInvoicing', 'Batch Invoicing')}
            </CustomButton>
          )}
          {onOpenProcessPayroll && (
            <CustomButton
              size="sm"
              variant="sub"
              icon={CalculatorIcon}
              onClick={onOpenProcessPayroll}
            >
              {t('processPayroll', 'Run Payroll')}
            </CustomButton>
          )}
        </div>
      }
    />
  );
};

export default CashflowFilterBox;
