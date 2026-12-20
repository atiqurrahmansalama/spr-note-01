import React, { useState, useMemo } from 'react';
import FilterBox from '@/components/ui/FilterBox';
import DataTable, { type Column } from '@/components/ui/DataTable';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomButton from '@/components/ui/CustomButton';
import EmptyState from '@/components/ui/EmptyState';
import { ConfirmModal } from '@/components/ui/Modal';
import {
  ScaleIcon,
  PlusIcon,
  SearchIcon,
  UndoIcon,
} from '@/components/ui/Icons';
import { useToast } from '@/context/ToastContext';
import { useFinanceTranslation } from '../../locales';
import { FinanceSkeleton } from '../FinanceSkeleton';
import type { FinancialVoucher, VoucherType } from '../../types';

interface VoucherManagementDeskProps {
  vouchers: FinancialVoucher[];
  loading?: boolean;
  onRefresh: () => void;
  onOpenCreateVoucher: () => void;
  onReverseVoucher: (voucherId: string) => Promise<unknown>;
}

const VOUCHER_TYPE_BADGE: Record<VoucherType, string> = {
  PV: 'bg-rose-500/12 text-rose-600 dark:text-rose-400',
  RV: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
  CV: 'bg-sky-500/12 text-sky-600 dark:text-sky-400',
  JV: 'bg-purple-500/12 text-purple-600 dark:text-purple-400',
};

export const VoucherManagementDesk: React.FC<VoucherManagementDeskProps> = ({
  vouchers,
  loading = false,
  onRefresh,
  onOpenCreateVoucher,
  onReverseVoucher,
}) => {
  const { t, formatNumber } = useFinanceTranslation();
  const { showToast } = useToast() as any;

  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [reverseTarget, setReverseTarget] = useState<FinancialVoucher | null>(null);
  const [reversing, setReversing] = useState<boolean>(false);

  const filteredVouchers = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return vouchers.filter((v) => {
      const matchesType = typeFilter === 'ALL' || v.voucher_type === typeFilter;
      const matchesSearch =
        !q ||
        v.voucher_number.toLowerCase().includes(q) ||
        (v.narration || '').toLowerCase().includes(q) ||
        (v.reference_no || '').toLowerCase().includes(q);
      return matchesType && matchesSearch;
    });
  }, [vouchers, typeFilter, searchTerm]);

  const handleConfirmReverse = async () => {
    if (!reverseTarget) return;
    setReversing(true);
    try {
      await onReverseVoucher(reverseTarget.id);
      showToast(t('voucherReversed', 'Voucher reversed cleanly'), 'success');
      setReverseTarget(null);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to reverse voucher', 'error');
    } finally {
      setReversing(false);
    }
  };

  const columns: Column<FinancialVoucher>[] = useMemo(
    () => [
      {
        key: 'voucher_number',
        header: t('voucherNumber', 'Voucher #'),
        render: (v) => (
          <div>
            <span className="font-mono font-bold theme-accent block">{v.voucher_number}</span>
            {v.reference_no && (
              <span className="text-[10px] theme-text-secondary">Ref: {v.reference_no}</span>
            )}
          </div>
        ),
      },
      {
        key: 'voucher_type',
        header: t('voucherType', 'Type'),
        render: (v) => (
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
              VOUCHER_TYPE_BADGE[v.voucher_type] || VOUCHER_TYPE_BADGE.JV
            }`}
          >
            {v.voucher_type}
          </span>
        ),
      },
      {
        key: 'date',
        header: t('voucherDate', 'Date'),
        render: (v) => <span className="text-xs theme-text-secondary">{v.date}</span>,
      },
      {
        key: 'narration',
        header: t('narration', 'Narration / Memo'),
        render: (v) => (
          <div className="max-w-xs">
            <span className="text-xs theme-text-primary line-clamp-1">{v.narration}</span>
            <span className="text-[10px] theme-text-secondary">
              {v.entries?.length || 0} journal lines
            </span>
          </div>
        ),
      },
      {
        key: 'total_amount',
        header: t('amount', 'Amount'),
        align: 'right',
        render: (v) => (
          <span className="font-mono font-bold theme-text-primary">
            ৳ {formatNumber(Number(v.total_amount || 0))}
          </span>
        ),
      },
      {
        key: 'status',
        header: t('status', 'Status'),
        align: 'center',
        render: (v) => (
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
              v.status === 'POSTED'
                ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                : v.status === 'REVERSED'
                ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                : 'bg-amber-500/12 text-amber-600 dark:text-amber-400'
            }`}
          >
            {v.status}
          </span>
        ),
      },
      {
        key: 'action',
        header: t('action', 'Action'),
        align: 'right',
        render: (v) =>
          v.status === 'POSTED' ? (
            <CustomButton
              size="xs"
              variant="danger"
              icon={UndoIcon}
              onClick={() => setReverseTarget(v)}
            >
              {t('reverseVoucher', 'Reverse')}
            </CustomButton>
          ) : (
            <span className="text-[11px] theme-text-secondary">—</span>
          ),
      },
    ],
    [t, formatNumber]
  );

  return (
    <div className="@container space-y-4">
      <FilterBox
        primaryRow={
          <div className="grid grid-cols-1 @[560px]:grid-cols-2 gap-3 items-end">
            <CustomInput
              label={t('searchPlaceholder', 'Search')}
              icon={SearchIcon}
              value={searchTerm}
              onChange={(val: string) => setSearchTerm(String(val ?? ''))}
              placeholder="Search voucher #, memo, or reference..."
            />
            <CustomSelect
              label={t('voucherType', 'Voucher Type')}
              value={typeFilter}
              onChange={(val: string) => setTypeFilter(val || 'ALL')}
              options={[
                { value: 'ALL', label: 'All Voucher Types' },
                { value: 'JV', label: 'JV — Journal Voucher' },
                { value: 'PV', label: 'PV — Payment Voucher' },
                { value: 'RV', label: 'RV — Receipt Voucher' },
                { value: 'CV', label: 'CV — Contra Voucher' },
              ]}
            />
          </div>
        }
        hasActiveFilters={Boolean(searchTerm || typeFilter !== 'ALL')}
        onResetFilters={() => {
          setSearchTerm('');
          setTypeFilter('ALL');
        }}
        onRefresh={onRefresh}
        isRefreshing={loading}
        footerActions={
          <CustomButton
            size="sm"
            variant="primary"
            icon={PlusIcon}
            onClick={onOpenCreateVoucher}
          >
            {t('newVoucher', 'Create Voucher')}
          </CustomButton>
        }
      />

      {loading ? (
        <FinanceSkeleton compact />
      ) : filteredVouchers.length === 0 ? (
        <EmptyState
          icon={ScaleIcon}
          title={t('noRecordsFound', 'No vouchers posted yet')}
          description="Create a balanced double-entry Journal, Payment, Receipt, or Contra voucher."
        />
      ) : (
        <div className="rounded-3xl theme-bg-surface border-0 shadow-xs overflow-hidden p-2">
          <DataTable data={filteredVouchers} columns={columns} rowKey="id" />
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(reverseTarget)}
        onClose={() => setReverseTarget(null)}
        onConfirm={handleConfirmReverse}
        title={t('reverseVoucher', 'Reverse Voucher')}
        message={t(
          'confirmReverseVoucher',
          'Reverse this posted voucher and restore account balances?'
        )}
        confirmText={t('reverseVoucher', 'Reverse Voucher')}
        variant="danger"
        confirmLoading={reversing}
      />
    </div>
  );
};
