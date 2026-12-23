import React, { useMemo, useState } from 'react';
import {
  TrendChart,
  formatCompactCount,
  type TrendDataPoint,
  type ChartSeriesConfig,
  type MetricType,
  type ChartViewMode,
  type AnalyticsKPI,
  type TrendFooterFieldConfig,
} from '@/components/analytics';
import type { SegmentedSwitchOption } from '@/components/ui/SegmentedSwitch';
import {
  TrendingUpIcon,
  TrendingDownIcon,
  BanknotesIcon,
  InvoiceIcon,
  ScaleIcon,
  BuildingLibraryIcon,
} from '@/components/ui/Icons';
import { useFinanceTranslation } from '../../locales';
import { useFinanceCurrency } from '../../hooks/useFinanceCurrency';
import type {
  MoneyReceipt,
  FinancialVoucher,
  StudentInvoice,
  InstitutionalFund,
  StaffPayslip,
  StaffPayrollRun,
} from '../../types';

export interface FinanceTrendsChartProps {
  receipts: MoneyReceipt[];
  vouchers: FinancialVoucher[];
  invoices?: StudentInvoice[];
  funds?: InstitutionalFund[];
  payslips?: StaffPayslip[];
  payrollRuns?: StaffPayrollRun[];
  showAllDates?: boolean;
  className?: string;
}

/**
 * Enterprise Financial Cashflow & Collection Trends Chart
 * Directly reuses the universal TrendChart engine (identical to Daily Recitation Progress)
 * to visualize chronological fee collections, payment expenses, and billed demand.
 */
export const FinanceTrendsChart: React.FC<FinanceTrendsChartProps> = ({
  receipts = [],
  vouchers = [],
  invoices = [],
  funds = [],
  payslips = [],
  payrollRuns = [],
  showAllDates = false,
  className = '',
}) => {
  const { t, formatNumber } = useFinanceTranslation();
  const { symbol } = useFinanceCurrency();
  const [activeMetric, setActiveMetric] = useState<MetricType>('combined');
  const [viewMode, setViewMode] = useState<ChartViewMode>('bars');
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const currentMetric: 'combined' | 'inflow' | 'expense' =
    activeMetric === 'expense'
      ? 'expense'
      : activeMetric === 'inflow'
      ? 'inflow'
      : 'combined';

  // Aggregate daily inflows (valid receipts + RV vouchers) vs expenses (PV vouchers)
  const { trendPoints, totalInflow, totalExpense, totalBilled, avgDailyInflow, peakDayInflow } =
    useMemo(() => {
      const bucketMap = new Map<
        string,
        {
          dateStr: string;
          inflow: number;
          expense: number;
          billed: number;
          receiptCount: number;
          voucherCount: number;
          methods: Set<string>;
          fundNames: Set<string>;
        }
      >();

      const ensureBucket = (dateRaw?: string) => {
        const cleanDate = String(dateRaw || '').slice(0, 10);
        if (!cleanDate) return null;
        if (!bucketMap.has(cleanDate)) {
          bucketMap.set(cleanDate, {
            dateStr: cleanDate,
            inflow: 0,
            expense: 0,
            billed: 0,
            receiptCount: 0,
            voucherCount: 0,
            methods: new Set<string>(),
            fundNames: new Set<string>(),
          });
        }
        return bucketMap.get(cleanDate)!;
      };

      receipts.forEach((rec) => {
        if (rec.status !== 'VALID') return;
        const b = ensureBucket(rec.payment_date);
        if (!b) return;
        b.inflow += Number(rec.amount_paid || 0);
        b.receiptCount += 1;
        if (rec.payment_method) b.methods.add(rec.payment_method);
      });

      const hasPayslips = payslips.length > 0;
      vouchers.forEach((v) => {
        if (v.status !== 'POSTED') return;
        // Skip batch payroll voucher when individual payslips are active to prevent double counting
        if (hasPayslips && String(v.reference_no || '').toUpperCase().startsWith('PAYROLL-')) {
          return;
        }
        const b = ensureBucket(v.date);
        if (!b) return;
        const amt = Number(v.total_amount || 0);
        b.voucherCount += 1;
        if (v.voucher_type === 'PV') {
          b.expense += amt;
        } else if (v.voucher_type === 'RV' && !v.reference_no?.startsWith('REC-')) {
          // Avoid double counting receipt-backed RV vouchers already summed above
          b.inflow += amt;
        }
        (v.entries || []).forEach((en) => {
          if (en.fund_name) b.fundNames.add(en.fund_name);
        });
      });

      invoices.forEach((inv) => {
        const b = ensureBucket(inv.issue_date);
        if (!b) return;
        b.billed += Number(inv.total_payable || 0);
      });

      // Include individual staff payslips when filtered by Staff / Payroll party
      if (payslips.length > 0) {
        const payrollDateMap = new Map<string, string>();
        payrollRuns.forEach((run) => {
          if (run.id && run.processed_date) {
            payrollDateMap.set(run.id, String(run.processed_date).slice(0, 10));
          }
        });
        // Avoid double-counting batch payroll voucher when individual payslips are provided
        payslips.forEach((slip) => {
          const slipDate =
            payrollDateMap.get(slip.payroll_run) || String(slip.created_at || '').slice(0, 10);
          const b = ensureBucket(slipDate);
          if (!b) return;
          b.expense += Number(slip.net_payable || 0);
          b.voucherCount += 1;
          if (slip.payment_method) b.methods.add(slip.payment_method);
        });
      }

      const allSortedDates = Array.from(bucketMap.keys()).sort();
      const sortedDates = showAllDates ? allSortedDates : allSortedDates.slice(-14);
      const points: TrendDataPoint[] = sortedDates.map((d) => {
        const item = bucketMap.get(d)!;
        const parsed = new Date(d);
        const dayName = Number.isNaN(parsed.getTime())
          ? ''
          : parsed.toLocaleDateString(undefined, { weekday: 'short' });
        const shortLabel = Number.isNaN(parsed.getTime())
          ? d
          : parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
        return {
          key: d,
          dateStr: d,
          label: shortLabel,
          dayName,
          values: {
            inflow: Math.round(item.inflow),
            expense: Math.round(item.expense),
            billed: Math.round(item.billed),
          },
          totalCount: item.receiptCount + item.voucherCount,
          entityNames: Array.from(item.methods),
          groupNames: Array.from(item.fundNames),
        };
      });

      const sumInflow = points.reduce((acc, p) => acc + (p.values?.inflow || 0), 0);
      const sumExpense = points.reduce((acc, p) => acc + (p.values?.expense || 0), 0);
      const sumBilled = points.reduce((acc, p) => acc + (p.values?.billed || 0), 0);
      const activeInflowDays = Math.max(
        1,
        points.filter((p) => (p.values?.inflow || 0) > 0).length
      );
      const peak = points.reduce((mx, p) => Math.max(mx, p.values?.inflow || 0), 0);

      return {
        trendPoints: points,
        totalInflow: sumInflow,
        totalExpense: sumExpense,
        totalBilled: sumBilled,
        avgDailyInflow: Math.round(sumInflow / activeInflowDays),
        peakDayInflow: peak,
      };
    }, [receipts, vouchers, invoices, payslips, payrollRuns, showAllDates]);

  const metricOptions: SegmentedSwitchOption[] = useMemo(
    () => [
      { value: 'combined', id: 'combined', label: t('allMetrics', 'All'), icon: TrendingUpIcon },
      { value: 'inflow', id: 'inflow', label: t('incomeShort', 'Income'), icon: BanknotesIcon },
      { value: 'expense', id: 'expense', label: t('expense', 'Expenses'), icon: TrendingDownIcon },
    ],
    [t]
  );

  const series: ChartSeriesConfig[] = useMemo(() => {
    const list: ChartSeriesConfig[] = [];
    if (currentMetric === 'combined' || currentMetric === 'inflow') {
      list.push({
        key: 'inflow',
        label: t('monthCollection', 'Collection & Inflow'),
        color: 'theme-bg-accent',
        strokeColor: 'var(--accent-main)',
        fillColor: 'var(--accent-main)',
        indicatorClass: 'theme-bg-accent',
        ringClass: 'ring-[var(--accent-main)]',
        circleBorderClass: 'border-[var(--accent-main)]',
        unit: '',
      });
    }
    if (currentMetric === 'combined' || currentMetric === 'expense') {
      list.push({
        key: 'expense',
        label: t('monthlyExpenses', 'Expenses'),
        color: 'bg-[var(--color-danger)]',
        strokeColor: 'var(--color-danger)',
        fillColor: 'var(--color-danger)',
        indicatorClass: 'bg-rose-500',
        ringClass: 'ring-[var(--color-danger)]',
        circleBorderClass: 'border-[var(--color-danger)]',
      });
    }
    if (currentMetric === 'combined') {
      list.push({
        key: 'billed',
        label: t('invoices', 'Billed Invoices'),
        color: 'bg-amber-500',
        strokeColor: '#f59e0b',
        fillColor: '#f59e0b',
        indicatorClass: 'bg-amber-500',
        ringClass: 'ring-amber-500',
        circleBorderClass: 'border-amber-500',
      });
    }
    return list;
  }, [currentMetric, t]);

  const kpiItems: AnalyticsKPI[] = useMemo(() => {
    const netDelta = totalInflow - totalExpense;
    if (currentMetric === 'expense') {
      return [
        {
          id: 'exp',
          label: t('monthlyExpenses', 'Period Expenses'),
          value: `${symbol} ${formatNumber(formatCompactCount(totalExpense))}`,
          variant: 'rose',
        },
        {
          id: 'vouchers',
          label: t('vouchers', 'Posted Vouchers'),
          value: formatNumber(vouchers.filter((v) => v.status === 'POSTED').length),
          variant: 'default',
        },
        {
          id: 'net',
          label: t('netSurplus', 'Net Cashflow'),
          value: `${symbol} ${formatNumber(formatCompactCount(netDelta))}`,
          variant: netDelta >= 0 ? 'accent' : 'rose',
        },
      ];
    }
    if (currentMetric === 'inflow') {
      return [
        {
          id: 'inf',
          label: t('monthCollection', 'Period Collection'),
          value: `${symbol} ${formatNumber(formatCompactCount(totalInflow))}`,
          variant: 'accent',
        },
        {
          id: 'avg',
          label: 'Daily Average',
          value: `${symbol} ${formatNumber(formatCompactCount(avgDailyInflow))}`,
          variant: 'indigo',
        },
        {
          id: 'peak',
          label: 'Peak Collection Day',
          value: `${symbol} ${formatNumber(formatCompactCount(peakDayInflow))}`,
          variant: 'default',
        },
      ];
    }
    return [
      {
        id: 'inf',
        label: t('monthCollection', 'Period Collection'),
        value: `${symbol} ${formatNumber(formatCompactCount(totalInflow))}`,
        variant: 'accent',
      },
      {
        id: 'exp',
        label: t('monthlyExpenses', 'Period Expenses'),
        value: `${symbol} ${formatNumber(formatCompactCount(totalExpense))}`,
        variant: 'rose',
      },
      {
        id: 'bil',
        label: t('invoices', 'Period Billed'),
        value: `${symbol} ${formatNumber(formatCompactCount(totalBilled))}`,
        variant: 'amber',
      },
      {
        id: 'net',
        label: t('netSurplus', 'Net Cashflow'),
        value: `${symbol} ${formatNumber(formatCompactCount(netDelta))}`,
        variant: netDelta >= 0 ? 'accent' : 'rose',
      },
    ];
  }, [
    currentMetric,
    totalInflow,
    totalExpense,
    totalBilled,
    avgDailyInflow,
    peakDayInflow,
    vouchers,
    t,
    formatNumber,
    symbol,
  ]);

  const activePoint = hoveredIndex !== null ? trendPoints[hoveredIndex] : null;
  const allMethods = useMemo(
    () => Array.from(new Set(receipts.map((r) => r.payment_method).filter(Boolean))),
    [receipts]
  );
  const allFundNames = useMemo(
    () => Array.from(new Set(funds.map((f) => f.name).filter(Boolean))),
    [funds]
  );

  const footerFields: TrendFooterFieldConfig[] = useMemo(
    () => [
      {
        id: 'receipts',
        icon: BanknotesIcon,
        label: t('receipts', 'Receipts'),
        items: activePoint?.entityNames?.length ? activePoint.entityNames : allMethods,
        emptyText: `${formatNumber(receipts.filter((r) => r.status === 'VALID').length)} Valid Receipts`,
        totalSuffix: 'Channels',
      },
      {
        id: 'funds',
        icon: BuildingLibraryIcon,
        label: t('fundAllocation', 'Funds'),
        items: activePoint?.groupNames?.length ? activePoint.groupNames : allFundNames,
        emptyText: 'General Treasury',
        totalSuffix: 'Active Funds',
      },
      {
        id: 'vouchers',
        icon: ScaleIcon,
        label: t('vouchers', 'Vouchers'),
        items: [`${formatNumber(vouchers.filter((v) => v.status === 'POSTED').length)} Posted`],
        emptyText: 'General Ledger',
        totalSuffix: 'Total Vouchers',
      },
      {
        id: 'invoices',
        icon: InvoiceIcon,
        label: t('invoices', 'Invoices'),
        items: [`${formatNumber(invoices.length)} Invoices`],
        emptyText: 'No invoices',
        totalSuffix: 'Billing Records',
      },
    ],
    [activePoint, allMethods, allFundNames, receipts, vouchers, invoices.length, t, formatNumber]
  );

  // Map TrendSummaryCards borderVar cleanly for TrendChart component
  const mappedTrendKpis = useMemo(
    () =>
      kpiItems.map((k) => ({
        label: k.label,
        value: k.value,
        borderVar:
          k.variant === 'rose'
            ? 'var(--color-danger)'
            : k.variant === 'amber'
            ? 'var(--color-warning, #f59e0b)'
            : k.variant === 'indigo'
            ? '#6366f1'
            : 'var(--accent-main)',
      })),
    [kpiItems]
  );

  return (
    <TrendChart
      title={t('financialTrendsTitle', 'Cashflow & Collection Trends')}
      emptyMessage={t(
        'noRecordsFound',
        'Collect fees or post vouchers to populate the financial trend chart.'
      )}
      emptyIcon={BanknotesIcon}
      dataPoints={trendPoints}
      series={series}
      activeMetric={currentMetric}
      onMetricChange={setActiveMetric}
      metricOptions={metricOptions}
      viewMode={viewMode}
      onViewModeChange={setViewMode}
      hoveredIndex={hoveredIndex}
      onHoverIndexChange={setHoveredIndex}
      kpiItems={mappedTrendKpis as any}
      footerFields={footerFields as any}
      exportFilename="finance_cashflow_trends"
      exportTitle={t('financialTrendsTitle', 'Cashflow & Collection Trends')}
      className={className}
    />
  );
};

export default FinanceTrendsChart;
