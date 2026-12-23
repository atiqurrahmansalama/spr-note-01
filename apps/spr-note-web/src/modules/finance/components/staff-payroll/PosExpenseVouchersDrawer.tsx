import React, { useMemo, useState } from 'react';
import { DrawerContainer } from '@/components/layout';
import ActionMenu from '@/components/ui/ActionMenu';
import CustomInput from '@/components/ui/custom-input';
import EmptyState from '@/components/ui/EmptyState';
import QrCodeBadge from '@/components/common/QrCodeBadge';
import { CalculatorIcon, PrinterIcon, SearchIcon } from '@/components/ui/Icons';
import { useTenant } from '@/context/TenantContext';
import { financePoliciesStore } from '@/stores/financePoliciesStore';
import { useFinanceTranslation } from '../../locales';
import type { FinancialVoucher, MoneyReceipt } from '../../types';

export interface PosExpenseVouchersDrawerProps {
  vouchers: FinancialVoucher[];
  onPrintVoucher: (voucherAsReceipt: MoneyReceipt) => void;
}

/**
 * Maps an institutional PV Payment Voucher into the unified printable MoneyReceipt shape
 * so ReceiptPrintPreviewModal renders official numbered Expense Vouchers with QR verification.
 */
export function mapExpenseVoucherToPrintItem(v: FinancialVoucher): MoneyReceipt {
  const debitLeg = (v.entries || []).find((e) => e.entry_type === 'DEBIT');
  const creditLeg = (v.entries || []).find((e) => e.entry_type === 'CREDIT');
  const rawNarration = String(v.narration || '');
  const payeeMatch = rawNarration.match(/Payee:\s*([^|•\n]+)/i);
  const methodMatch = rawNarration.match(/Method:\s*([A-Z_]+)/i);
  const payeeName = payeeMatch ? payeeMatch[1].trim() : rawNarration || 'Vendor / Payee';

  return {
    id: v.id,
    institution: v.institution,
    branch: v.branch,
    branch_name: v.branch_name,
    receipt_number: v.voucher_number,
    invoice: null,
    invoice_number: '',
    student: v.id,
    student_name: payeeName,
    student_uniq_id: debitLeg?.account_name || 'Institutional Expense',
    payer_type: 'PAYEE',
    donor_name: payeeName,
    category_name: debitLeg?.account_name || 'Institutional Expense',
    paid_from_name: creditLeg?.account_name || 'Cash & Bank',
    fund_name: debitLeg?.fund_name || '',
    payment_date: v.date,
    amount_paid: v.total_amount,
    payment_method: (methodMatch?.[1] as any) || 'CASH',
    transaction_ref: v.reference_no || v.voucher_number,
    collected_by_name: v.created_by_name || 'Accounts Officer',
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

export const PosExpenseVouchersDrawer: React.FC<PosExpenseVouchersDrawerProps> = ({
  vouchers = [],
  onPrintVoucher,
}) => {
  const { t, formatNumber } = useFinanceTranslation();
  const { activeTenantId } = useTenant() as any;
  const [searchTerm, setSearchTerm] = useState('');
  const currencySymbol = financePoliciesStore.getPolicies(activeTenantId).currency_symbol || '৳';

  const expenseItems = useMemo(() => {
    const outgoingList = vouchers
      .filter((v) => v.voucher_type !== 'RV')
      .map(mapExpenseVoucherToPrintItem);
    outgoingList.sort((a, b) => {
      const timeA = new Date(a.created_at || a.payment_date || 0).getTime() || 0;
      const timeB = new Date(b.created_at || b.payment_date || 0).getTime() || 0;
      if (timeB !== timeA) return timeB - timeA;
      return String(b.receipt_number || '').localeCompare(String(a.receipt_number || ''));
    });
    return outgoingList;
  }, [vouchers]);

  const filtered = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    if (!q) return expenseItems;
    return expenseItems.filter(
      (item) =>
        (item.receipt_number || '').toLowerCase().includes(q) ||
        (item.transaction_ref || '').toLowerCase().includes(q) ||
        (item.student_name || '').toLowerCase().includes(q) ||
        (item.category_name || '').toLowerCase().includes(q)
    );
  }, [expenseItems, searchTerm]);

  return (
    <DrawerContainer padding="none" className="@container space-y-4 pt-2">
      <div className="flex items-center gap-3">
        <div className="flex-1">
          <CustomInput
            type="search"
            icon={SearchIcon}
            value={searchTerm}
            onChange={(val: string) => setSearchTerm(String(val ?? ''))}
            placeholder={t(
              'searchExpensePlaceholder',
              'Search voucher #, payee, or expense head...'
            )}
            clearable
          />
        </div>
        <span className="px-3 py-1.5 rounded-xl theme-bg-surface shadow-xs text-xs font-mono font-bold theme-accent shrink-0">
          {formatNumber(filtered.length)} / {formatNumber(expenseItems.length)}
        </span>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={CalculatorIcon}
          title={t('noRecordsFound', 'No expense vouchers issued yet')}
          description={t(
            'expensesEmptyDesc',
            'Every institutional outflow is authorized and recorded via Expense Vouchers.'
          )}
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((item, idx) => {
            const verificationUrl = `${
              typeof window !== 'undefined' ? window.location.origin : ''
            }/verify-receipt/${item.receipt_number}?token=${item.qr_verification_token}`;

            return (
              <div
                key={item.id || idx}
                className="p-4 rounded-2xl theme-bg-surface hover:theme-bg-elevated border-0 shadow-sm space-y-3 transition-colors"
              >
                {/* Top Row: #Index + Payee Name + 3-Dot Button */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <span className="w-7 h-7 rounded-xl theme-bg-app text-[11px] font-mono font-bold theme-accent flex items-center justify-center shrink-0">
                      #{formatNumber(idx + 1)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold theme-text-primary truncate">
                        {item.student_name}
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                        <span className="text-[11px] font-mono font-semibold text-rose-600 dark:text-rose-400">
                          {item.receipt_number}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            item.status === 'VALID'
                              ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                              : 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {item.status === 'VALID' ? 'POSTED' : 'REVERSED'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <ActionMenu
                    size="xs"
                    items={[
                      {
                        label: t('printVoucher', 'Print Voucher'),
                        icon: PrinterIcon,
                        onClick: () => onPrintVoucher(item),
                      },
                    ]}
                  />
                </div>

                {/* Middle Structured Metadata */}
                <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 pt-2.5 border-t theme-border text-xs">
                  <div className="space-y-1 min-w-0">
                    {item.category_name && (
                      <div className="text-[11px] theme-text-secondary truncate">
                        {item.category_name}
                      </div>
                    )}
                    <div className="text-[11px] theme-text-secondary flex items-center gap-1.5 flex-wrap">
                      <span className="font-medium theme-text-primary">
                        {item.paid_from_name || item.payment_method}
                      </span>
                      <span>·</span>
                      <span className="font-mono">{item.payment_date}</span>
                    </div>
                  </div>

                  <div className="text-right space-y-1 shrink-0">
                    <span className="text-base font-mono font-extrabold text-rose-600 dark:text-rose-400 block">
                      {currencySymbol} {formatNumber(Number(item.amount_paid || 0))}
                    </span>
                    {item.transaction_ref && (
                      <span className="inline-block text-[10px] font-mono px-2 py-0.5 rounded-md theme-bg-app theme-text-secondary">
                        {item.transaction_ref}
                      </span>
                    )}
                  </div>
                </div>

                {/* Bottom Footer: Authorized By + QR Code */}
                <div className="flex items-center justify-between gap-3 pt-2.5 border-t theme-border">
                  <div className="space-y-1 min-w-0">
                    <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/12 text-rose-600 dark:text-rose-400">
                      {t('expenseVoucherTab', 'Expense Voucher')}
                    </span>
                    {item.collected_by_name && (
                      <span className="block text-[10px] theme-text-secondary truncate">
                        {t('authorizedByLabel', 'Authorized By')}: {item.collected_by_name}
                      </span>
                    )}
                  </div>

                  <div className="bg-white p-1 rounded-xl shadow-2xs shrink-0">
                    <QrCodeBadge value={verificationUrl} size={44} showLabel={false} />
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

export default PosExpenseVouchersDrawer;
