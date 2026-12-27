import React, { useEffect, useState, useMemo } from 'react';
import FilterBox from '@/components/ui/FilterBox';
import MetricsGrid, { type MetricItem } from '@/components/ui/MetricsGrid';
import DataTable, { type Column } from '@/components/ui/DataTable';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomButton from '@/components/ui/CustomButton';
import DateRangePicker from '@/components/selectors/DateRangePicker';
import EmptyState from '@/components/ui/EmptyState';
import {
  ScaleIcon,
  DownloadIcon,
  CheckCircleIcon,
  AlertTriangleIcon,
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
import type { TrialBalanceReportData, TrialBalanceItem } from '../../types';

interface TrialBalanceReportProps {
  data: TrialBalanceReportData | null;
  loading?: boolean;
  onFetch: (params?: Record<string, unknown>) => void;
}

export const TrialBalanceReport: React.FC<TrialBalanceReportProps> = ({
  data,
  loading = false,
  onFetch,
}) => {
  const { t } = useFinanceTranslation();
  const { formatMoney } = useFinanceCurrency();
  const [categoryFilter, setCategoryFilter] = useState('ALL');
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

  const filteredAccounts = useMemo(() => {
    const rows = data?.accounts || [];
    return rows.filter(
      (acc) => categoryFilter === 'ALL' || acc.category === categoryFilter
    );
  }, [data, categoryFilter]);

  const summaryItems: MetricItem[] = useMemo(() => {
    if (!data) return [];
    const variance = Math.abs(Number(data.total_debit || 0) - Number(data.total_credit || 0));
    return [
      {
        id: 'total_dr',
        label: t('debit', 'Total Debit (Dr)'),
        value: formatMoney(data.total_debit),
        icon: ScaleIcon,
        color: 'indigo',
      },
      {
        id: 'total_cr',
        label: t('credit', 'Total Credit (Cr)'),
        value: formatMoney(data.total_credit),
        icon: ScaleIcon,
        color: 'purple',
      },
      {
        id: 'balance_status',
        label: t('status', 'Verification'),
        value: data.is_balanced
          ? t('balanced', 'Books Balanced')
          : formatMoney(variance),
        subLabel: data.is_balanced
          ? t('doubleEntryValidated', 'Double-Entry Validated')
          : t('unbalanced', 'Variance Detected'),
        icon: data.is_balanced ? CheckCircleIcon : AlertTriangleIcon,
        color: data.is_balanced ? 'emerald' : 'rose',
      },
    ];
  }, [data, t, formatMoney]);

  const handleExportCsv = () => {
    if (!filteredAccounts.length) return;
    const header = ['Code', 'Account Head', 'Category', 'Debit', 'Credit'];
    const lines = [
      header.join(','),
      ...filteredAccounts.map((acc) =>
        [
          `"${acc.code}"`,
          `"${acc.name.replace(/"/g, '""')}"`,
          `"${acc.category}"`,
          acc.debit,
          acc.credit,
        ].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `trial-balance-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const columns: Column<TrialBalanceItem>[] = useMemo(
    () => [
      {
        key: 'code',
        header: t('feeHeadCode', 'Code'),
        render: (acc) => <span className="font-mono font-bold theme-accent">{acc.code}</span>,
      },
      {
        key: 'name',
        header: t('chartOfAccounts', 'Account Head'),
        render: (acc) => <span className="font-semibold theme-text-primary">{acc.name}</span>,
      },
      {
        key: 'category',
        header: t('voucherType', 'Category'),
        render: (acc) => (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium theme-bg-app theme-text-secondary">
            {acc.category}
          </span>
        ),
      },
      {
        key: 'debit',
        header: t('debit', 'Debit (Dr)'),
        align: 'right',
        render: (acc) => (
          <span className="font-mono font-semibold theme-text-primary">
            {acc.debit > 0 ? formatMoney(acc.debit) : '—'}
          </span>
        ),
      },
      {
        key: 'credit',
        header: t('credit', 'Credit (Cr)'),
        align: 'right',
        render: (acc) => (
          <span className="font-mono font-semibold theme-text-primary">
            {acc.credit > 0 ? formatMoney(acc.credit) : '—'}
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
          items={summaryItems}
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
              label={t('voucherType', 'Category')}
              value={categoryFilter}
              onChange={(val: string) => setCategoryFilter(val || 'ALL')}
              options={[
                { value: 'ALL', label: t('allStatuses', 'All Categories') },
                { value: 'ASSET', label: t('assets', 'Assets') },
                { value: 'LIABILITY', label: t('liabilities', 'Liabilities') },
                { value: 'EQUITY', label: t('equity', 'Equity & Funds') },
                { value: 'REVENUE', label: t('revenue', 'Revenue & Income') },
                { value: 'EXPENSE', label: t('expense', 'Expenses') },
              ]}
              size="sm"
            />
          </div>
        }
        hasActiveFilters={Boolean(categoryFilter !== 'ALL' || startDate || endDate)}
        onResetFilters={() => {
          setCategoryFilter('ALL');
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
              disabled={!filteredAccounts.length}
              onClick={handleExportCsv}
            >
              {t('exportCsv', 'Export CSV')}
            </CustomButton>
            <DocLabPrintButton
              scopeId={FINANCE_LEDGER_REPORT_SCOPE_ID}
              size="sm"
              variant="sub"
              label={t('printReceipt', 'Print')}
              title={t('trialBalance', 'Trial Balance')}
              disabled={!filteredAccounts.length}
              records={
                filteredAccounts.length
                  ? [
                      buildFinanceReportDocLabRecord({
                        title: t('trialBalance', 'Trial Balance'),
                        period: `${startDate || 'All'} to ${endDate || 'Current'}`,
                        headers: ['Code', 'Account Head', 'Category', 'Debit', 'Credit'],
                        rows: filteredAccounts.map((acc) => [
                          acc.code,
                          acc.name,
                          acc.category,
                          acc.debit > 0 ? formatMoney(acc.debit) : '—',
                          acc.credit > 0 ? formatMoney(acc.credit) : '—',
                        ]),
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
      ) : filteredAccounts.length === 0 ? (
        <EmptyState
          icon={ScaleIcon}
          title={t('noRecordsFound', 'No active accounts found')}
          description={t(
            'trialBalanceEmptyDesc',
            'Post transactions or configure chart of accounts to view Trial Balance.'
          )}
        />
      ) : (
        <DataTable data={filteredAccounts} columns={columns} rowKey="id" />
      )}
    </div>
  );
};
