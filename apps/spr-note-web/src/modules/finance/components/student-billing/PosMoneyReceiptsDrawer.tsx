import React, { useMemo, useState } from 'react';
import { DrawerContainer } from '@/components/layout';
import ActionMenu from '@/components/ui/ActionMenu';
import CustomInput from '@/components/ui/custom-input';
import EmptyState from '@/components/ui/EmptyState';
import {
  BanknotesIcon,
  PrinterIcon,
  SearchIcon,
} from '@/components/ui/Icons';
import { useFinanceTranslation } from '../../locales';
import type { MoneyReceipt } from '../../types';

export interface PosMoneyReceiptsDrawerProps {
  receipts: MoneyReceipt[];
  onPrintReceipt: (receipt: MoneyReceipt) => void;
}

/**
 * Right Sidebar Drawer listing all Money Receipts strictly ordered by most recent first
 * (Serial #1 = newest transaction) for fast POS counter lookup and re-printing.
 */
export const PosMoneyReceiptsDrawer: React.FC<PosMoneyReceiptsDrawerProps> = ({
  receipts = [],
  onPrintReceipt,
}) => {
  const { t, formatNumber } = useFinanceTranslation();
  const [searchTerm, setSearchTerm] = useState('');

  const sortedReceipts = useMemo(() => {
    const list = [...receipts];
    list.sort((a, b) => {
      const timeA = new Date(a.created_at || a.payment_date || 0).getTime() || 0;
      const timeB = new Date(b.created_at || b.payment_date || 0).getTime() || 0;
      if (timeB !== timeA) return timeB - timeA;
      return String(b.receipt_number || '').localeCompare(String(a.receipt_number || ''));
    });
    return list;
  }, [receipts]);

  const filteredReceipts = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    if (!q) return sortedReceipts;
    return sortedReceipts.filter(
      (rec) =>
        (rec.receipt_number || '').toLowerCase().includes(q) ||
        (rec.transaction_ref || '').toLowerCase().includes(q) ||
        (rec.student_name || '').toLowerCase().includes(q) ||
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
            placeholder={t('searchPlaceholder', 'Search receipt #, TrxID, or student...')}
            clearable
          />
        </div>
        <span className="px-3 py-1.5 rounded-xl theme-bg-app text-xs font-mono font-bold theme-accent shrink-0">
          {formatNumber(filteredReceipts.length)} / {formatNumber(sortedReceipts.length)}
        </span>
      </div>

      {filteredReceipts.length === 0 ? (
        <EmptyState
          icon={BanknotesIcon}
          title={t('noRecordsFound', 'No money receipts recorded yet')}
          description={t(
            'quickPosDesc',
            'Collect fees and auto-issue QR verified money receipts.'
          )}
        />
      ) : (
        <div className="space-y-2.5">
          {filteredReceipts.map((rec, idx) => (
            <div
              key={rec.id || rec.receipt_number || idx}
              className="p-3.5 rounded-2xl theme-bg-app border-0 flex items-center justify-between gap-3 transition-colors hover:theme-bg-sub"
            >
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <span className="w-7 h-7 rounded-xl theme-bg-surface text-[11px] font-mono font-bold theme-accent flex items-center justify-center shrink-0 mt-0.5">
                  #{formatNumber(idx + 1)}
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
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
                    {rec.transaction_ref && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-md theme-bg-surface theme-text-secondary">
                        {rec.transaction_ref}
                      </span>
                    )}
                  </div>

                  <div className="text-xs font-semibold theme-text-primary truncate">
                    {rec.student_name || rec.student_uniq_id || 'Student'}
                    {rec.student_uniq_id ? ` · ${rec.student_uniq_id}` : ''}
                  </div>

                  <div className="text-[11px] theme-text-secondary flex items-center gap-2 flex-wrap">
                    <span>{rec.payment_method}</span>
                    <span>•</span>
                    <span className="font-mono">{rec.payment_date}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="text-sm font-mono font-bold theme-text-primary">
                  ৳ {formatNumber(Number(rec.amount_paid || 0))}
                </span>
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
            </div>
          ))}
        </div>
      )}
    </DrawerContainer>
  );
};

export default PosMoneyReceiptsDrawer;
