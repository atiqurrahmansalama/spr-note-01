import React, { useMemo, useState } from 'react';
import { DrawerContainer } from '@/components/layout';
import ActionMenu from '@/components/ui/ActionMenu';
import CustomInput from '@/components/ui/custom-input';
import EmptyState from '@/components/ui/EmptyState';
import QrCodeBadge from '@/components/common/QrCodeBadge';
import { PrinterIcon, SearchIcon, TrendingUpIcon } from '@/components/ui/Icons';
import { useTenant } from '@/context/TenantContext';
import { financePoliciesStore } from '@/stores/financePoliciesStore';
import { useFinanceTranslation } from '../../locales';
import type { MoneyReceipt, FinancialVoucher } from '../../types';

export interface PosMoneyReceiptsDrawerProps {
  receipts: MoneyReceipt[];
  vouchers?: FinancialVoucher[];
  onPrintReceipt: (receipt: MoneyReceipt) => void;
}

/**
 * Maps an institutional RV income voucher (Donor / Grant receipt) into the unified printable MoneyReceipt shape.
 */
export function mapVoucherToReceiptItem(v: FinancialVoucher): MoneyReceipt {
  const creditLeg = (v.entries || []).find((e) => e.entry_type === 'CREDIT');
  const rawNarration = String(v.narration || '');
  const donorMatch = rawNarration.match(/Donor:\s*([^|•\n]+)/i);
  const addressMatch = rawNarration.match(/Address:\s*([^|•\n]+)/i);
  const methodMatch = rawNarration.match(/Method:\s*([A-Z_]+)/i);
  const donorName = donorMatch ? donorMatch[1].trim() : rawNarration || 'Institutional Donor';
  const payerAddress = addressMatch ? addressMatch[1].trim() : '';

  return {
    id: v.id,
    institution: v.institution,
    branch: v.branch,
    branch_name: v.branch_name,
    receipt_number: v.voucher_number,
    invoice: null,
    invoice_number: '',
    student: v.id,
    student_name: donorName,
    student_uniq_id: creditLeg?.account_name || 'Institutional Receipt',
    payer_type: 'DONOR',
    donor_name: donorName,
    payer_address: payerAddress,
    category_name: creditLeg?.account_name || 'Institutional Income',
    fund_name: creditLeg?.fund_name || '',
    payment_date: v.date,
    amount_paid: v.total_amount,
    payment_method: (methodMatch?.[1] as any) || 'CASH',
    transaction_ref: v.reference_no || v.voucher_number,
    collected_by_name: v.created_by_name || 'Accounts Desk',
    security_hash: v.id.replace(/-/g, '').toUpperCase().slice(0, 24),
    qr_verification_token: v.voucher_number,
    verification_url: '',
    print_count: 0,
    allocations: [],
    status: v.status === 'POSTED' ? 'VALID' : 'CANCELLED',
    remarks: rawNarration,
    created_at: v.created_at || v.date,
  };
}

/**
 * Right Sidebar Drawer listing all Money Receipts (Student + Donor) cleanly inside individual
 * elevated background cards ordered newest first (#1 = latest transaction).
 */
export const PosMoneyReceiptsDrawer: React.FC<PosMoneyReceiptsDrawerProps> = ({
  receipts = [],
  vouchers = [],
  onPrintReceipt,
}) => {
  const { t, formatNumber } = useFinanceTranslation();
  const { activeTenantId } = useTenant() as any;
  const [searchTerm, setSearchTerm] = useState('');
  const currencySymbol = financePoliciesStore.getPolicies(activeTenantId).currency_symbol || '৳';

  const sortedReceipts = useMemo(() => {
    const donorReceipts = vouchers
      .filter((v) => v.voucher_type === 'RV' && !String(v.reference_no || '').startsWith('REC-'))
      .map(mapVoucherToReceiptItem);

    const list = [...receipts, ...donorReceipts];
    list.sort((a, b) => {
      const timeA = new Date(a.created_at || a.payment_date || 0).getTime() || 0;
      const timeB = new Date(b.created_at || b.payment_date || 0).getTime() || 0;
      if (timeB !== timeA) return timeB - timeA;
      return String(b.receipt_number || '').localeCompare(String(a.receipt_number || ''));
    });
    return list;
  }, [receipts, vouchers]);

  const filteredReceipts = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    if (!q) return sortedReceipts;
    return sortedReceipts.filter(
      (rec) =>
        (rec.receipt_number || '').toLowerCase().includes(q) ||
        (rec.transaction_ref || '').toLowerCase().includes(q) ||
        (rec.donor_name || '').toLowerCase().includes(q) ||
        (rec.student_name || '').toLowerCase().includes(q) ||
        (rec.payer_address || '').toLowerCase().includes(q) ||
        (rec.student_uniq_id || '').toLowerCase().includes(q) ||
        (rec.payment_method || '').toLowerCase().includes(q)
    );
  }, [sortedReceipts, searchTerm]);

  return (
    <DrawerContainer padding="none" className="@container space-y-4 pt-2">
      <div className="flex items-center gap-3">
        <div className="flex-1">
          <CustomInput
            type="search"
            icon={SearchIcon}
            value={searchTerm}
            onChange={(val: string) => setSearchTerm(String(val ?? ''))}
            placeholder={t('searchIncomePlaceholder', 'Search receipt #, TrxID, donor, or student...')}
            clearable
          />
        </div>
        <span className="px-3 py-1.5 rounded-xl theme-bg-surface shadow-xs text-xs font-mono font-bold theme-accent shrink-0">
          {formatNumber(filteredReceipts.length)} / {formatNumber(sortedReceipts.length)}
        </span>
      </div>

      {filteredReceipts.length === 0 ? (
        <EmptyState
          icon={TrendingUpIcon}
          title={t('noRecordsFound', 'No money receipts recorded yet')}
          description={t(
            'quickPosDesc',
            'Collect payments or donations and auto-issue QR verified receipts.'
          )}
        />
      ) : (
        <div className="space-y-3">
          {filteredReceipts.map((rec, idx) => {
            const payerLabel = rec.donor_name || rec.student_name || rec.student_uniq_id || 'Payer';
            const isDonor = rec.payer_type === 'DONOR';
            const qrToken = rec.qr_verification_token || rec.receipt_number || rec.id;
            const verificationUrl = `${
              typeof window !== 'undefined' ? window.location.origin : ''
            }/verify-receipt/${rec.receipt_number}?token=${qrToken}`;

            return (
              <div
                key={rec.id || rec.receipt_number || idx}
                className="p-4 rounded-2xl theme-bg-surface hover:theme-bg-elevated border-0 shadow-sm space-y-3 transition-colors"
              >
                {/* Top Header: #Index + Name + 3-Dot Action Button */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <span className="w-7 h-7 rounded-xl theme-bg-app text-[11px] font-mono font-bold theme-accent flex items-center justify-center shrink-0">
                      #{formatNumber(idx + 1)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold theme-text-primary truncate">
                        {payerLabel}
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                        <span className="text-[11px] font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                          {rec.receipt_number}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            rec.status === 'VALID'
                              ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                              : 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {rec.status}
                        </span>
                      </div>
                    </div>
                  </div>

                  <ActionMenu
                    size="xs"
                    items={[
                      {
                        label: t('printReceipt', 'Print Receipt'),
                        icon: PrinterIcon,
                        onClick: () => onPrintReceipt(rec),
                      },
                    ]}
                  />
                </div>

                {/* Middle Structured Metadata */}
                <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 pt-2.5 border-t theme-border text-xs">
                  <div className="space-y-1 min-w-0">
                    {rec.student_uniq_id && (
                      <div className="text-[11px] theme-text-secondary truncate">
                        {rec.student_uniq_id}
                      </div>
                    )}
                    {rec.payer_address && (
                      <div className="text-[11px] theme-text-secondary truncate">
                        {rec.payer_address}
                      </div>
                    )}
                    <div className="text-[11px] theme-text-secondary flex items-center gap-1.5 flex-wrap">
                      <span className="font-medium theme-text-primary">{rec.payment_method}</span>
                      <span>·</span>
                      <span className="font-mono">{rec.payment_date}</span>
                    </div>
                  </div>

                  <div className="text-right space-y-1 shrink-0">
                    <span className="text-base font-mono font-extrabold text-emerald-600 dark:text-emerald-400 block">
                      {currencySymbol} {formatNumber(Number(rec.amount_paid || 0))}
                    </span>
                    {rec.transaction_ref && (
                      <span className="inline-block text-[10px] font-mono px-2 py-0.5 rounded-md theme-bg-app theme-text-secondary">
                        {rec.transaction_ref}
                      </span>
                    )}
                  </div>
                </div>

                {/* Bottom Verification Footer (Vertical Stacked for Scannable QR) */}
                <div className="flex flex-col items-center text-center gap-2.5 pt-3 border-t theme-border">
                  <div className="flex items-center justify-between gap-2 w-full">
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                        isDonor
                          ? 'theme-bg-accent-soft theme-accent'
                          : 'bg-sky-500/12 text-sky-600 dark:text-sky-400'
                      }`}
                    >
                      {isDonor ? t('donorModeLabel', 'Donor & General') : t('studentFeeModeLabel', 'Student Fee')}
                    </span>
                    {rec.collected_by_name && (
                      <span className="text-[10px] theme-text-secondary truncate">
                        {t('cashier', 'Cashier')}: {rec.collected_by_name}
                      </span>
                    )}
                  </div>

                  <div className="bg-white p-2.5 rounded-2xl shadow-xs inline-flex items-center justify-center">
                    <QrCodeBadge value={verificationUrl} size={136} showLabel={false} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </DrawerContainer>
  );
};

export default PosMoneyReceiptsDrawer;
