import React, { useMemo, useState } from 'react';
import {
  DimensionBreakdownPanel,
  formatCompactCount,
  type DimensionBreakdownItem,
} from '@/components/analytics';
import SegmentedSwitch from '@/components/ui/SegmentedSwitch';
import { useFinanceTranslation } from '../../locales';
import type { MoneyReceipt, InstitutionalFund } from '../../types';

export interface FinanceDistributionBreakdownProps {
  receipts: MoneyReceipt[];
  funds: InstitutionalFund[];
  className?: string;
}

const METHOD_LABELS: Record<string, string> = {
  CASH: 'Cash Counter',
  BANK: 'Bank Transfer',
  BKASH: 'bKash Merchant',
  NAGAD: 'Nagad Pay',
  ROCKET: 'Rocket Mobile',
  UPAY: 'Upay Wallet',
  CARD: 'POS Card / Debit',
  CHEQUE: 'Bank Cheque',
  ONLINE: 'Online Gateway',
};

/**
 * Finance Overview Channel & Fund Distribution Card.
 * Directly reuses the shared DimensionBreakdownPanel engine (matching ProgressSessionBreakdown).
 */
export const FinanceDistributionBreakdown: React.FC<FinanceDistributionBreakdownProps> = ({
  receipts = [],
  funds = [],
  className = '',
}) => {
  const { t, formatNumber } = useFinanceTranslation();
  const [dimension, setDimension] = useState<'channels' | 'funds'>('channels');

  const { items, insightText } = useMemo(() => {
    if (dimension === 'funds') {
      const validFunds = funds.filter((f) => Number(f.current_balance || 0) > 0 || funds.length > 0);
      const totalFunds = validFunds.reduce(
        (acc, f) => acc + Math.max(0, Number(f.current_balance || 0)),
        0
      );
      const mapped: DimensionBreakdownItem[] = validFunds
        .map((f) => {
          const bal = Math.max(0, Number(f.current_balance || 0));
          return {
            id: f.id,
            label: f.name,
            primaryValue: bal,
            percentOfTotal: totalFunds > 0 ? Math.round((bal / totalFunds) * 100) : 0,
            subLabel: f.fund_code,
          };
        })
        .sort((a, b) => Number(b.primaryValue || 0) - Number(a.primaryValue || 0));

      const leader = mapped[0];
      const text =
        mapped.length > 0 && totalFunds > 0
          ? `${leader.label} currently holds ${formatNumber(leader.percentOfTotal)}% of active treasury reserves across ${formatNumber(mapped.length)} segregated funds.`
          : 'Create or allocate vouchers across funds to track reserve distribution.';

      return { items: mapped, insightText: text };
    }

    // Channel distribution from VALID money receipts
    const channelMap = new Map<string, { amount: number; count: number }>();
    receipts.forEach((rec) => {
      if (rec.status !== 'VALID') return;
      const key = String(rec.payment_method || 'CASH').toUpperCase();
      const prev = channelMap.get(key) || { amount: 0, count: 0 };
      prev.amount += Number(rec.amount_paid || 0);
      prev.count += 1;
      channelMap.set(key, prev);
    });

    const totalChannelAmt = Array.from(channelMap.values()).reduce((acc, v) => acc + v.amount, 0);
    const mapped: DimensionBreakdownItem[] = Array.from(channelMap.entries())
      .map(([method, stats]) => ({
        id: method,
        label: METHOD_LABELS[method] || method,
        primaryValue: stats.amount,
        totalCount: stats.count,
        percentOfTotal: totalChannelAmt > 0 ? Math.round((stats.amount / totalChannelAmt) * 100) : 0,
      }))
      .sort((a, b) => Number(b.primaryValue || 0) - Number(a.primaryValue || 0));

    const leader = mapped[0];
    const totalReceiptsCount = Array.from(channelMap.values()).reduce((acc, v) => acc + v.count, 0);
    const text =
      mapped.length > 0 && totalChannelAmt > 0
        ? `${leader.label} leads fee collections with ${formatNumber(leader.percentOfTotal)}% share across ${formatNumber(totalReceiptsCount)} verified receipts.`
        : 'Collect fee receipts via POS Cash Desk to visualize payment channel share.';

    return { items: mapped, insightText: text };
  }, [dimension, receipts, funds, formatNumber]);

  return (
    <DimensionBreakdownPanel
      items={items}
      title={t('distributionTitle', 'Collection Distribution')}
      headerRight={
        <SegmentedSwitch
          size="xs"
          value={dimension}
          onChange={(v: string) => setDimension((v === 'funds' ? 'funds' : 'channels'))}
          options={[
            { value: 'channels', label: t('channelsLabel', 'Channels') },
            { value: 'funds', label: t('fundsLabel', 'Funds') },
          ]}
        />
      }
      insightTitle={t('financialInsights', 'Financial Insights')}
      insightText={insightText}
      listTitle={
        dimension === 'funds'
          ? t('volumeByFund', 'Treasury by Fund')
          : t('volumeByChannel', 'Collection by Channel')
      }
      emptyMessage={t('noRecordsFound', 'No activity recorded yet')}
      topLabel={dimension === 'funds' ? t('topFund', 'Top Fund:') : t('topChannel', 'Top Channel:')}
      totalLabel={t('totalLabel', 'Total:')}
      formatItemValue={(val) => `৳ ${formatNumber(formatCompactCount(val))}`}
      formatTotalValue={(total) => `৳ ${formatNumber(formatCompactCount(total))}`}
      className={className}
    />
  );
};

export default FinanceDistributionBreakdown;
