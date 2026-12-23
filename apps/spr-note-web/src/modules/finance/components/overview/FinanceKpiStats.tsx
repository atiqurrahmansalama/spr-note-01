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

  const items: MetricItem[] = useMemo(() => {
    const monthInflow = Number(safeKpis.month_collection || 0);
    const duesTotal = Number(safeKpis.total_outstanding_dues || 0);
    const totalReceivablePool = monthInflow + duesTotal;
    const collectionRate =
      totalReceivablePool > 0 ? Math.round((monthInflow / totalReceivablePool) * 100) : 100;
    const surplusVal = Number(safeKpis.net_surplus || 0);

    return [
      {
        id: 'today_collection',
        label: t('todayCollection', "Today's Income"),
        value: fmtAmount(safeKpis.today_collection),
        subLabel: t('allIncomeSub', 'Fees, Donations & Receipts'),
        badge: Number(safeKpis.today_collection || 0) > 0 ? t('activeToday', 'Active Counter') : undefined,
        icon: BanknotesIcon,
        color: 'emerald',
      },
      {
        id: 'month_collection',
        label: t('monthCollection', "This Month's Income"),
        value: fmtAmount(safeKpis.month_collection),
        subLabel: t('revenue', 'Revenue & Income'),
        badge: `${formatNumber(collectionRate)}% ${t('collectedLabel', 'Realized')}`,
        icon: TrendingUpIcon,
        color: 'indigo',
      },
      {
        id: 'outstanding_dues',
        label: t('outstandingDues', 'Outstanding Dues'),
        value: fmtAmount(safeKpis.total_outstanding_dues),
        subLabel: t('invoices', 'Invoices'),
        badge: duesTotal > 0 ? t('pendingRecovery', 'Pending Recovery') : t('allCleared', 'Cleared'),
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
        subLabel:
          surplusVal >= 0
            ? t('operatingSurplus', 'Operating Surplus')
            : t('operatingDeficit', 'Operating Deficit'),
        badge:
          surplusVal >= 0
            ? t('balancedPosition', 'Positive')
            : t('deficitPosition', 'Deficit'),
        icon: WalletIcon,
        color: surplusVal >= 0 ? 'emerald' : 'rose',
      },
    ];
  }, [safeKpis, t, formatNumber]);

  if (loading) {
    return <FinanceSkeleton />;
  }

  return (
    <div className="@container w-full">
      <MetricsGrid
        items={items}
        variant="kpi"
        cols={6}
        className="grid-cols-1 @[480px]:grid-cols-2 @[780px]:grid-cols-3 @[1180px]:grid-cols-6 gap-3.5"
      />
    </div>
  );
};
