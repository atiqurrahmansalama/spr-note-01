import React, { useEffect, useMemo } from 'react';
import MetricsGrid, { type MetricItem } from '@/components/ui/MetricsGrid';
import DataTable, { type Column } from '@/components/ui/DataTable';
import CustomButton from '@/components/ui/CustomButton';
import EmptyState from '@/components/ui/EmptyState';
import {
  TrendingUpIcon,
  TrendingDownIcon,
  WalletIcon,
  RefreshIcon,
  PrinterIcon,
  DownloadIcon,
} from '@/components/ui/Icons';
import { useFinanceTranslation } from '../../locales';
import { FinanceSkeleton } from '../FinanceSkeleton';
import type { IncomeExpenseReportData, IncomeExpenseLineItem } from '../../types';

interface IncomeExpenseReportProps {
  data: IncomeExpenseReportData | null;
  loading?: boolean;
  onFetch: () => void;
}

export const IncomeExpenseReport: React.FC<IncomeExpenseReportProps> = ({
  data,
  loading = false,
  onFetch,
}) => {
  const { t, formatNumber } = useFinanceTranslation();

  useEffect(() => {
    onFetch();
  }, [onFetch]);

  const metrics: MetricItem[] = useMemo(() => {
    if (!data) return [];
    return [
      {
        id: 'rev_total',
        label: t('totalRevenue', 'Total Revenue'),
        value: `৳ ${formatNumber(data.total_revenue)}`,
        icon: TrendingUpIcon,
        color: 'emerald',
      },
      {
        id: 'exp_total',
        label: t('totalExpense', 'Total Expenses'),
        value: `৳ ${formatNumber(data.total_expense)}`,
        icon: TrendingDownIcon,
        color: 'rose',
      },
      {
        id: 'net_surplus',
        label: t('netSurplus', 'Net Surplus / Deficit'),
        value: `৳ ${formatNumber(data.net_surplus)}`,
        subLabel: data.net_surplus >= 0 ? 'Operating Surplus' : 'Operating Deficit',
        icon: WalletIcon,
        color: data.net_surplus >= 0 ? 'emerald' : 'rose',
      },
    ];
  }, [data, t, formatNumber]);

  const handleExportCsv = () => {
    if (!data) return;
    const rows = [
      ['Type', 'Code', 'Account', 'Amount'],
      ...data.revenues.map((r) => ['REVENUE', r.code, `"${r.name}"`, r.amount]),
      ...data.expenses.map((ex) => ['EXPENSE', ex.code, `"${ex.name}"`, ex.amount]),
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
            ৳ {formatNumber(item.amount)}
          </span>
        ),
      },
    ],
    [t, formatNumber]
  );

  return (
    <div className="@container space-y-5">
      <div className="rounded-3xl border-0 theme-bg-surface shadow-xs p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-2xl theme-bg-emerald-soft text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <TrendingUpIcon className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold theme-text-primary">
              {t('profitLoss', 'Income & Expense Statement')}
            </h3>
            <p className="text-xs theme-text-secondary">
              Operating revenues against institutional expenses
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <CustomButton size="sm" variant="sub" icon={RefreshIcon} onClick={onFetch}>
            {t('refreshData', 'Refresh')}
          </CustomButton>
          <CustomButton
            size="sm"
            variant="sub"
            icon={DownloadIcon}
            disabled={!data}
            onClick={handleExportCsv}
          >
            Export CSV
          </CustomButton>
          <CustomButton size="sm" variant="sub" icon={PrinterIcon} onClick={() => window.print()}>
            {t('printReceipt', 'Print')}
          </CustomButton>
        </div>
      </div>

      {loading || !data ? (
        <FinanceSkeleton compact />
      ) : data.revenues.length === 0 && data.expenses.length === 0 ? (
        <EmptyState
          icon={TrendingUpIcon}
          title={t('noRecordsFound', 'No revenue or expense activity yet')}
          description="Income and expense statement populates automatically from posted vouchers and fee receipts."
        />
      ) : (
        <>
          <MetricsGrid
            items={metrics}
            cols={3}
            className="grid-cols-1 @[520px]:grid-cols-3 gap-3.5"
          />

          <div className="grid grid-cols-1 @[820px]:grid-cols-2 gap-5">
            <div className="rounded-3xl theme-bg-surface border-0 shadow-xs p-4 space-y-3">
              <div className="flex items-center justify-between px-2">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  {t('revenue', 'Revenue & Income')}
                </span>
                <span className="font-mono text-sm font-bold text-emerald-600 dark:text-emerald-400">
                  ৳ {formatNumber(data.total_revenue)}
                </span>
              </div>
              <DataTable data={data.revenues} columns={columns} rowKey="id" />
            </div>

            <div className="rounded-3xl theme-bg-surface border-0 shadow-xs p-4 space-y-3">
              <div className="flex items-center justify-between px-2">
                <span className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                  {t('expense', 'Expenses')}
                </span>
                <span className="font-mono text-sm font-bold text-rose-600 dark:text-rose-400">
                  ৳ {formatNumber(data.total_expense)}
                </span>
              </div>
              <DataTable data={data.expenses} columns={columns} rowKey="id" />
            </div>
          </div>
        </>
      )}
    </div>
  );
};
