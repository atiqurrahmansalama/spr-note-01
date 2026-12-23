import React, { useMemo, useState } from 'react';
import {
  DimensionBreakdownPanel,
  formatCompactCount,
  type DimensionBreakdownItem,
} from '@/components/analytics';
import SegmentedSwitch from '@/components/ui/SegmentedSwitch';
import { useFinanceTranslation } from '../../locales';
import { useFinanceCurrency } from '../../hooks/useFinanceCurrency';
import type { MoneyReceipt, FinancialVoucher, InstitutionalFund, StaffPayslip } from '../../types';

export interface FinanceDistributionBreakdownProps {
  receipts: MoneyReceipt[];
  vouchers?: FinancialVoucher[];
  funds: InstitutionalFund[];
  payslips?: StaffPayslip[];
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
 * Institutional Finance Income, Expense & Fund Distribution Card.
 * Directly reuses the shared DimensionBreakdownPanel engine (matching Session Distribution).
 */
export const FinanceDistributionBreakdown: React.FC<FinanceDistributionBreakdownProps> = ({
  receipts = [],
  vouchers = [],
  funds = [],
  payslips = [],
  className = '',
}) => {
  const { t, formatNumber } = useFinanceTranslation();
  const { symbol } = useFinanceCurrency();
  const [dimension, setDimension] = useState<'income' | 'expenses' | 'funds'>('income');

  const { items, insightText } = useMemo(() => {
    if (dimension === 'funds') {
      const totalFunds = funds.reduce(
        (acc, f) => acc + Math.max(0, Number(f.current_balance || 0)),
        0
      );
      const mapped: DimensionBreakdownItem[] = funds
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
          ? `${leader.label} holds ${formatNumber(leader.percentOfTotal)}% of active treasury reserves across ${formatNumber(mapped.length)} funds.`
          : 'Post receipts or vouchers with funds to track reserve distribution.';

      return { items: mapped, insightText: text };
    }

    if (dimension === 'expenses') {
      const expMap = new Map<string, { amount: number; count: number }>();
      const hasPayslips = payslips.length > 0;
      vouchers.forEach((v) => {
        if (v.status !== 'POSTED' || v.voucher_type !== 'PV') return;
        if (hasPayslips && String(v.reference_no || '').toUpperCase().startsWith('PAYROLL-')) {
          return;
        }
        const debitLeg = (v.entries || []).find((e) => e.entry_type === 'DEBIT');
        const label = debitLeg?.account_name || 'Operational Expense';
        const amt = Number(v.total_amount || 0);
        const prev = expMap.get(label) || { amount: 0, count: 0 };
        prev.amount += amt;
        prev.count += 1;
        expMap.set(label, prev);
      });

      if (hasPayslips) {
        payslips.forEach((slip) => {
          const label = slip.staff_name || slip.designation || 'Staff Payroll';
          const amt = Number(slip.net_payable || 0);
          const prev = expMap.get(label) || { amount: 0, count: 0 };
          prev.amount += amt;
          prev.count += 1;
          expMap.set(label, prev);
        });
      }

      const totalExpAmt = Array.from(expMap.values()).reduce((acc, s) => acc + s.amount, 0);
      const mapped: DimensionBreakdownItem[] = Array.from(expMap.entries())
        .map(([label, stats]) => ({
          id: label,
          label,
          primaryValue: stats.amount,
          totalCount: stats.count,
          percentOfTotal: totalExpAmt > 0 ? Math.round((stats.amount / totalExpAmt) * 100) : 0,
        }))
        .sort((a, b) => Number(b.primaryValue || 0) - Number(a.primaryValue || 0));

      const leader = mapped[0];
      const text =
        mapped.length > 0 && totalExpAmt > 0
          ? `${leader.label} accounts for ${formatNumber(leader.percentOfTotal)}% of institutional expenses across ${formatNumber(mapped.length)} heads.`
          : 'Record operational expenses or run payroll to see expense breakdown.';

      return { items: mapped, insightText: text };
    }

    // Income Sources & Channels (Student Receipts + Institutional RV Vouchers)
    const incMap = new Map<string, { amount: number; count: number }>();
    receipts.forEach((rec) => {
      if (rec.status !== 'VALID') return;
      const methodLabel = METHOD_LABELS[String(rec.payment_method || 'CASH').toUpperCase()] || rec.payment_method;
      const label = `${t('studentFeesChannel', 'Student Fees')} (${methodLabel})`;
      const prev = incMap.get(label) || { amount: 0, count: 0 };
      prev.amount += Number(rec.amount_paid || 0);
      prev.count += 1;
      incMap.set(label, prev);
    });

    vouchers.forEach((v) => {
      if (v.status !== 'POSTED' || v.voucher_type !== 'RV') return;
      if (String(v.reference_no || '').startsWith('REC-')) return;
      const creditLeg = (v.entries || []).find((e) => e.entry_type === 'CREDIT');
      const label = creditLeg?.account_name || 'Institutional Income';
      const prev = incMap.get(label) || { amount: 0, count: 0 };
      prev.amount += Number(v.total_amount || 0);
      prev.count += 1;
      incMap.set(label, prev);
    });

    const totalIncAmt = Array.from(incMap.values()).reduce((acc, v) => acc + v.amount, 0);
    const mapped: DimensionBreakdownItem[] = Array.from(incMap.entries())
      .map(([label, stats]) => ({
        id: label,
        label,
        primaryValue: stats.amount,
        totalCount: stats.count,
        percentOfTotal: totalIncAmt > 0 ? Math.round((stats.amount / totalIncAmt) * 100) : 0,
      }))
      .sort((a, b) => Number(b.primaryValue || 0) - Number(a.primaryValue || 0));

    const leader = mapped[0];
    const totalCount = Array.from(incMap.values()).reduce((acc, v) => acc + v.count, 0);
    const text =
      mapped.length > 0 && totalIncAmt > 0
        ? `${leader.label} contributes ${formatNumber(leader.percentOfTotal)}% of total inflow across ${formatNumber(totalCount)} income transactions.`
        : 'Record institutional income or collect fees to view revenue distribution.';

    return { items: mapped, insightText: text };
  }, [dimension, receipts, vouchers, funds, payslips, formatNumber, t]);

  return (
    <DimensionBreakdownPanel
      items={items}
      title={t('distributionTitle', 'Income & Expense Distribution')}
      headerRight={
        <SegmentedSwitch
          size="xs"
          value={dimension}
          onChange={(v: string) =>
            setDimension(v === 'expenses' || v === 'funds' ? v : 'income')
          }
          options={[
            { value: 'income', label: t('incomeShort', 'Income') },
            { value: 'expenses', label: t('expenseShort', 'Expenses') },
            { value: 'funds', label: t('fundsLabel', 'Funds') },
          ]}
        />
      }
      insightTitle={t('financialInsights', 'Financial Insights')}
      insightText={insightText}
      listTitle={
        dimension === 'funds'
          ? t('volumeByFund', 'Treasury by Fund')
          : dimension === 'expenses'
          ? t('volumeByExpense', 'Expenses by Category')
          : t('volumeByIncome', 'Income by Source & Channel')
      }
      emptyMessage={t('noRecordsFound', 'No activity recorded yet')}
      topLabel={
        dimension === 'funds'
          ? t('topFund', 'Top Fund:')
          : dimension === 'expenses'
          ? t('topExpense', 'Top Expense:')
          : t('topIncome', 'Top Source:')
      }
      totalLabel={t('totalLabel', 'Total:')}
      formatItemValue={(val) => `${symbol} ${formatNumber(formatCompactCount(val))}`}
      formatTotalValue={(total) => `${symbol} ${formatNumber(formatCompactCount(total))}`}
      className={className}
    />
  );
};

export default FinanceDistributionBreakdown;
