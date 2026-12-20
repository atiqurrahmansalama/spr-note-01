import React, { useState, useMemo } from 'react';
import FilterBox from '@/components/ui/FilterBox';
import DataTable, { type Column } from '@/components/ui/DataTable';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomButton from '@/components/ui/CustomButton';
import SegmentedSwitch from '@/components/ui/SegmentedSwitch';
import EmptyState from '@/components/ui/EmptyState';
import { ConfirmModal } from '@/components/ui/Modal';
import {
  BanknotesIcon,
  InvoiceIcon,
  PrinterIcon,
  SearchIcon,
  BanIcon,
  ReceiptPercentIcon,
  PlusIcon,
} from '@/components/ui/Icons';
import { useToast } from '@/context/ToastContext';
import { useFinanceTranslation } from '../../locales';
import { FinanceSkeleton } from '../FinanceSkeleton';
import type { StudentInvoice, MoneyReceipt, StudentFeeWaiver, InvoiceStatus } from '../../types';

interface StudentBillingDeskProps {
  invoices: StudentInvoice[];
  receipts: MoneyReceipt[];
  waivers: StudentFeeWaiver[];
  loading?: boolean;
  onRefresh: () => void;
  onOpenLedger: (studentId: string, studentName: string) => void;
  onOpenCollect: (invoice: StudentInvoice) => void;
  onOpenBatchBilling: () => void;
  onOpenGrantWaiver: () => void;
  onPrintReceipt: (receipt: MoneyReceipt) => void;
  onCancelReceipt: (receiptId: string, reason?: string) => Promise<unknown>;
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
  waivers,
  loading = false,
  onRefresh,
  onOpenLedger,
  onOpenCollect,
  onOpenBatchBilling,
  onOpenGrantWaiver,
  onPrintReceipt,
  onCancelReceipt,
}) => {
  const { t, formatNumber } = useFinanceTranslation();
  const { showToast } = useToast() as any;

  const [subView, setSubView] = useState<'invoices' | 'receipts' | 'waivers'>('invoices');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [cancelTarget, setCancelTarget] = useState<MoneyReceipt | null>(null);
  const [cancelling, setCancelling] = useState<boolean>(false);

  const filteredInvoices = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return invoices.filter((inv) => {
      const matchesStatus = statusFilter === 'ALL' || inv.status === statusFilter;
      const matchesSearch =
        !q ||
        (inv.student_name || '').toLowerCase().includes(q) ||
        (inv.student_uniq_id || '').toLowerCase().includes(q) ||
        (inv.invoice_number || '').toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [invoices, statusFilter, searchTerm]);

  const filteredReceipts = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return receipts.filter((r) => {
      const matchesStatus = statusFilter === 'ALL' || r.status === statusFilter;
      const matchesSearch =
        !q ||
        (r.student_name || '').toLowerCase().includes(q) ||
        (r.student_uniq_id || '').toLowerCase().includes(q) ||
        (r.receipt_number || '').toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [receipts, statusFilter, searchTerm]);

  const filteredWaivers = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return waivers.filter(
      (w) =>
        !q ||
        (w.student_name || '').toLowerCase().includes(q) ||
        (w.fee_head_name || '').toLowerCase().includes(q) ||
        (w.reason || '').toLowerCase().includes(q)
    );
  }, [waivers, searchTerm]);

  const statusOptions = useMemo(() => {
    if (subView === 'receipts') {
      return [
        { value: 'ALL', label: t('allStatuses', 'All Statuses') },
        { value: 'VALID', label: 'Valid' },
        { value: 'CANCELLED', label: 'Cancelled' },
      ];
    }
    return [
      { value: 'ALL', label: t('allStatuses', 'All Statuses') },
      { value: 'UNPAID', label: 'Unpaid' },
      { value: 'PARTIAL', label: 'Partial' },
      { value: 'OVERDUE', label: 'Overdue' },
      { value: 'PAID', label: 'Paid' },
      { value: 'WAIVED', label: 'Waived' },
    ];
  }, [subView, t]);

  const handleConfirmCancelReceipt = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await onCancelReceipt(cancelTarget.id, 'Cancelled from billing desk');
      showToast(t('receiptCancelled', 'Receipt cancelled and balances adjusted'), 'success');
      setCancelTarget(null);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to cancel receipt', 'error');
    } finally {
      setCancelling(false);
    }
  };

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
          <div className="flex items-center justify-end gap-2">
            {inv.status !== 'PAID' && Number(inv.due_amount || 0) > 0 && (
              <CustomButton
                size="xs"
                variant="primary"
                icon={BanknotesIcon}
                onClick={() => onOpenCollect(inv)}
              >
                {t('collectFee', 'Collect')}
              </CustomButton>
            )}
            <CustomButton
              size="xs"
              variant="sub"
              onClick={() => onOpenLedger(inv.student, inv.student_name || 'Student')}
            >
              Ledger
            </CustomButton>
          </div>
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
        header: t('paymentMethod', 'Method'),
        render: (rec) => (
          <span className="text-xs theme-text-secondary">
            {rec.payment_method}
            {rec.transaction_ref ? ` (${rec.transaction_ref})` : ''}
          </span>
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
          <div className="flex items-center justify-end gap-2">
            <CustomButton
              size="xs"
              variant="sub"
              icon={PrinterIcon}
              onClick={() => onPrintReceipt(rec)}
            >
              {t('printReceipt', 'Print')}
            </CustomButton>
            {rec.status === 'VALID' && (
              <CustomButton
                size="xs"
                variant="danger"
                icon={BanIcon}
                onClick={() => setCancelTarget(rec)}
              >
                {t('cancelReceipt', 'Cancel')}
              </CustomButton>
            )}
          </div>
        ),
      },
    ],
    [t, formatNumber, onPrintReceipt]
  );

  const waiverColumns: Column<StudentFeeWaiver>[] = useMemo(
    () => [
      {
        key: 'student_name',
        header: t('student', 'Student'),
        render: (w) => (
          <div>
            <span className="font-semibold theme-text-primary block">
              {w.student_name || w.student}
            </span>
            <span className="text-[11px] theme-text-secondary">{w.reason}</span>
          </div>
        ),
      },
      {
        key: 'fee_head_name',
        header: t('feeHeads', 'Fee Head'),
        render: (w) => (
          <span className="text-xs theme-text-secondary">
            {w.fee_head_name || 'All Tuition Fees'}
          </span>
        ),
      },
      {
        key: 'discount_value',
        header: t('amount', 'Waiver'),
        align: 'right',
        render: (w) => (
          <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
            {w.waiver_type === 'PERCENTAGE'
              ? `${formatNumber(Number(w.discount_value || 0))}%`
              : `৳ ${formatNumber(Number(w.discount_value || 0))}`}
          </span>
        ),
      },
      {
        key: 'valid_from',
        header: t('voucherDate', 'Effective'),
        render: (w) => <span className="text-xs theme-text-secondary">{w.valid_from}</span>,
      },
    ],
    [t, formatNumber]
  );

  const hasFilters = Boolean(searchTerm || statusFilter !== 'ALL');

  return (
    <div className="@container space-y-4">
      <FilterBox
        primaryRow={
          <div className="grid grid-cols-1 @[580px]:grid-cols-3 gap-3 items-end">
            <CustomInput
              label={t('searchPlaceholder', 'Search')}
              icon={SearchIcon}
              value={searchTerm}
              onChange={(val: string) => setSearchTerm(String(val ?? ''))}
              placeholder={t('searchPlaceholder', 'Search student, invoice #, or receipt...')}
            />
            {subView !== 'waivers' && (
              <CustomSelect
                label={t('status', 'Status')}
                value={statusFilter}
                onChange={(val: string) => setStatusFilter(val || 'ALL')}
                options={statusOptions}
              />
            )}
            <div className="flex items-end">
              <SegmentedSwitch
                value={subView}
                onChange={(val: any) => {
                  setSubView(val);
                  setStatusFilter('ALL');
                }}
                options={[
                  { value: 'invoices', label: `${t('invoices', 'Invoices')} (${invoices.length})` },
                  { value: 'receipts', label: `${t('receipts', 'Receipts')} (${receipts.length})` },
                  { value: 'waivers', label: `${t('waivers', 'Waivers')} (${waivers.length})` },
                ]}
              />
            </div>
          </div>
        }
        hasActiveFilters={hasFilters}
        onResetFilters={() => {
          setSearchTerm('');
          setStatusFilter('ALL');
        }}
        onRefresh={onRefresh}
        isRefreshing={loading}
        footerActions={
          <div className="flex items-center gap-2 flex-wrap">
            <CustomButton
              size="sm"
              variant="primary"
              icon={PlusIcon}
              onClick={onOpenBatchBilling}
            >
              {t('batchInvoicing', 'Batch Invoicing')}
            </CustomButton>
            <CustomButton
              size="sm"
              variant="sub"
              icon={ReceiptPercentIcon}
              onClick={onOpenGrantWaiver}
            >
              {t('grantWaiver', 'Grant Waiver')}
            </CustomButton>
          </div>
        }
      />

      {loading ? (
        <FinanceSkeleton compact />
      ) : subView === 'invoices' ? (
        filteredInvoices.length === 0 ? (
          <EmptyState
            icon={InvoiceIcon}
            title={t('noRecordsFound', 'No invoices found')}
            description={t('batchInvoicing', 'Run batch invoicing to generate student fee bills.')}
          />
        ) : (
          <div className="rounded-3xl theme-bg-surface border-0 shadow-xs overflow-hidden p-2">
            <DataTable data={filteredInvoices} columns={invoiceColumns} rowKey="id" />
          </div>
        )
      ) : subView === 'receipts' ? (
        filteredReceipts.length === 0 ? (
          <EmptyState
            icon={BanknotesIcon}
            title={t('noRecordsFound', 'No receipts recorded yet')}
            description="Collected payments appear here with QR print & audit logs."
          />
        ) : (
          <div className="rounded-3xl theme-bg-surface border-0 shadow-xs overflow-hidden p-2">
            <DataTable data={filteredReceipts} columns={receiptColumns} rowKey="id" />
          </div>
        )
      ) : filteredWaivers.length === 0 ? (
        <EmptyState
          icon={ReceiptPercentIcon}
          title={t('noRecordsFound', 'No scholarships or waivers found')}
          description="Grant student concessions or sibling waivers using the action button above."
        />
      ) : (
        <div className="rounded-3xl theme-bg-surface border-0 shadow-xs overflow-hidden p-2">
          <DataTable data={filteredWaivers} columns={waiverColumns} rowKey="id" />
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
    </div>
  );
};
