import React, { useEffect, useState, useMemo } from 'react';
import FilterBox from '@/components/ui/FilterBox';
import MetricsGrid, { type MetricItem } from '@/components/ui/MetricsGrid';
import DataTable, { type Column } from '@/components/ui/DataTable';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomButton from '@/components/ui/CustomButton';
import DateRangePicker from '@/components/selectors/DateRangePicker';
import EmptyState from '@/components/ui/EmptyState';
import {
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
import type { IncomeExpenseReportData, IncomeExpenseLineItem } from '../../types';

interface IncomeExpenseReportProps {
  data: IncomeExpenseReportData | null;
  loading?: boolean;
  onFetch: (params?: Record<string, unknown>) => void;
}

export const IncomeExpenseReport: React.FC<IncomeExpenseReportProps> = ({
  data,
  loading = false,
  onFetch,
}) => {
  const { t } = useFinanceTranslation();
  const { formatMoney } = useFinanceCurrency();
  const [sectionFilter, setSectionFilter] = useState<'ALL' | 'REVENUE' | 'EXPENSE'>('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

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

  const filteredRevenues = useMemo(() => {
    if (sectionFilter === 'EXPENSE') return [];
    return data?.revenues || [];
  }, [data, sectionFilter]);

  const filteredExpenses = useMemo(() => {
    if (sectionFilter === 'REVENUE') return [];
    return data?.expenses || [];
  }, [data, sectionFilter]);

  const metrics: MetricItem[] = useMemo(() => {
    if (!data) return [];
    return [
      {
        id: 'rev_total',
        label: t('totalRevenue', 'Total Revenue'),
        value: formatMoney(data.total_revenue),
        icon: TrendingUpIcon,
        color: 'emerald',
      },
      {
        id: 'exp_total',
        label: t('totalExpense', 'Total Expenses'),
        value: formatMoney(data.total_expense),
        icon: TrendingDownIcon,
        color: 'rose',
      },
      {
        id: 'net_surplus',
        label: t('netSurplus', 'Net Surplus / Deficit'),
        value: formatMoney(data.net_surplus),
        subLabel:
          data.net_surplus >= 0
            ? t('operatingSurplus', 'Operating Surplus')
            : t('operatingDeficit', 'Operating Deficit'),
        icon: WalletIcon,
        color: data.net_surplus >= 0 ? 'emerald' : 'rose',
      },
    ];
  }, [data, t, formatMoney]);

  const handleExportCsv = () => {
    if (!data) return;
    const rows = [
      ['Type', 'Code', 'Account', 'Amount'],
      ...filteredRevenues.map((r) => ['REVENUE', r.code, `"${r.name}"`, r.amount]),
      ...filteredExpenses.map((ex) => ['EXPENSE', ex.code, `"${ex.name}"`, ex.amount]),
    ];
    const blob = new Blob([rows.map((r) => r.join(',')).join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `income-expense-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const columns: Column<IncomeExpenseLineItem>[] = useMemo(
    () => [
      {
        key: 'code',
        header: t('feeHeadCode', 'Code'),
        render: (item) => <span className="font-mono font-bold theme-accent">{item.code}</span>,
      },
      {
        key: 'name',
        header: t('chartOfAccounts', 'Account'),
        render: (item) => <span className="font-semibold theme-text-primary">{item.name}</span>,
      },
      {
        key: 'amount',
        header: t('amount', 'Balance'),
        align: 'right',
        render: (item) => (
          <span className="font-mono font-bold theme-text-primary">
            {formatMoney(item.amount)}
          </span>
        ),
      },
    ],
    [t, formatMoney]
  );

  return (
    <div className="@container space-y-4">
      {data && (
        <MetricsGrid
          items={metrics}
          variant="kpi"
          cols={3}
          className="grid-cols-1 @[520px]:grid-cols-3 gap-3.5"
        />
      )}

      <FilterBox
        collapsible
        defaultExpanded={false}
        primaryRow={
          <div className="grid grid-cols-1 @[520px]:grid-cols-2 gap-3 items-end">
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
            <CustomSelect
              label={t('statementSectionLabel', 'Statement Section')}
              value={sectionFilter}
              onChange={(val: string) =>
                setSectionFilter((val as 'ALL' | 'REVENUE' | 'EXPENSE') || 'ALL')
              }
              options={[
                { value: 'ALL', label: t('allCategories', 'All Categories') },
                { value: 'REVENUE', label: t('revenue', 'Revenue & Income') },
                { value: 'EXPENSE', label: t('expense', 'Expenses') },
              ]}
              size="sm"
            />
          </div>
        }
        hasActiveFilters={Boolean(sectionFilter !== 'ALL' || startDate || endDate)}
        onResetFilters={() => {
          setSectionFilter('ALL');
          setStartDate('');
          setEndDate('');
        }}
        onRefresh={() => onFetch(buildParams())}
        isRefreshing={loading}
        footerActions={
          <div className="flex items-center gap-2 flex-wrap">
            <CustomButton
              size="sm"
              variant="sub"
              icon={DownloadIcon}
              disabled={!data}
              onClick={handleExportCsv}
            >
              {t('exportCsv', 'Export CSV')}
            </CustomButton>
            <DocLabPrintButton
              scopeId={FINANCE_LEDGER_REPORT_SCOPE_ID}
              size="sm"
              variant="sub"
              label={t('printReceipt', 'Print')}
              title={t('incomeExpense', 'Income & Expense Statement')}
              disabled={!data}
              records={
                data
                  ? [
                      buildFinanceReportDocLabRecord({
                        title: t('incomeExpense', 'Income & Expense Statement'),
                        period: `${startDate || 'All'} to ${endDate || 'Current'}`,
                        headers: ['Type', 'Code', 'Account', 'Amount'],
                        rows: [
                          ...filteredRevenues.map((r) => ['REVENUE', r.code, r.name, formatMoney(r.amount)]),
                          ...filteredExpenses.map((ex) => ['EXPENSE', ex.code, ex.name, formatMoney(ex.amount)]),
                        ],
                      }),
                    ]
                  : []
              }
            />
          </div>
        }
      />

      {loading || !data ? (
        <FinanceSkeleton compact />
      ) : filteredRevenues.length === 0 && filteredExpenses.length === 0 ? (
        <EmptyState
          icon={TrendingUpIcon}
          title={t('noRecordsFound', 'No revenue or expense activity yet')}
          description={t(
            'incomeExpenseEmptyDesc',
            'Income and expense statement populates automatically from posted vouchers and fee receipts.'
          )}
        />
      ) : (
        <div
          className={`grid grid-cols-1 ${
            sectionFilter === 'ALL' ? '@[820px]:grid-cols-2' : ''
          } gap-5`}
        >
          {sectionFilter !== 'EXPENSE' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  {t('revenue', 'Revenue & Income')}
                </span>
                <span className="font-mono text-sm font-bold text-emerald-600 dark:text-emerald-400">
                  {formatMoney(data.total_revenue)}
                </span>
              </div>
              <DataTable data={filteredRevenues} columns={columns} rowKey="id" />
            </div>
          )}

          {sectionFilter !== 'REVENUE' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                  {t('expense', 'Expenses')}
                </span>
                <span className="font-mono text-sm font-bold text-rose-600 dark:text-rose-400">
                  {formatMoney(data.total_expense)}
                </span>
              </div>
              <DataTable data={filteredExpenses} columns={columns} rowKey="id" />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
