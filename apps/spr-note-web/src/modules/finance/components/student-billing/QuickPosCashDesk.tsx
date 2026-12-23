import React, { useState, useMemo, useEffect, useCallback } from 'react';
import apiClient from '@/api/axios';
import AutoSaveBadge from '@/components/ui/AutoSaveBadge';
import CustomButton from '@/components/ui/CustomButton';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import EmptyState from '@/components/ui/EmptyState';
import {
  BanknotesIcon,
  InvoiceIcon,
  LockClosedIcon,
  PrinterIcon,
  ShieldCheckIcon,
  SearchIcon,
} from '@/components/ui/Icons';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { useFinanceAutoSave } from '../../hooks';
import { useFinanceTranslation } from '../../locales';
import type { StudentInvoice, MoneyReceipt, PaymentMethod } from '../../types';

interface StudentOptionRaw {
  id: string;
  name_en?: string;
  name_bn?: string;
  uniq_id?: string;
  roll?: number;
  class_name?: string;
}

interface QuickPosCashDeskProps {
  invoices: StudentInvoice[];
  receipts?: MoneyReceipt[];
  preselectedInvoice?: StudentInvoice | null;
  onCollectPayment: (payload: {
    student_id: string;
    amount_paid: number | string;
    payment_method: string;
    invoice_id?: string;
    cashier_shift?: string;
    remarks?: string;
  }) => Promise<MoneyReceipt>;
  onOpenReceiptPrint: (receipt: MoneyReceipt) => void;
  onOpenAllReceiptsDrawer?: () => void;
}

export const QuickPosCashDesk: React.FC<QuickPosCashDeskProps> = ({
  invoices,
  receipts = [],
  preselectedInvoice = null,
  onCollectPayment,
  onOpenReceiptPrint,
  onOpenAllReceiptsDrawer,
}) => {
  const { t, formatNumber } = useFinanceTranslation();
  const { showToast } = useToast() as any;
  const { activeTenantId } = useTenant() as any;

  const [students, setStudents] = useState<StudentOptionRaw[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>('');
  const [amountPaid, setAmountPaid] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  const [cashierShift, setCashierShift] = useState<string>('Morning');
  const [remarks, setRemarks] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [lastReceipt, setLastReceipt] = useState<MoneyReceipt | null>(null);

  const recentReceipts = useMemo(() => {
    const list = [...receipts];
    list.sort((a, b) => {
      const timeA = new Date(a.created_at || a.payment_date || 0).getTime() || 0;
      const timeB = new Date(b.created_at || b.payment_date || 0).getTime() || 0;
      if (timeB !== timeA) return timeB - timeA;
      return String(b.receipt_number || '').localeCompare(String(a.receipt_number || ''));
    });
    return list;
  }, [receipts]);

  const displayedReceipt = lastReceipt || recentReceipts[0] || null;

  const posDraft = useMemo(
    () => ({
      selectedStudentId,
      selectedInvoiceId,
      amountPaid,
      paymentMethod,
      cashierShift,
      remarks,
    }),
    [selectedStudentId, selectedInvoiceId, amountPaid, paymentMethod, cashierShift, remarks]
  );

  const restorePosDraft = useCallback(
    (updater: (prev: typeof posDraft) => typeof posDraft) => {
      const next = updater(posDraft);
      if (next.selectedStudentId !== undefined) setSelectedStudentId(next.selectedStudentId);
      if (next.selectedInvoiceId !== undefined) setSelectedInvoiceId(next.selectedInvoiceId);
      if (next.amountPaid !== undefined) setAmountPaid(next.amountPaid);
      if (next.paymentMethod !== undefined) setPaymentMethod(next.paymentMethod);
      if (next.cashierShift !== undefined) setCashierShift(next.cashierShift);
      if (next.remarks !== undefined) setRemarks(next.remarks);
    },
    [posDraft]
  );

  const autoSave = useFinanceAutoSave({
    formData: posDraft,
    setFormData: restorePosDraft,
    formKey: 'pos_cash_desk',
    autoRestore: !preselectedInvoice,
  });

  useEffect(() => {
    let active = true;
    apiClient
      .get('/api/v1/students/', { params: { all: true, page_size: 500 } })
      .then((res) => {
        if (!active) return;
        const raw = Array.isArray(res.data) ? res.data : res.data?.results || [];
        setStudents(raw);
      })
      .catch(() => {
        if (active) setStudents([]);
      });
    return () => {
      active = false;
    };
  }, [activeTenantId]);

  useEffect(() => {
    if (preselectedInvoice) {
      setSelectedStudentId(preselectedInvoice.student);
      setSelectedInvoiceId(preselectedInvoice.id);
      setAmountPaid(String(preselectedInvoice.due_amount || preselectedInvoice.total_payable || ''));
    }
  }, [preselectedInvoice]);

  const studentOptions = useMemo(() => {
    const map = new Map<string, { value: string; label: string; description?: string }>();
    students.forEach((s) => {
      map.set(s.id, {
        value: s.id,
        label: s.name_en || s.name_bn || s.uniq_id || 'Student',
        description: [s.uniq_id, s.class_name].filter(Boolean).join(' • '),
      });
    });
    invoices.forEach((inv) => {
      if (inv.student && !map.has(inv.student)) {
        map.set(inv.student, {
          value: inv.student,
          label: inv.student_name || inv.student_uniq_id || 'Student',
          description: [inv.student_uniq_id, inv.class_name].filter(Boolean).join(' • '),
        });
      }
    });
    return Array.from(map.values());
  }, [students, invoices]);

  const pendingStudentInvoices = useMemo(() => {
    if (!selectedStudentId) return [];
    return invoices.filter(
      (inv) =>
        inv.student === selectedStudentId &&
        ['UNPAID', 'PARTIAL', 'OVERDUE'].includes(inv.status) &&
        Number(inv.due_amount || 0) > 0
    );
  }, [invoices, selectedStudentId]);

  const selectedInvoice = useMemo(
    () => invoices.find((inv) => inv.id === selectedInvoiceId) || null,
    [invoices, selectedInvoiceId]
  );

  const invoiceOptions = useMemo(
    () => [
      { value: '', label: 'Advance / Direct Deposit (No Invoice Link)' },
      ...pendingStudentInvoices.map((inv) => ({
        value: inv.id,
        label: `${inv.invoice_number} • ${inv.billing_month}`,
        description: `Due: ৳ ${formatNumber(Number(inv.due_amount || 0))}`,
      })),
    ],
    [pendingStudentInvoices, formatNumber]
  );

  const methodOptions = useMemo(
    () => [
      { value: 'CASH', label: 'Cash Counter' },
      { value: 'BANK', label: 'Bank Deposit / Transfer' },
      { value: 'BKASH', label: 'bKash Merchant' },
      { value: 'NAGAD', label: 'Nagad Pay' },
      { value: 'CARD', label: 'POS Card / Debit' },
    ],
    []
  );

  const handleSelectStudent = (id: string) => {
    setSelectedStudentId(id);
    const firstPending = invoices.find(
      (inv) => inv.student === id && ['UNPAID', 'PARTIAL', 'OVERDUE'].includes(inv.status)
    );
    if (firstPending) {
      setSelectedInvoiceId(firstPending.id);
      setAmountPaid(String(firstPending.due_amount || ''));
    } else {
      setSelectedInvoiceId('');
      setAmountPaid('');
    }
  };

  const handleSelectInvoice = (invId: string) => {
    setSelectedInvoiceId(invId);
    const inv = invoices.find((i) => i.id === invId);
    if (inv) {
      setAmountPaid(String(inv.due_amount || inv.total_payable || ''));
    }
  };

  const handleCollect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentId) {
      showToast(t('selectStudentPlaceholder', 'Select student...'), 'error');
      return;
    }
    const parsedAmt = parseFloat(amountPaid);
    if (Number.isNaN(parsedAmt) || parsedAmt <= 0) {
      showToast('Enter a valid collection amount', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const receipt = await onCollectPayment({
        student_id: selectedStudentId,
        amount_paid: parsedAmt,
        payment_method: paymentMethod,
        invoice_id: selectedInvoiceId || undefined,
        cashier_shift: cashierShift || undefined,
        remarks: remarks || undefined,
      });
      setLastReceipt(receipt);
      autoSave.clearDraft();
      showToast(t('collectionSuccess', 'Payment collected and receipt generated'), 'success');
      setAmountPaid('');
      setSelectedInvoiceId('');
      setRemarks('');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Payment collection failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="@container grid grid-cols-1 @[920px]:grid-cols-12 gap-5">
      {/* POS Terminal Card */}
      <form
        onSubmit={handleCollect}
        className="@[920px]:col-span-7 p-5 rounded-3xl border-0 theme-bg-surface shadow-xs space-y-5"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl theme-bg-emerald-soft text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <BanknotesIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold theme-text-primary truncate">
                {t('quickPosCashier', 'Quick POS Cash Desk')}
              </h3>
              <p className="text-xs theme-text-secondary truncate">
                {t('quickPosDesc', 'Collect fees and auto-issue QR verified money receipts.')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <AutoSaveBadge status={autoSave.status} lastSavedAt={autoSave.lastSavedAt} size="sm" />
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl theme-bg-app text-[11px] font-semibold theme-text-secondary shrink-0">
              <ShieldCheckIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              POS Live
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
          <CustomSelect
            label={t('student', 'Student')}
            value={selectedStudentId}
            onChange={(val: string) => handleSelectStudent(val)}
            options={studentOptions}
            placeholder={t('selectStudentPlaceholder', 'Select student...')}
            searchable
            required
          />
          <CustomSelect
            label={t('invoices', 'Pending Invoice')}
            value={selectedInvoiceId}
            onChange={(val: string) => handleSelectInvoice(val)}
            options={invoiceOptions}
            disabled={!selectedStudentId}
            searchable
          />
        </div>

        {selectedInvoice && (
          <div className="p-3.5 rounded-2xl theme-bg-app flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5">
              <InvoiceIcon className="w-4 h-4 theme-accent shrink-0" />
              <div>
                <span className="font-bold theme-text-primary block">
                  {selectedInvoice.invoice_number} ({selectedInvoice.billing_month})
                </span>
                <span className="text-[11px] theme-text-secondary">
                  {t('dueDate', 'Due Date')}: {selectedInvoice.due_date}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-right">
                <span className="text-[10px] theme-text-secondary block">Total</span>
                <span className="font-mono font-semibold theme-text-primary">
                  ৳ {formatNumber(Number(selectedInvoice.total_payable || 0))}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[10px] theme-text-secondary block">{t('due', 'Due')}</span>
                <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                  ৳ {formatNumber(Number(selectedInvoice.due_amount || 0))}
                </span>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
          <CustomInput
            label={`${t('amount', 'Amount')} (৳)`}
            type="number"
            min="1"
            step="0.01"
            value={amountPaid}
            onChange={(val: string) => setAmountPaid(String(val ?? ''))}
            placeholder="0.00"
            required
          />
          <CustomSelect
            label={t('paymentMethod', 'Payment Method')}
            value={paymentMethod}
            onChange={(val: string) => setPaymentMethod(val as PaymentMethod)}
            options={methodOptions}
          />
        </div>

        <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4 items-end">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold theme-text-secondary">
                {t('transactionRef', 'Transaction Ref / TrxID')}
              </label>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold theme-bg-accent-soft theme-accent">
                <LockClosedIcon className="w-3 h-3" />
                {t('serverGeneratedBadge', 'System TrxID')}
              </span>
            </div>
            <div className="min-h-[42px] px-3.5 py-2.5 rounded-2xl theme-bg-app flex items-center gap-2 select-none">
              <LockClosedIcon className="w-4 h-4 theme-text-secondary shrink-0" />
              <span className="text-xs font-mono theme-text-secondary truncate">
                {lastReceipt?.transaction_ref ||
                  t('autoGeneratedByServer', 'Auto-generated by server upon payment')}
              </span>
            </div>
          </div>
          <CustomInput
            label={t('cashier', 'Cashier Shift')}
            value={cashierShift}
            onChange={(val: string) => setCashierShift(String(val ?? ''))}
            placeholder="Morning / Evening"
          />
        </div>

        <CustomInput
          label={t('narration', 'Remarks / Memo')}
          value={remarks}
          onChange={(val: string) => setRemarks(String(val ?? ''))}
          placeholder="Optional payment note..."
        />

        <div className="flex justify-end pt-1">
          <CustomButton
            type="submit"
            variant="primary"
            icon={BanknotesIcon}
            loading={submitting}
            disabled={!selectedStudentId || !amountPaid}
          >
            {t('collectPaymentTitle', 'Collect & Issue Receipt')}
          </CustomButton>
        </div>
      </form>

      {/* Live Receipt Preview / Summary Card */}
      <div className="@[920px]:col-span-5 p-5 rounded-3xl border-0 theme-bg-surface shadow-xs flex flex-col justify-between gap-4">
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 min-w-0">
              <h4 className="text-sm font-bold theme-text-primary truncate">
                {t('receipts', 'Money Receipts')}
              </h4>
              {displayedReceipt && (
                <span className="text-[11px] font-mono font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                  {displayedReceipt.receipt_number}
                </span>
              )}
            </div>
            {onOpenAllReceiptsDrawer && (
              <CustomButton
                type="button"
                size="xs"
                variant="sub"
                icon={InvoiceIcon}
                onClick={onOpenAllReceiptsDrawer}
              >
                {`${t('viewAllReceipts', 'All Receipts')} (${formatNumber(recentReceipts.length)})`}
              </CustomButton>
            )}
          </div>

          {displayedReceipt ? (
            <div className="p-4 rounded-2xl theme-bg-app space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="theme-text-secondary">{t('student', 'Student')}</span>
                <span className="font-bold theme-text-primary">{displayedReceipt.student_name}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="theme-text-secondary">{t('paymentMethod', 'Payment Method')}</span>
                <span className="font-semibold theme-text-primary">{displayedReceipt.payment_method}</span>
              </div>
              {displayedReceipt.transaction_ref && (
                <div className="flex items-center justify-between">
                  <span className="theme-text-secondary">
                    {t('transactionRef', 'Transaction Ref / TrxID')}
                  </span>
                  <span className="font-mono font-bold theme-accent">
                    {displayedReceipt.transaction_ref}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="theme-text-secondary">{t('paid', 'Paid')}</span>
                <span className="text-base font-bold font-mono text-emerald-600 dark:text-emerald-400">
                  ৳ {formatNumber(Number(displayedReceipt.amount_paid || 0))}
                </span>
              </div>
              <div className="flex items-center justify-between pt-2">
                <span className="text-[10px] font-mono theme-text-secondary truncate max-w-[200px]">
                  {displayedReceipt.security_hash}
                </span>
                <span className="text-[11px] theme-text-secondary">{displayedReceipt.payment_date}</span>
              </div>
            </div>
          ) : (
            <EmptyState
              icon={SearchIcon}
              title={t('receipts', 'Ready for Collection')}
              description="Select a student and submit payment to generate a verified receipt slip."
            />
          )}
        </div>

        <div className="flex flex-col gap-2">
          {displayedReceipt && (
            <CustomButton
              variant="secondary"
              icon={PrinterIcon}
              fullWidth
              onClick={() => onOpenReceiptPrint(displayedReceipt)}
            >
              {t('printReceipt', 'Print Receipt')}
            </CustomButton>
          )}
          {onOpenAllReceiptsDrawer && recentReceipts.length > 0 && (
            <CustomButton
              type="button"
              variant="ghost"
              size="sm"
              icon={InvoiceIcon}
              fullWidth
              onClick={onOpenAllReceiptsDrawer}
            >
              {`${t('receipts', 'Money Receipts')} (${formatNumber(recentReceipts.length)})`}
            </CustomButton>
          )}
        </div>
      </div>
    </div>
  );
};
