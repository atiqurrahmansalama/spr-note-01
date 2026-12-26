import React, { useState, useMemo } from 'react';
import ActionMenu from '@/components/ui/ActionMenu';
import FilterBox from '@/components/ui/FilterBox';
import DataTable, { type Column } from '@/components/ui/DataTable';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomButton from '@/components/ui/CustomButton';
import ViewModeToggle from '@/components/ui/ViewModeToggle';
import EmptyState from '@/components/ui/EmptyState';
import Pagination from '@/components/ui/Pagination';
import QrCodeBadge from '@/components/common/QrCodeBadge';
import { ConfirmModal } from '@/components/ui/Modal';
import {
  BanknotesIcon,
  InvoiceIcon,
  PrinterIcon,
  BanIcon,
  UndoIcon,
} from '@/components/ui/Icons';
import { useTenant } from '@/context/TenantContext';
import { financePoliciesStore } from '@/stores/financePoliciesStore';
import { useToast } from '@/context/ToastContext';
import { useFinanceTranslation } from '../../locales';
import { FinanceSkeleton } from '../FinanceSkeleton';
import { mapVoucherToReceiptItem } from './PosMoneyReceiptsDrawer';
import type {
  StudentInvoice,
  MoneyReceipt,
  FinancialVoucher,
  InvoiceStatus,
} from '../../types';

interface StudentBillingDeskProps {
  invoices: StudentInvoice[];
  receipts: MoneyReceipt[];
  vouchers?: FinancialVoucher[];
  loading?: boolean;
  onRefresh: () => void;
  onOpenLedger: (studentId: string, studentName: string) => void;
  onOpenCollect: (invoice: StudentInvoice) => void;
  onOpenBatchBilling: () => void;
  onPrintReceipt: (receipt: MoneyReceipt) => void;
  onCancelReceipt: (receiptId: string, reason?: string) => Promise<unknown>;
  onReverseIncomeVoucher?: (voucherId: string) => Promise<unknown>;
}

const INVOICE_BADGE_MAP: Record<string, string> = {
  PAID: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
  PARTIAL: 'bg-sky-500/12 text-sky-600 dark:text-sky-400',
  OVERDUE: 'bg-rose-500/12 text-rose-600 dark:text-rose-400',
  WAIVED: 'bg-purple-500/12 text-purple-600 dark:text-purple-400',
  UNPAID: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
};

export const StudentBillingDesk: React.FC<StudentBillingDeskProps> = ({
  invoices,
  receipts,
  vouchers = [],
  loading = false,
  onRefresh,
  onOpenLedger,
  onOpenCollect,
  onOpenBatchBilling,
  onPrintReceipt,
  onCancelReceipt,
  onReverseIncomeVoucher,
}) => {
  const { t, formatNumber } = useFinanceTranslation();
  const { showToast } = useToast() as any;
  const { activeTenantId } = useTenant() as any;
  const currencySymbol = financePoliciesStore.getPolicies(activeTenantId).currency_symbol || '৳';

  const [subView, setSubView] = useState<'income' | 'invoices' | 'receipts'>('receipts');
  const [receiptsViewMode, setReceiptsViewMode] = useState<'cards' | 'table'>('cards');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [cancelTarget, setCancelTarget] = useState<MoneyReceipt | null>(null);
  const [cancelling, setCancelling] = useState<boolean>(false);
  const [reverseTarget, setReverseTarget] = useState<FinancialVoucher | null>(null);
  const [reversing, setReversing] = useState<boolean>(false);

  const institutionalIncomeVouchers = useMemo(
    () =>
      vouchers.filter(
        (v) => v.voucher_type === 'RV' && !String(v.reference_no || '').startsWith('REC-')
      ),
    [vouchers]
  );

  const filteredIncomeVouchers = useMemo(() => {
    return institutionalIncomeVouchers.filter(
      (v) => statusFilter === 'ALL' || v.status === statusFilter
    );
  }, [institutionalIncomeVouchers, statusFilter]);

  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => statusFilter === 'ALL' || inv.status === statusFilter);
  }, [invoices, statusFilter]);

  const combinedReceipts = useMemo(() => {
    const donorReceipts = institutionalIncomeVouchers.map(mapVoucherToReceiptItem);
    const list = [...receipts, ...donorReceipts];
    list.sort((a, b) => {
      const timeA = new Date(a.created_at || a.payment_date || 0).getTime() || 0;
      const timeB = new Date(b.created_at || b.payment_date || 0).getTime() || 0;
      if (timeB !== timeA) return timeB - timeA;
      return String(b.receipt_number || '').localeCompare(String(a.receipt_number || ''));
    });
    return list;
  }, [receipts, institutionalIncomeVouchers]);

  const filteredReceipts = useMemo(() => {
    return combinedReceipts.filter((r) => statusFilter === 'ALL' || r.status === statusFilter);
  }, [combinedReceipts, statusFilter]);

  const statusOptions = useMemo(() => {
    if (subView === 'income') {
      return [
        { value: 'ALL', label: t('allStatuses', 'All Statuses') },
        { value: 'POSTED', label: t('statusPosted', 'Posted') },
        { value: 'REVERSED', label: t('statusReversed', 'Reversed') },
      ];
    }
    if (subView === 'receipts') {
      return [
        { value: 'ALL', label: t('allStatuses', 'All Statuses') },
        { value: 'VALID', label: t('statusValid', 'Valid') },
        { value: 'CANCELLED', label: t('statusCancelled', 'Cancelled') },
      ];
    }
    return [
      { value: 'ALL', label: t('allStatuses', 'All Statuses') },
      { value: 'UNPAID', label: t('statusUnpaid', 'Unpaid') },
      { value: 'PARTIAL', label: t('statusPartial', 'Partial') },
      { value: 'OVERDUE', label: t('statusOverdue', 'Overdue') },
      { value: 'PAID', label: t('statusPaid', 'Paid') },
      { value: 'WAIVED', label: t('statusWaived', 'Waived') },
    ];
  }, [subView, t]);

  const handleConfirmCancelReceipt = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await onCancelReceipt(cancelTarget.id, 'Cancelled from income desk');
      showToast(t('receiptCancelled', 'Receipt cancelled and balances adjusted'), 'success');
      setCancelTarget(null);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to cancel receipt', 'error');
    } finally {
      setCancelling(false);
    }
  };

  const handleConfirmReverseIncome = async () => {
    if (!reverseTarget || !onReverseIncomeVoucher) return;
    setReversing(true);
    try {
      await onReverseIncomeVoucher(reverseTarget.id);
      showToast(t('voucherReversed', 'Voucher reversed cleanly'), 'success');
      setReverseTarget(null);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to reverse voucher', 'error');
    } finally {
      setReversing(false);
    }
  };

  const incomeVoucherColumns: Column<FinancialVoucher>[] = useMemo(
    () => [
      {
        key: 'voucher_number',
        header: t('voucherNumber', 'Voucher #'),
        render: (v) => (
          <div>
            <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 block">
              {v.voucher_number}
            </span>
            <span className="text-[10px] theme-text-secondary">{v.date}</span>
          </div>
        ),
      },
      {
        key: 'category',
        header: t('incomeCategory', 'Income Category'),
        render: (v) => {
          const creditLeg = (v.entries || []).find((e) => e.entry_type === 'CREDIT');
          const debitLeg = (v.entries || []).find((e) => e.entry_type === 'DEBIT');
          return (
            <div>
              <span className="font-semibold theme-text-primary block">
                {creditLeg?.account_name || 'Institutional Revenue'}
              </span>
              <span className="text-[11px] theme-text-secondary">
                {debitLeg?.account_name || 'Cash / Bank'}
                {creditLeg?.fund_name ? ` • ${creditLeg.fund_name}` : ''}
              </span>
            </div>
          );
        },
      },
      {
        key: 'narration',
        header: t('narration', 'Source & Description'),
        render: (v) => (
          <div className="max-w-xs">
            <span className="text-xs theme-text-primary line-clamp-1">{v.narration}</span>
            {v.reference_no && (
              <span className="text-[10px] font-mono theme-text-secondary block">
                Ref: {v.reference_no}
              </span>
            )}
          </div>
        ),
      },
      {
        key: 'total_amount',
        header: t('amount', 'Amount'),
        align: 'right',
        render: (v) => (
          <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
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
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
              v.status === 'POSTED'
                ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                : 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
            }`}
          >
            {v.status}
          </span>
        ),
      },
      ...(onReverseIncomeVoucher
        ? [
            {
              key: 'action',
              header: t('action', 'Action'),
              align: 'right' as const,
              render: (v: FinancialVoucher) =>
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
                ) : (
                  <span className="text-[11px] theme-text-secondary">—</span>
                ),
            },
          ]
        : []),
    ],
    [t, formatNumber, onReverseIncomeVoucher]
  );

  const invoiceColumns: Column<StudentInvoice>[] = useMemo(
    () => [
      {
        key: 'invoice_number',
        header: t('invoiceNumber', 'Invoice #'),
        render: (inv) => (
          <div>
            <span className="font-mono font-bold theme-accent block">{inv.invoice_number}</span>
            <span className="text-[10px] theme-text-secondary">{inv.billing_month}</span>
          </div>
        ),
      },
      {
        key: 'student_name',
        header: t('student', 'Student'),
        render: (inv) => (
          <div>
            <button
              type="button"
              onClick={() => onOpenLedger(inv.student, inv.student_name || 'Student')}
              className="font-semibold theme-text-primary hover:theme-accent text-left block cursor-pointer"
            >
              {inv.student_name || inv.student_uniq_id}
            </button>
            <span className="text-[11px] theme-text-secondary">
              {[inv.student_uniq_id, inv.class_name].filter(Boolean).join(' • ')}
            </span>
          </div>
        ),
      },
      {
        key: 'total_payable',
        header: t('amount', 'Payable'),
        align: 'right',
        render: (inv) => (
          <span className="font-mono font-semibold theme-text-primary">
            ৳ {formatNumber(Number(inv.total_payable || 0))}
          </span>
        ),
      },
      {
        key: 'due_amount',
        header: t('due', 'Due'),
        align: 'right',
        render: (inv) => (
          <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
            ৳ {formatNumber(Number(inv.due_amount || 0))}
          </span>
        ),
      },
      {
        key: 'status',
        header: t('status', 'Status'),
        align: 'center',
        render: (inv) => (
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
              INVOICE_BADGE_MAP[inv.status as InvoiceStatus] || INVOICE_BADGE_MAP.UNPAID
            }`}
          >
            {inv.status}
          </span>
        ),
      },
      {
        key: 'action',
        header: t('action', 'Action'),
        align: 'right',
        render: (inv) => (
          <ActionMenu
            items={[
              {
                label: t('collectFee', 'Collect'),
                icon: BanknotesIcon,
                hidden: inv.status === 'PAID' || Number(inv.due_amount || 0) <= 0,
                onClick: () => onOpenCollect(inv),
              },
              {
                label: t('studentLedger', 'Student Ledger'),
                icon: InvoiceIcon,
                onClick: () => onOpenLedger(inv.student, inv.student_name || 'Student'),
              },
            ]}
          />
        ),
      },
    ],
    [t, formatNumber, onOpenCollect, onOpenLedger]
  );

  const receiptColumns: Column<MoneyReceipt>[] = useMemo(
    () => [
      {
        key: 'receipt_number',
        header: t('receiptNumber', 'Receipt #'),
        render: (rec) => (
          <div>
            <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 block">
              {rec.receipt_number}
            </span>
            <span className="text-[10px] theme-text-secondary">{rec.payment_date}</span>
          </div>
        ),
      },
      {
        key: 'student_name',
        header: t('student', 'Student'),
        render: (rec) => (
          <div>
            <span className="font-semibold theme-text-primary block">{rec.student_name}</span>
            <span className="text-[11px] theme-text-secondary">{rec.student_uniq_id}</span>
          </div>
        ),
      },
      {
        key: 'payment_method',
        header: t('paymentMethod', 'Method & TrxID'),
        render: (rec) => (
          <div>
            <span className="text-xs font-semibold theme-text-primary block">
              {rec.payment_method}
            </span>
            {rec.transaction_ref && (
              <span className="text-[10px] font-mono theme-text-secondary">
                {rec.transaction_ref}
              </span>
            )}
          </div>
        ),
      },
      {
        key: 'amount_paid',
        header: t('paid', 'Paid'),
        align: 'right',
        render: (rec) => (
          <span className="font-mono font-bold theme-text-primary">
            ৳ {formatNumber(Number(rec.amount_paid || 0))}
          </span>
        ),
      },
      {
        key: 'status',
        header: t('status', 'Status'),
        align: 'center',
        render: (rec) => (
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
              rec.status === 'VALID'
                ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                : 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
            }`}
          >
            {rec.status}
          </span>
        ),
      },
      {
        key: 'action',
        header: t('action', 'Action'),
        align: 'right',
        render: (rec) => (
          <ActionMenu
            items={[
              {
                label: t('printReceipt', 'Print Receipt'),
                icon: PrinterIcon,
                onClick: () => onPrintReceipt(rec),
              },
              {
                label: t('cancelReceipt', 'Cancel Receipt'),
                icon: BanIcon,
                danger: true,
                hidden: rec.status !== 'VALID',
                onClick: () => setCancelTarget(rec),
              },
            ]}
          />
        ),
      },
    ],
    [t, formatNumber, onPrintReceipt]
  );

  const hasFilters = statusFilter !== 'ALL';

  const registerOptions = useMemo(
    () => [
      {
        value: 'receipts',
        label: `${t('receipts', 'Money Receipts')} (${combinedReceipts.length})`,
      },
      {
        value: 'income',
        label: `${t('otherIncomeLabel', 'Institutional Income')} (${institutionalIncomeVouchers.length})`,
      },
      {
        value: 'invoices',
        label: `${t('invoices', 'Invoices')} (${invoices.length})`,
      },
    ],
    [t, combinedReceipts.length, institutionalIncomeVouchers.length, invoices.length]
  );

  const activeTotalCount =
    subView === 'income'
      ? filteredIncomeVouchers.length
      : subView === 'invoices'
      ? filteredInvoices.length
      : filteredReceipts.length;

  const totalPages = Math.max(1, Math.ceil(activeTotalCount / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pageStart = (safePage - 1) * pageSize;

  const paginatedIncomeVouchers = useMemo(
    () => filteredIncomeVouchers.slice(pageStart, pageStart + pageSize),
    [filteredIncomeVouchers, pageStart, pageSize]
  );
  const paginatedInvoices = useMemo(
    () => filteredInvoices.slice(pageStart, pageStart + pageSize),
    [filteredInvoices, pageStart, pageSize]
  );
  const paginatedReceipts = useMemo(
    () => filteredReceipts.slice(pageStart, pageStart + pageSize),
    [filteredReceipts, pageStart, pageSize]
  );

  return (
    <div className="@container space-y-4">
      <FilterBox
        primaryRow={
          <div className="grid grid-cols-2 gap-2.5 @[520px]:gap-3 items-end">
            <div className="min-w-0">
              <CustomSelect
                label={t('registerTypeLabel', 'Register Type')}
                value={subView}
                onChange={(val: string) => {
                  setSubView((val as 'receipts' | 'income' | 'invoices') || 'receipts');
                  setStatusFilter('ALL');
                  setCurrentPage(1);
                }}
                options={registerOptions}
              />
            </div>
            <div className="min-w-0">
              <CustomSelect
                label={t('status', 'Status')}
                value={statusFilter}
                onChange={(val: string) => {
                  setStatusFilter(val || 'ALL');
                  setCurrentPage(1);
                }}
                options={statusOptions}
              />
            </div>
          </div>
        }
        hasActiveFilters={hasFilters}
        onResetFilters={() => {
          setStatusFilter('ALL');
          setCurrentPage(1);
        }}
        onRefresh={onRefresh}
        isRefreshing={loading}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {subView === 'receipts' ? (
            <ViewModeToggle
              viewMode={receiptsViewMode === 'cards' ? 'grid' : 'table'}
              onChange={(next) => setReceiptsViewMode(next === 'grid' ? 'cards' : 'table')}
              tableLabel={t('tableViewLabel', 'Table')}
              cardsLabel={t('cardViewLabel', 'Cards')}
              className="!py-1.5 !px-3 !rounded-xl"
            />
          ) : (
            <div />
          )}
          <CustomButton
            size="sm"
            variant="sub"
            icon={InvoiceIcon}
            onClick={onOpenBatchBilling}
          >
            {t('invoiceGeneratorAction', 'Single / Batch Invoice')}
          </CustomButton>
        </div>
      </FilterBox>

      {loading ? (
        <FinanceSkeleton compact />
      ) : subView === 'income' ? (
        filteredIncomeVouchers.length === 0 ? (
          <EmptyState
            icon={BanknotesIcon}
            title={t('noRecordsFound', 'No direct institutional income entries yet')}
            description={t(
              'otherIncomeEmptyDesc',
              'Record donations, grants, Zakat/Sadaqah, canteen, or miscellaneous income via Quick POS.'
            )}
          />
        ) : (
          <div className="space-y-4">
            <DataTable data={paginatedIncomeVouchers} columns={incomeVoucherColumns} rowKey="id" />
            <Pagination
              currentPage={safePage}
              totalItems={filteredIncomeVouchers.length}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={(nextSize) => {
                setPageSize(nextSize);
                setCurrentPage(1);
              }}
              itemLabel={t('vouchers', 'entries')}
            />
          </div>
        )
      ) : subView === 'invoices' ? (
        filteredInvoices.length === 0 ? (
          <EmptyState
            icon={InvoiceIcon}
            title={t('noRecordsFound', 'No invoices found')}
            description={t('batchInvoicing', 'Generate single or batch student fee invoices.')}
          />
        ) : (
          <div className="space-y-4">
            <DataTable data={paginatedInvoices} columns={invoiceColumns} rowKey="id" />
            <Pagination
              currentPage={safePage}
              totalItems={filteredInvoices.length}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={(nextSize) => {
                setPageSize(nextSize);
                setCurrentPage(1);
              }}
              itemLabel={t('invoices', 'invoices')}
            />
          </div>
        )
      ) : filteredReceipts.length === 0 ? (
        <EmptyState
          icon={BanknotesIcon}
          title={t('noReceiptsFoundTitle', 'No receipts recorded yet')}
          description={t(
            'receiptsEmptyDesc',
            'Collected payments appear here with QR print & audit logs.'
          )}
        />
      ) : (
        <div className="space-y-4">
          {receiptsViewMode === 'cards' ? (
            <div className="grid grid-cols-1 @[640px]:grid-cols-2 @[1060px]:grid-cols-3 gap-4">
              {paginatedReceipts.map((rec, idx) => {
                const payerLabel = rec.donor_name || rec.student_name || rec.student_uniq_id || 'Payer';
                const isDonor = rec.payer_type === 'DONOR';
                const qrToken = rec.qr_verification_token || rec.receipt_number || rec.id;
                const verificationUrl = `${
                  typeof window !== 'undefined' ? window.location.origin : ''
                }/verify-receipt/${rec.receipt_number}?token=${qrToken}`;
                const serial = pageStart + idx + 1;

                return (
                  <article
                    key={rec.id || rec.receipt_number || idx}
                    className="p-4 rounded-3xl theme-bg-surface hover:theme-bg-elevated/40 border-0 shadow-xs flex flex-col justify-between gap-3 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <span className="w-7 h-7 rounded-xl theme-bg-app text-[11px] font-mono font-bold theme-accent flex items-center justify-center shrink-0">
                          #{formatNumber(serial)}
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
                          ...(!isDonor && rec.status === 'VALID'
                            ? [
                                {
                                  label: t('cancelReceipt', 'Cancel Receipt'),
                                  icon: BanIcon,
                                  danger: true,
                                  onClick: () => setCancelTarget(rec),
                                },
                              ]
                            : []),
                        ]}
                      />
                    </div>

                    <div className="p-3 rounded-2xl theme-bg-app grid grid-cols-2 gap-2.5 text-xs">
                      <div className="space-y-1 min-w-0">
                        {rec.student_uniq_id && (
                          <div className="text-[11px] theme-text-secondary truncate">
                            {rec.student_uniq_id}
                          </div>
                        )}
                        <div className="text-[11px] theme-text-secondary flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold theme-text-primary">{rec.payment_method}</span>
                          <span>·</span>
                          <span className="font-mono">{rec.payment_date}</span>
                        </div>
                      </div>
                      <div className="text-right space-y-1 shrink-0">
                        <span className="text-base font-mono font-extrabold text-emerald-600 dark:text-emerald-400 block">
                          {currencySymbol} {formatNumber(Number(rec.amount_paid || 0))}
                        </span>
                        {rec.transaction_ref && (
                          <span className="inline-block text-[10px] font-mono px-2 py-0.5 rounded-md theme-bg-surface theme-text-secondary">
                            {rec.transaction_ref}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col items-center gap-2 pt-1">
                      <div className="flex items-center justify-between gap-2 w-full">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                            isDonor
                              ? 'theme-bg-accent-soft theme-accent'
                              : 'bg-sky-500/12 text-sky-600 dark:text-sky-400'
                          }`}
                        >
                          {isDonor
                            ? t('donorModeLabel', 'Donor & General')
                            : t('studentFeeModeLabel', 'Student Fee')}
                        </span>
                        {rec.collected_by_name && (
                          <span className="text-[10px] theme-text-secondary truncate">
                            {t('cashier', 'Cashier')}: {rec.collected_by_name}
                          </span>
                        )}
                      </div>

                      <QrCodeBadge value={verificationUrl} size={136} showLabel={false} />
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <DataTable data={paginatedReceipts} columns={receiptColumns} rowKey="id" />
          )}
          <Pagination
            currentPage={safePage}
            totalItems={filteredReceipts.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setCurrentPage(1);
            }}
            itemLabel={t('receipts', 'receipts')}
          />
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleConfirmCancelReceipt}
        title={t('cancelReceipt', 'Cancel Receipt')}
        message={t('confirmCancelReceipt', 'Cancel this receipt and reverse its invoice allocation?')}
        confirmText={t('cancelReceipt', 'Cancel Receipt')}
        variant="danger"
        confirmLoading={cancelling}
      />

      <ConfirmModal
        isOpen={Boolean(reverseTarget)}
        onClose={() => setReverseTarget(null)}
        onConfirm={handleConfirmReverseIncome}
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
