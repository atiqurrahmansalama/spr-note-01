import React, { useEffect, useState, useMemo } from 'react';
import FilterBox from '@/components/ui/FilterBox';
import MetricsGrid, { type MetricItem } from '@/components/ui/MetricsGrid';
import DataTable, { type Column } from '@/components/ui/DataTable';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomButton from '@/components/ui/CustomButton';
import DateRangePicker from '@/components/selectors/DateRangePicker';
import EmptyState from '@/components/ui/EmptyState';
import {
  ScaleIcon,
  SearchIcon,
  DownloadIcon,
  InvoiceIcon,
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
import type { DayBookReportData, DayBookEntryItem } from '../../types';

interface DayBookReportProps {
  data: DayBookReportData | null;
  loading?: boolean;
  onFetch: (params?: Record<string, unknown>) => void;
}

export const DayBookReport: React.FC<DayBookReportProps> = ({
  data,
  loading = false,
  onFetch,
}) => {
  const { t, formatNumber } = useFinanceTranslation();
  const { formatMoney } = useFinanceCurrency();
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [voucherType, setVoucherType] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const buildParams = () => {
    const params: Record<string, unknown> = {};
    if (startDate) params.start_date = startDate;
    if (endDate) params.end_date = endDate;
    if (voucherType !== 'ALL') params.voucher_type = voucherType;
    return params;
  };

  useEffect(() => {
    onFetch(buildParams());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onFetch, startDate, endDate, voucherType]);

  const filteredEntries = useMemo(() => {
    const rows = data?.entries || [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.voucher_number.toLowerCase().includes(q) ||
        (r.reference_no || '').toLowerCase().includes(q) ||
        (r.narration || '').toLowerCase().includes(q) ||
        (r.debit_accounts || '').toLowerCase().includes(q) ||
        (r.credit_accounts || '').toLowerCase().includes(q)
    );
  }, [data, searchQuery]);

  const metrics: MetricItem[] = useMemo(() => {
    if (!data) return [];
    return [
      {
        id: 'count',
        label: t('vouchers', 'Journal Entries'),
        value: formatNumber(data.count),
        icon: InvoiceIcon,
        color: 'sky',
      },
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
    ];
  }, [data, t, formatNumber, formatMoney]);

  const columns: Column<DayBookEntryItem>[] = useMemo(
    () => [
      {
        key: 'date',
        header: t('voucherDate', 'Date'),
        render: (r) => <span className="font-mono text-xs theme-text-secondary">{r.date}</span>,
      },
      {
        key: 'voucher_number',
        header: t('voucherNumber', 'Voucher #'),
        render: (r) => (
          <div>
            <span className="font-mono font-bold theme-accent block">{r.voucher_number}</span>
            <span className="text-[10px] theme-text-secondary">{r.voucher_type} • {r.status}</span>
          </div>
        ),
      },
      {
        key: 'accounts',
        header: t('accountLabel', 'Debit / Credit Accounts'),
        render: (r) => (
          <div className="space-y-0.5 text-xs">
            <div className="theme-text-primary"><span className="font-semibold text-indigo-600 dark:text-indigo-400">Dr:</span> {r.debit_accounts}</div>
            <div className="theme-text-secondary"><span className="font-semibold text-purple-600 dark:text-purple-400">Cr:</span> {r.credit_accounts}</div>
          </div>
        ),
      },
      {
        key: 'narration',
        header: t('narration', 'Narration'),
        render: (r) => <span className="text-xs theme-text-secondary">{r.narration || '—'}</span>,
      },
      {
        key: 'amount',
        header: t('amount', 'Amount'),
        align: 'right',
        render: (r) => (
          <span className="font-mono font-bold theme-text-primary">
            {formatMoney(r.amount, { decimals: 2 })}
          </span>
        ),
      },
    ],
    [t, formatMoney]
  );

  const handleExportCsv = () => {
    const rows = [
      ['Date', 'Voucher #', 'Type', 'Status', 'Debit Accounts', 'Credit Accounts', 'Narration', 'Amount'],
      ...filteredEntries.map((r) => [
        r.date,
        r.voucher_number,
        r.voucher_type,
        r.status,
        r.debit_accounts,
        r.credit_accounts,
        r.narration,
        String(r.amount),
      ]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `day_book_${startDate || 'all'}_${endDate || 'all'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="@container space-y-4">
      <FilterBox
        collapsible
        defaultExpanded={false}
        primaryRow={
          <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[880px]:grid-cols-3 gap-3 items-end">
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
              label={t('voucherType', 'Voucher Type')}
              value={voucherType}
              onChange={(val: string) => setVoucherType(val || 'ALL')}
              options={[
                { value: 'ALL', label: t('allTypes', 'All Types') },
                { value: 'RV', label: t('receiptVoucherShort', 'Receipt (RV)') },
                { value: 'PV', label: t('paymentVoucherShort', 'Payment (PV)') },
                { value: 'JV', label: t('journalShort', 'Journal (JV)') },
                { value: 'CV', label: t('contraShort', 'Contra (CV)') },
              ]}
              size="sm"
            />
            <CustomInput
              label={t('searchLabel', 'Search')}
              icon={SearchIcon}
              value={searchQuery}
              onChange={(val: string) => setSearchQuery(String(val ?? ''))}
              placeholder={t('searchVoucherPlaceholder', 'Search voucher # or account...')}
              size="sm"
            />
          </div>
        }
        hasActiveFilters={Boolean(startDate || endDate || voucherType !== 'ALL' || searchQuery)}
        onResetFilters={() => {
          setStartDate('');
          setEndDate('');
          setVoucherType('ALL');
          setSearchQuery('');
        }}
        onRefresh={() => onFetch(buildParams())}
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
              title={t('dayBook', 'Day Book')}
              disabled={!filteredEntries.length}
              records={
                filteredEntries.length
                  ? [
                      buildFinanceReportDocLabRecord({
                        title: t('dayBook', 'Day Book'),
                        period: `${startDate || 'All'} to ${endDate || 'Current'}`,
                        headers: ['Date', 'Voucher #', 'Type', 'Debit', 'Credit', 'Amount'],
                        rows: filteredEntries.map((r) => [
                          r.date,
                          r.voucher_number,
                          r.voucher_type,
                          r.debit_accounts,
                          r.credit_accounts,
                          formatMoney(r.amount, { decimals: 2 }),
                        ]),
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
      ) : (
        <>
          <MetricsGrid
            items={metrics}
            variant="kpi"
            cols={3}
            className="grid-cols-1 @[520px]:grid-cols-3 gap-3.5"
          />
          {filteredEntries.length === 0 ? (
            <EmptyState
              icon={ScaleIcon}
              title={t('noRecordsFound', 'No journal entries in selected range')}
              description={t('dayBookEmptyDesc', 'Adjust your date range or post a voucher.')}
            />
          ) : (
            <DataTable data={filteredEntries} columns={columns} rowKey="id" />
          )}
        </>
      )}
    </div>
  );
};
