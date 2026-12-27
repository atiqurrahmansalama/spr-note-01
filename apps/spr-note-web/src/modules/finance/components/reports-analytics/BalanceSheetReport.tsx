import React, { useEffect, useState, useMemo } from 'react';
import FilterBox from '@/components/ui/FilterBox';
import MetricsGrid, { type MetricItem } from '@/components/ui/MetricsGrid';
import DataTable, { type Column } from '@/components/ui/DataTable';
import ReusableCalendar from '@/components/common/ReusableCalendar';
import CustomButton from '@/components/ui/CustomButton';
import EmptyState from '@/components/ui/EmptyState';
import {
  ScaleIcon,
  CheckCircleIcon,
  AlertTriangleIcon,
  DownloadIcon,
  BuildingLibraryIcon,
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
import type { BalanceSheetReportData, IncomeExpenseLineItem } from '../../types';

interface BalanceSheetReportProps {
  data: BalanceSheetReportData | null;
  loading?: boolean;
  onFetch: (params?: Record<string, unknown>) => void;
}

export const BalanceSheetReport: React.FC<BalanceSheetReportProps> = ({
  data,
  loading = false,
  onFetch,
}) => {
  const { t } = useFinanceTranslation();
  const { formatMoney } = useFinanceCurrency();
  const [asOfDate, setAsOfDate] = useState<string>('');

  useEffect(() => {
    onFetch(asOfDate ? { as_of_date: asOfDate } : {});
  }, [onFetch, asOfDate]);

  const metrics: MetricItem[] = useMemo(() => {
    if (!data) return [];
    const variance = Math.abs(
      Number(data.total_assets || 0) - Number(data.total_liabilities_and_equity || 0)
    );
    return [
      {
        id: 'assets',
        label: t('assets', 'Total Assets'),
        value: formatMoney(data.total_assets),
        icon: BuildingLibraryIcon,
        color: 'indigo',
      },
      {
        id: 'liabilities',
        label: t('liabilities', 'Total Liabilities'),
        value: formatMoney(data.total_liabilities),
        icon: ScaleIcon,
        color: 'amber',
      },
      {
        id: 'equity',
        label: t('equity', 'Equity & Funds'),
        value: formatMoney(data.total_equity),
        subLabel: `${t('retainedSurplusLabel', 'Retained Surplus')}: ${formatMoney(data.retained_surplus)}`,
        icon: ScaleIcon,
        color: 'purple',
      },
      {
        id: 'bs_status',
        label: t('status', 'Balance Verification'),
        value: data.is_balanced
          ? t('balanced', 'Books Balanced')
          : formatMoney(variance),
        icon: data.is_balanced ? CheckCircleIcon : AlertTriangleIcon,
        color: data.is_balanced ? 'emerald' : 'rose',
      },
    ];
  }, [data, t, formatMoney]);

  const makeColumns = (title: string): Column<IncomeExpenseLineItem>[] => [
    {
      key: 'code',
      header: t('feeHeadCode', 'Code'),
      render: (item) => <span className="font-mono text-xs theme-text-secondary">{item.code}</span>,
    },
    {
      key: 'name',
      header: title,
      render: (item) => <span className="font-semibold theme-text-primary">{item.name}</span>,
    },
    {
      key: 'amount',
      header: t('amount', 'Balance'),
      align: 'right',
      render: (item) => (
        <span className="font-mono font-bold theme-text-primary">
          {formatMoney(item.amount, { decimals: 2 })}
        </span>
      ),
    },
  ];

  const handleExportCsv = () => {
    if (!data) return;
    const rows = [
      ['Section', 'Code', 'Account', 'Balance'],
      ...data.assets.map((a) => ['ASSET', a.code, a.name, String(a.amount)]),
      ...data.liabilities.map((l) => ['LIABILITY', l.code, l.name, String(l.amount)]),
      ...data.equity.map((e) => ['EQUITY', e.code, e.name, String(e.amount)]),
      ['RETAINED_SURPLUS', '-', 'Current Period Surplus / Deficit', String(data.retained_surplus)],
    ];
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `balance_sheet_${data.as_of_date || 'current'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="@container space-y-4">
      <FilterBox
        collapsible
        defaultExpanded={false}
        primaryRow={
          <div className="max-w-xs">
            <ReusableCalendar
              label={t('asOfDateLabel', 'As Of Date')}
              selectedDate={asOfDate}
              onSelectDate={(val: string) => setAsOfDate(val || '')}
              clearable
              placeholder={t('selectDatePlaceholder', 'Select date')}
            />
          </div>
        }
        hasActiveFilters={Boolean(asOfDate)}
        onResetFilters={() => setAsOfDate('')}
        onRefresh={() => onFetch(asOfDate ? { as_of_date: asOfDate } : {})}
        isRefreshing={loading}
        footerActions={
          <div className="flex flex-wrap items-center gap-2">
            <CustomButton size="xs" variant="sub" icon={DownloadIcon} onClick={handleExportCsv}>
              {t('exportCsv', 'Export CSV')}
            </CustomButton>
            <DocLabPrintButton
              scopeId={FINANCE_LEDGER_REPORT_SCOPE_ID}
              size="xs"
              variant="sub"
              label={t('printReceipt', 'Print')}
              title={t('balanceSheet', 'Balance Sheet')}
              disabled={!data}
              records={
                data
                  ? [
                      buildFinanceReportDocLabRecord({
                        title: t('balanceSheet', 'Balance Sheet'),
                        period: data.as_of_date || 'Current',
                        summaryItems: [
                          { label: t('assets', 'Assets'), value: formatMoney(data.total_assets) },
                          { label: t('liabilities', 'Liabilities'), value: formatMoney(data.total_liabilities) },
                          { label: t('equity', 'Equity'), value: formatMoney(data.total_equity) },
                        ],
                        headers: ['Section', 'Code', 'Account', 'Balance'],
                        rows: [
                          ...data.assets.map((a) => ['ASSET', a.code, a.name, formatMoney(a.amount, { decimals: 2 })]),
                          ...data.liabilities.map((l) => ['LIABILITY', l.code, l.name, formatMoney(l.amount, { decimals: 2 })]),
                          ...data.equity.map((e) => ['EQUITY', e.code, e.name, formatMoney(e.amount, { decimals: 2 })]),
                          ['SURPLUS', '-', 'Retained Surplus / Deficit', formatMoney(data.retained_surplus, { decimals: 2 })],
                        ],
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
          icon={ScaleIcon}
          title={t('noRecordsFound', 'No Balance Sheet data available')}
          description={t(
            'balanceSheetEmptyDesc',
            'Post financial vouchers to compute institutional Assets, Liabilities, and Equity.'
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

          <div className="grid grid-cols-1 @[880px]:grid-cols-2 gap-4">
            <div className="p-4 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold theme-text-primary">{t('assets', 'Assets')}</h3>
                <span className="text-xs font-mono font-bold theme-accent">
                  {formatMoney(data.total_assets, { decimals: 2 })}
                </span>
              </div>
              {data.assets.length === 0 ? (
                <EmptyState icon={BuildingLibraryIcon} title={t('noAssetAccounts', 'No asset accounts')} description="" />
              ) : (
                <DataTable data={data.assets} columns={makeColumns(t('assets', 'Asset Account'))} rowKey="id" />
              )}
            </div>

            <div className="space-y-4">
              <div className="p-4 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold theme-text-primary">{t('liabilities', 'Liabilities')}</h3>
                  <span className="text-xs font-mono font-bold text-amber-600 dark:text-amber-400">
                    {formatMoney(data.total_liabilities, { decimals: 2 })}
                  </span>
                </div>
                <DataTable
                  data={data.liabilities}
                  columns={makeColumns(t('liabilities', 'Liability Account'))}
                  rowKey="id"
                />
              </div>

              <div className="p-4 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold theme-text-primary">{t('equity', 'Equity & Funds')}</h3>
                  <span className="text-xs font-mono font-bold text-purple-600 dark:text-purple-400">
                    {formatMoney(data.total_equity, { decimals: 2 })}
                  </span>
                </div>
                <DataTable
                  data={[
                    ...data.equity,
                    {
                      id: 'retained-surplus',
                      code: '3999',
                      name: t('retainedSurplusLabel', 'Current Period Retained Surplus'),
                      amount: data.retained_surplus,
                    },
                  ]}
                  columns={makeColumns(t('equity', 'Equity Account'))}
                  rowKey="id"
                />
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
