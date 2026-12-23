import React, { useState, useMemo, useEffect } from 'react';
import ActionMenu from '@/components/ui/ActionMenu';
import FilterBox from '@/components/ui/FilterBox';
import MetricsGrid, { type MetricItem } from '@/components/ui/MetricsGrid';
import DataTable, { type Column } from '@/components/ui/DataTable';
import Pagination from '@/components/ui/Pagination';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomButton from '@/components/ui/CustomButton';
import DateRangePicker from '@/components/selectors/DateRangePicker';
import EmptyState from '@/components/ui/EmptyState';
import { ConfirmModal } from '@/components/ui/Modal';
import {
  ScaleIcon,
  PlusIcon,
  UndoIcon,
  BanknotesIcon,
  TrendingDownIcon,
  CheckCircleIcon,
  RefreshIcon,
  BanIcon,
  SearchIcon,
  ClockIcon,
} from '@/components/ui/Icons';
import { useToast } from '@/context/ToastContext';
import { useFinanceTranslation } from '../../locales';
import { useFinanceCurrency } from '../../hooks/useFinanceCurrency';
import { FinanceSkeleton } from '../FinanceSkeleton';
import type { FinancialVoucher, VoucherType } from '../../types';

interface VoucherManagementDeskProps {
  vouchers: FinancialVoucher[];
  loading?: boolean;
  onRefresh: () => void;
  onOpenCreateVoucher: () => void;
  onOpenRecordIncome?: () => void;
  onOpenRecordExpense?: () => void;
  onReverseVoucher: (voucherId: string) => Promise<unknown>;
  onApproveVoucher?: (voucherId: string) => Promise<unknown>;
  onRejectVoucher?: (voucherId: string) => Promise<unknown>;
  onReconcileBalances?: () => Promise<unknown>;
}

const VOUCHER_TYPE_BADGE: Record<VoucherType, { cls: string; label: string }> = {
  PV: { cls: 'bg-rose-500/12 text-rose-600 dark:text-rose-400', label: 'PV • Expense' },
  RV: { cls: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400', label: 'RV • Income' },
  CV: { cls: 'bg-sky-500/12 text-sky-600 dark:text-sky-400', label: 'CV • Contra' },
  JV: { cls: 'bg-purple-500/12 text-purple-600 dark:text-purple-400', label: 'JV • Journal' },
};

export const VoucherManagementDesk: React.FC<VoucherManagementDeskProps> = ({
  vouchers,
  loading = false,
  onRefresh,
  onOpenCreateVoucher,
  onOpenRecordIncome,
  onOpenRecordExpense,
  onReverseVoucher,
  onApproveVoucher,
  onRejectVoucher,
  onReconcileBalances,
}) => {
  const { t, formatNumber } = useFinanceTranslation();
  const { formatMoney } = useFinanceCurrency();
  const { showToast } = useToast() as any;

  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [reverseTarget, setReverseTarget] = useState<FinancialVoucher | null>(null);
  const [reversing, setReversing] = useState<boolean>(false);
  const [reconciling, setReconciling] = useState<boolean>(false);

  const handleReconcile = async () => {
    if (!onReconcileBalances) return;
    setReconciling(true);
    try {
      await onReconcileBalances();
      showToast(t('reconcileSuccess', 'All ledger, fund & budget balances reconciled'), 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Reconciliation failed', 'error');
    } finally {
      setReconciling(false);
    }
  };

  useEffect(() => {
    setCurrentPage(1);
  }, [typeFilter, statusFilter, searchQuery, startDate, endDate]);

  const filteredVouchers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return vouchers.filter((v) => {
      const matchesType = typeFilter === 'ALL' || v.voucher_type === typeFilter;
      const matchesStatus = statusFilter === 'ALL' || v.status === statusFilter;
      const matchesStart = !startDate || (v.date || '') >= startDate;
      const matchesEnd = !endDate || (v.date || '') <= endDate;
      const matchesSearch =
        !q ||
        (v.voucher_number || '').toLowerCase().includes(q) ||
        (v.reference_no || '').toLowerCase().includes(q) ||
        (v.narration || '').toLowerCase().includes(q) ||
        (v.entries || []).some(
          (e) =>
            (e.account_name || '').toLowerCase().includes(q) ||
            (e.account_code || '').toLowerCase().includes(q)
        );
      return matchesType && matchesStatus && matchesStart && matchesEnd && matchesSearch;
    });
  }, [vouchers, typeFilter, statusFilter, searchQuery, startDate, endDate]);

  const kpiItems: MetricItem[] = useMemo(() => {
    const posted = filteredVouchers.filter((v) => v.status === 'POSTED');
    const drafts = filteredVouchers.filter((v) => v.status === 'DRAFT');
    const totalVol = posted.reduce((acc, v) => acc + Number(v.total_amount || 0), 0);
    return [
      {
        id: 'posted_count',
        label: t('statusPosted', 'Posted Vouchers'),
        value: formatNumber(posted.length),
        icon: CheckCircleIcon,
        color: 'emerald',
      },
      {
        id: 'draft_count',
        label: t('statusDraftPending', 'Pending Drafts'),
        value: formatNumber(drafts.length),
        icon: ClockIcon,
        color: 'amber',
      },
      {
        id: 'total_volume',
        label: t('voucherVolumeLabel', 'Posted Volume'),
        value: formatMoney(totalVol),
        icon: ScaleIcon,
        color: 'indigo',
      },
    ];
  }, [filteredVouchers, t, formatNumber, formatMoney]);

  const paginatedVouchers = useMemo(() => {
    const startIdx = (currentPage - 1) * pageSize;
    return filteredVouchers.slice(startIdx, startIdx + pageSize);
  }, [filteredVouchers, currentPage, pageSize]);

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
        render: (v) => {
          const meta = VOUCHER_TYPE_BADGE[v.voucher_type] || VOUCHER_TYPE_BADGE.JV;
          return (
            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${meta.cls}`}>
              {meta.label}
            </span>
          );
        },
      },
      {
        key: 'accounts',
        header: t('chartOfAccounts', 'Dr / Cr Accounts'),
        render: (v) => {
          const drLegs = (v.entries || []).filter((e) => e.entry_type === 'DEBIT');
          const crLegs = (v.entries || []).filter((e) => e.entry_type === 'CREDIT');
          return (
            <div className="max-w-xs text-[11px] space-y-0.5">
              <div className="theme-text-primary truncate">
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">Dr:</span>{' '}
                {drLegs.map((e) => e.account_name || e.account_code).join(', ') || '—'}
              </div>
              <div className="theme-text-secondary truncate">
                <span className="font-semibold text-rose-600 dark:text-rose-400">Cr:</span>{' '}
                {crLegs.map((e) => e.account_name || e.account_code).join(', ') || '—'}
              </div>
            </div>
          );
        },
      },
      {
        key: 'narration',
        header: t('narration', 'Narration / Memo'),
        render: (v) => (
          <div className="max-w-xs">
            <span className="text-xs theme-text-primary line-clamp-1">{v.narration}</span>
            <span className="text-[10px] theme-text-secondary">{v.date}</span>
          </div>
        ),
      },
      {
        key: 'total_amount',
        header: t('amount', 'Amount'),
        align: 'right',
        render: (v) => (
          <span className="font-mono font-bold theme-text-primary">
            {formatMoney(v.total_amount || 0)}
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
            <ActionMenu
              items={[
                {
                  label: t('reverseVoucher', 'Reverse Voucher'),
                  icon: UndoIcon,
                  danger: true,
                  onClick: () => setReverseTarget(v),
                },
              ]}
            />
          ) : v.status === 'DRAFT' && (onApproveVoucher || onRejectVoucher) ? (
            <ActionMenu
              items={[
                ...(onApproveVoucher
                  ? [
                      {
                        label: t('approvePostVoucher', 'Approve & Post'),
                        icon: CheckCircleIcon,
                        onClick: async () => {
                          try {
                            await onApproveVoucher(v.id);
                            showToast(t('voucherApproved', 'Voucher approved and posted'), 'success');
                          } catch (err: unknown) {
                            showToast(err instanceof Error ? err.message : 'Approval failed', 'error');
                          }
                        },
                      },
                    ]
                  : []),
                ...(onRejectVoucher
                  ? [
                      {
                        label: t('rejectDraftVoucher', 'Reject Draft'),
                        icon: BanIcon,
                        danger: true,
                        onClick: async () => {
                          try {
                            await onRejectVoucher(v.id);
                            showToast(t('voucherRejected', 'Draft voucher rejected'), 'success');
                          } catch (err: unknown) {
                            showToast(err instanceof Error ? err.message : 'Rejection failed', 'error');
                          }
                        },
                      },
                    ]
                  : []),
              ]}
            />
          ) : (
            <span className="text-[11px] theme-text-secondary">—</span>
          ),
      },
    ],
    [t, formatMoney, onApproveVoucher, onRejectVoucher, showToast]
  );

  return (
    <div className="@container space-y-4">
      <MetricsGrid
        items={kpiItems}
        variant="kpi"
        cols={3}
        className="grid-cols-1 @[520px]:grid-cols-3 gap-3.5"
      />

      <FilterBox
        collapsible
        defaultExpanded={false}
        primaryRow={
          <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[880px]:grid-cols-3 gap-3 items-end">
            <CustomInput
              label={t('searchLabel', 'Search')}
              icon={SearchIcon}
              value={searchQuery}
              onChange={(val: string) => setSearchQuery(String(val ?? ''))}
              placeholder={t('searchVoucherPlaceholder', 'Search voucher #, ref, account...')}
              size="sm"
              clearable
            />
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
              value={typeFilter}
              onChange={(val: string) => setTypeFilter(val || 'ALL')}
              options={[
                { value: 'ALL', label: t('allVoucherTypes', 'All Voucher Types') },
                { value: 'RV', label: t('incomeReceiptType', 'Institutional Income Receipt') },
                { value: 'PV', label: t('expensePaymentType', 'Institutional Expense Payment') },
                { value: 'JV', label: t('journalEntryType', 'Journal Adjustment Entry') },
                { value: 'CV', label: t('contraTransferType', 'Cash & Bank Contra Transfer') },
              ]}
              size="sm"
            />
          </div>
        }
        secondaryRow={
          <div className="max-w-xs">
            <CustomSelect
              label={t('status', 'Status')}
              value={statusFilter}
              onChange={(val: string) => setStatusFilter(val || 'ALL')}
              options={[
                { value: 'ALL', label: t('allStatuses', 'All Statuses') },
                { value: 'DRAFT', label: t('statusDraftPending', 'Draft (Pending Approval)') },
                { value: 'POSTED', label: t('statusPosted', 'Posted') },
                { value: 'REVERSED', label: t('statusReversed', 'Reversed') },
                { value: 'CANCELLED', label: t('statusCancelled', 'Cancelled') },
              ]}
              size="sm"
            />
          </div>
        }
        hasActiveFilters={Boolean(
          typeFilter !== 'ALL' || statusFilter !== 'ALL' || searchQuery || startDate || endDate
        )}
        onResetFilters={() => {
          setTypeFilter('ALL');
          setStatusFilter('ALL');
          setSearchQuery('');
          setStartDate('');
          setEndDate('');
        }}
        onRefresh={onRefresh}
        isRefreshing={loading}
        footerActions={
          <div className="flex flex-wrap items-center gap-2">
            {onOpenRecordIncome && (
              <CustomButton
                size="sm"
                variant="sub"
                icon={BanknotesIcon}
                onClick={onOpenRecordIncome}
              >
                {t('recordIncomeBtn', 'Record Income')}
              </CustomButton>
            )}
            {onOpenRecordExpense && (
              <CustomButton
                size="sm"
                variant="sub"
                icon={TrendingDownIcon}
                onClick={onOpenRecordExpense}
              >
                {t('recordExpenseBtn', 'Record Expense')}
              </CustomButton>
            )}
            {onReconcileBalances && (
              <CustomButton
                size="sm"
                variant="sub"
                icon={RefreshIcon}
                loading={reconciling}
                onClick={handleReconcile}
              >
                {t('reconcileBalancesBtn', 'Reconcile Balances')}
              </CustomButton>
            )}
            <CustomButton
              size="sm"
              variant="primary"
              icon={PlusIcon}
              onClick={onOpenCreateVoucher}
            >
              {t('newVoucher', 'Create Voucher')}
            </CustomButton>
          </div>
        }
      />

      {loading ? (
        <FinanceSkeleton compact />
      ) : filteredVouchers.length === 0 ? (
        <EmptyState
          icon={ScaleIcon}
          title={t('noRecordsFound', 'No vouchers posted yet')}
          description={t(
            'voucherEmptyDesc',
            'Create a balanced double-entry Journal, Payment, Receipt, or Contra voucher.'
          )}
        />
      ) : (
        <div className="space-y-4">
          <DataTable data={paginatedVouchers} columns={columns} rowKey="id" />
          <Pagination
            currentPage={currentPage}
            totalItems={filteredVouchers.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setCurrentPage(1);
            }}
            itemLabel={t('vouchers', 'vouchers')}
          />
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
