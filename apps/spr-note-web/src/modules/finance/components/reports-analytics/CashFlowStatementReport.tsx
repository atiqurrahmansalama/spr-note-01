import React, { useEffect, useState, useMemo } from 'react';
import FilterBox from '@/components/ui/FilterBox';
import MetricsGrid, { type MetricItem } from '@/components/ui/MetricsGrid';
import DataTable, { type Column } from '@/components/ui/DataTable';
import DateRangePicker from '@/components/selectors/DateRangePicker';
import CustomButton from '@/components/ui/CustomButton';
import EmptyState from '@/components/ui/EmptyState';
import {
  BanknotesIcon,
  TrendingUpIcon,
  TrendingDownIcon,
  WalletIcon,
  DownloadIcon,
} from '@/components/ui/Icons';
import { DocLabPrintButton } from '@/components/print/components/DocLabPrintButton';
import {
  FINANCE_LEDGER_REPORT_SCOPE_ID,
  buildFinanceReportDocLabRecord,
  registerFinanceDocLabScopes,
} from '../../docLabSchemas';

registerFinanceDocLabScopes();
import { useFinanceTranslation } from '../../locales';
import { useFinanceCurrency } from '../../hooks/useFinanceCurrency';
import { FinanceSkeleton } from '../FinanceSkeleton';
import type { CashFlowStatementData } from '../../types';

interface CashFlowStatementReportProps {
  data: CashFlowStatementData | null;
  loading?: boolean;
  onFetch: (params?: Record<string, unknown>) => void;
}

interface CashFlowRow {
  id: string;
  section: string;
  label: string;
  amount: number;
  isSummary?: boolean;
}

export const CashFlowStatementReport: React.FC<CashFlowStatementReportProps> = ({
  data,
  loading = false,
  onFetch,
}) => {
  const { t } = useFinanceTranslation();
  const { formatMoney } = useFinanceCurrency();
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  const buildParams = () => {
    const params: Record<string, unknown> = {};
    if (startDate) params.start_date = startDate;
    if (endDate) params.end_date = endDate;
    return params;
  };

  useEffect(() => {
    onFetch(buildParams());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onFetch, startDate, endDate]);

  const metrics: MetricItem[] = useMemo(() => {
    if (!data) return [];
    return [
      {
        id: 'opening',
        label: t('openingCashLabel', 'Opening Cash & Bank'),
        value: formatMoney(data.opening_balance),
        icon: BanknotesIcon,
        color: 'sky',
      },
      {
        id: 'inflows',
        label: t('totalInflowsLabel', 'Period Cash Inflows'),
        value: formatMoney(data.total_inflows),
        icon: TrendingUpIcon,
        color: 'emerald',
      },
      {
        id: 'outflows',
        label: t('totalOutflowsLabel', 'Period Cash Outflows'),
        value: formatMoney(data.total_outflows),
        icon: TrendingDownIcon,
        color: 'rose',
      },
      {
        id: 'closing',
        label: t('closingCashLabel', 'Closing Cash & Bank'),
        value: formatMoney(data.closing_balance),
        subLabel: `${t('netCashChangeLabel', 'Net Change')}: ${formatMoney(data.net_cash_change, { showSign: true })}`,
        icon: WalletIcon,
        color: data.closing_balance >= 0 ? 'indigo' : 'rose',
      },
    ];
  }, [data, t, formatMoney]);

  const rows: CashFlowRow[] = useMemo(() => {
    if (!data) return [];
    const b = data.breakdown;
    return [
      { id: 'open', section: 'Balance', label: t('openingCashLabel', 'Opening Cash & Bank Balance'), amount: data.opening_balance, isSummary: true },
      { id: 'fees', section: 'Inflow', label: t('studentFeesChannel', 'Student Fee Collections (POS)'), amount: b.student_fee_inflow },
      { id: 'other_in', section: 'Inflow', label: t('otherIncomeLabel', 'Donations, Grants & Other Revenue'), amount: b.donations_and_other_inflow },
      { id: 'payroll', section: 'Outflow', label: t('tabStaffPayroll', 'Staff Payroll Disbursements'), amount: -b.payroll_outflow },
      { id: 'ops', section: 'Outflow', label: t('allExpensesLabel', 'Operational & Vendor Expenses'), amount: -b.operational_expense_outflow },
      { id: 'contra', section: 'Transfers', label: t('contraShort', 'Net Contra Transfers'), amount: b.contra_transfer_net },
      { id: 'net', section: 'Summary', label: t('netCashChangeLabel', 'Net Cash Increase / (Decrease)'), amount: data.net_cash_change, isSummary: true },
      { id: 'close', section: 'Balance', label: t('closingCashLabel', 'Closing Cash & Bank Balance'), amount: data.closing_balance, isSummary: true },
    ];
  }, [data, t]);

  const columns: Column<CashFlowRow>[] = useMemo(
    () => [
      {
        key: 'section',
        header: t('entityType', 'Section'),
        render: (r) => <span className="text-xs font-semibold theme-text-secondary">{r.section}</span>,
      },
      {
        key: 'label',
        header: t('cashFlowLineLabel', 'Cash Flow Activity'),
        render: (r) => (
          <span className={r.isSummary ? 'font-bold theme-text-primary' : 'theme-text-primary'}>
            {r.label}
          </span>
        ),
      },
      {
        key: 'amount',
        header: t('amount', 'Amount'),
        align: 'right',
        render: (r) => (
          <span
            className={`font-mono font-bold ${
              r.amount < 0
                ? 'text-rose-600 dark:text-rose-400'
                : r.isSummary
                ? 'theme-accent'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {formatMoney(r.amount, { decimals: 2, showSign: !r.isSummary })}
          </span>
        ),
      },
    ],
    [t, formatMoney]
  );

  const handleExportCsv = () => {
    if (!rows.length) return;
    const csvRows = [
      ['Section', 'Activity', 'Amount'],
      ...rows.map((r) => [`"${r.section}"`, `"${r.label.replace(/"/g, '""')}"`, String(r.amount)]),
    ];
    const blob = new Blob([csvRows.map((r) => r.join(',')).join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cash-flow-${startDate || 'all'}-${endDate || 'all'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="@container space-y-4">
      <FilterBox
        collapsible
        defaultExpanded={false}
        primaryRow={
          <div className="max-w-sm">
            <DateRangePicker
              label={t('dateRangeLabel', 'Date Range')}
              startDate={startDate}
              endDate={endDate}
              onRangeSelect={(s, e) => {
                setStartDate(s || '');
                setEndDate(e || '');
              }}
              size="sm"
              allowAllTime
            />
          </div>
        }
        hasActiveFilters={Boolean(startDate || endDate)}
        onResetFilters={() => {
          setStartDate('');
          setEndDate('');
        }}
        onRefresh={() => onFetch(buildParams())}
        isRefreshing={loading}
        footerActions={
          <div className="flex flex-wrap items-center gap-2">
            <CustomButton
              size="xs"
              variant="sub"
              icon={DownloadIcon}
              disabled={!rows.length}
              onClick={handleExportCsv}
            >
              {t('exportCsv', 'Export CSV')}
            </CustomButton>
            <DocLabPrintButton
              scopeId={FINANCE_LEDGER_REPORT_SCOPE_ID}
              size="xs"
              variant="sub"
              label={t('printReceipt', 'Print')}
              title={t('cashFlowStatement', 'Cash Flow Statement')}
              disabled={!rows.length}
              records={
                data && rows.length
                  ? [
                      buildFinanceReportDocLabRecord({
                        title: t('cashFlowStatement', 'Cash Flow Statement'),
                        period: `${startDate || 'Start'} to ${endDate || 'Current'}`,
                        summaryItems: [
                          { label: t('openingCashLabel', 'Opening'), value: formatMoney(data.opening_balance) },
                          { label: t('netCashChangeLabel', 'Net Change'), value: formatMoney(data.net_cash_change) },
                          { label: t('closingCashLabel', 'Closing'), value: formatMoney(data.closing_balance) },
                        ],
                        headers: ['Section', 'Activity', 'Amount'],
                        rows: rows.map((r) => [r.section, r.label, formatMoney(r.amount, { decimals: 2 })]),
                      }),
                    ]
                  : []
              }
            />
          </div>
        }
      />

      {loading && !data ? (
        <FinanceSkeleton compact />
      ) : !data ? (
        <EmptyState
          icon={BanknotesIcon}
          title={t('noRecordsFound', 'No Cash Flow records found')}
          description={t(
            'cashFlowEmptyDesc',
            'Post receipts or payment vouchers to generate a cash flow statement.'
          )}
        />
      ) : (
        <>
          <MetricsGrid
            items={metrics}
            variant="kpi"
            cols={4}
            className="grid-cols-1 @[480px]:grid-cols-2 @[920px]:grid-cols-4 gap-3.5"
          />
          <DataTable data={rows} columns={columns} rowKey="id" />
        </>
      )}
    </div>
  );
};
