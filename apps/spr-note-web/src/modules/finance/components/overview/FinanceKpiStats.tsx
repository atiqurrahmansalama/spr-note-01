import React, { useMemo } from 'react';
import MetricsGrid, { type MetricItem } from '@/components/ui/MetricsGrid';
import {
  BanknotesIcon,
  TrendingUpIcon,
  TrendingDownIcon,
  InvoiceIcon,
  WalletIcon,
  BuildingLibraryIcon,
} from '@/components/ui/Icons';
import { useFinanceTranslation } from '../../locales';
import { FinanceSkeleton } from '../FinanceSkeleton';
import type { FinanceKpis } from '../../types';

interface FinanceKpiStatsProps {
  kpis?: FinanceKpis | null;
  loading?: boolean;
}

const EMPTY_KPIS: FinanceKpis = {
  today_collection: 0,
  month_collection: 0,
  total_outstanding_dues: 0,
  month_expenses: 0,
  cash_bank_balance: 0,
  net_surplus: 0,
};

export const FinanceKpiStats: React.FC<FinanceKpiStatsProps> = ({ kpis, loading = false }) => {
  const { t, formatNumber } = useFinanceTranslation();
  const safeKpis = kpis ?? EMPTY_KPIS;

  const fmtAmount = (val: number) =>
    `৳ ${formatNumber(
      Number(val || 0).toLocaleString(undefined, {
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      })
    )}`;

  const items: MetricItem[] = useMemo(
    () => [
      {
        id: 'today_collection',
        label: t('todayCollection', "Today's Collection"),
        value: fmtAmount(safeKpis.today_collection),
        subLabel: t('collectFee', 'Collect Fee'),
        icon: BanknotesIcon,
        color: 'emerald',
      },
      {
        id: 'month_collection',
        label: t('monthCollection', "This Month's Inflow"),
        value: fmtAmount(safeKpis.month_collection),
        subLabel: t('revenue', 'Revenue & Income'),
        icon: TrendingUpIcon,
        color: 'indigo',
      },
      {
        id: 'outstanding_dues',
        label: t('outstandingDues', 'Outstanding Dues'),
        value: fmtAmount(safeKpis.total_outstanding_dues),
        subLabel: t('invoices', 'Invoices'),
        icon: InvoiceIcon,
        color: 'amber',
      },
      {
        id: 'month_expenses',
        label: t('monthlyExpenses', 'Monthly Expenses'),
        value: fmtAmount(safeKpis.month_expenses),
        subLabel: t('expense', 'Expenses'),
        icon: TrendingDownIcon,
        color: 'rose',
      },
      {
        id: 'cash_bank_balance',
        label: t('treasuryBalance', 'Cash & Bank Balance'),
        value: fmtAmount(safeKpis.cash_bank_balance),
        subLabel: t('fund', 'Fund'),
        icon: BuildingLibraryIcon,
        color: 'sky',
      },
      {
        id: 'net_surplus',
        label: t('netSurplus', 'Net Surplus / Deficit'),
        value: fmtAmount(safeKpis.net_surplus),
        subLabel: safeKpis.net_surplus >= 0 ? 'Surplus' : 'Deficit',
        icon: WalletIcon,
        color: safeKpis.net_surplus >= 0 ? 'emerald' : 'rose',
      },
    ],
    [safeKpis, t, formatNumber]
  );

  if (loading) {
    return <FinanceSkeleton />;
  }

  return (
    <div className="@container w-full">
      <MetricsGrid
        items={items}
        cols={6}
        className="grid-cols-1 @[480px]:grid-cols-2 @[780px]:grid-cols-3 @[1140px]:grid-cols-6 gap-3.5"
      />
    </div>
  );
};
