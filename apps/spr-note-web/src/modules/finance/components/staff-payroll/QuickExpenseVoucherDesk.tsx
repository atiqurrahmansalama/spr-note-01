import React, { useState, useMemo, useEffect, useCallback } from 'react';
import AutoSaveBadge from '@/components/ui/AutoSaveBadge';
import CustomButton from '@/components/ui/CustomButton';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import ReusableCalendar from '@/components/common/ReusableCalendar';
import QrCodeBadge from '@/components/common/QrCodeBadge';
import {
  CalculatorIcon,
  LockClosedIcon,
  PlusIcon,
  PrinterIcon,
  ScaleIcon,
  ShieldCheckIcon,
  TrashIcon,
  TrendingDownIcon,
  UserIcon,
} from '@/components/ui/Icons';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { useAuth } from '@/context/AuthContext';
import { financePoliciesStore, type FinancePolicyConfig } from '@/stores/financePoliciesStore';
import { useFinanceAutoSave } from '../../hooks';
import { convertAmountToWords } from '../../utils/amountToWords';
import { useFinanceTranslation } from '../../locales';
import { mapExpenseVoucherToPrintItem } from './PosExpenseVouchersDrawer';
import type {
  ChartOfAccount,
  EntryType,
  FinancialVoucher,
  InstitutionalFund,
  MoneyReceipt,
  PaymentMethod,
} from '../../types';

export type ExpenseVoucherMode = 'PV' | 'CV' | 'JV';

interface JournalLineInput {
  id: string;
  account_id: string;
  entry_type: EntryType;
  amount: string;
  fund_id: string;
}

interface QuickExpenseVoucherDeskProps {
  scope?: 'expense' | 'ledger';
  vouchers?: FinancialVoucher[];
  accounts?: ChartOfAccount[];
  funds?: InstitutionalFund[];
  initialMode?: ExpenseVoucherMode;
  onCreateExpenseVoucher: (payload: Record<string, unknown>) => Promise<FinancialVoucher>;
  onOpenVoucherPrint: (voucherAsReceipt: MoneyReceipt) => void;
  onOpenAllVouchersDrawer?: () => void;
}

function generateVoucherTrxCode(mode: ExpenseVoucherMode, method: string, dateValue?: string, nonce = '01'): string {
  const map: Record<string, string> = {
    CASH: 'CSH',
    BANK: 'BNK',
    BKASH: 'BKS',
    NAGAD: 'NGD',
    CARD: 'CRD',
  };
  const code = mode === 'JV' ? 'JRN' : mode === 'CV' ? 'CNT' : map[method] || 'PAY';
  const cleanDate =
    dateValue && /^\d{4}-\d{2}-\d{2}$/.test(dateValue)
      ? dateValue.replace(/-/g, '')
      : new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `VCH-${code}-${cleanDate}-${nonce}`;
}

/**
 * Unified Expense, Contra & Double-Entry Journal Voucher Workspace.
 * Enforces internal control: no funds leave or transfer without an authorized voucher.
 */
export const QuickExpenseVoucherDesk: React.FC<QuickExpenseVoucherDeskProps> = ({
  scope = 'expense',
  vouchers = [],
  accounts = [],
  funds = [],
  initialMode,
  onCreateExpenseVoucher,
  onOpenVoucherPrint,
  onOpenAllVouchersDrawer,
}) => {
  const { t, formatNumber, language } = useFinanceTranslation();
  const { showToast } = useToast() as any;
  const {
    activeTenantId,
    activeTenant,
    currentInstitution,
    availableInstitutions,
    institutions,
  } = useTenant() as any;
  const { user } = useAuth() as any;

  const [policy, setPolicy] = useState<FinancePolicyConfig>(() =>
    financePoliciesStore.getPolicies(activeTenantId)
  );

  useEffect(() => {
    setPolicy(financePoliciesStore.getPolicies(activeTenantId));
    const onPolicyUpdated = (e: Event) => {
      const detail = (e as CustomEvent<FinancePolicyConfig>).detail;
      setPolicy(detail || financePoliciesStore.getPolicies(activeTenantId));
    };
    window.addEventListener('spr_finance_policies_updated', onPolicyUpdated);
    return () => window.removeEventListener('spr_finance_policies_updated', onPolicyUpdated);
  }, [activeTenantId]);

  const todayIso = new Date().toISOString().split('T')[0];
  const [trxNonce] = useState<string>(() =>
    Math.random().toString(36).slice(2, 6).toUpperCase()
  );

  const defaultModeForScope: ExpenseVoucherMode =
    scope === 'ledger' ? (initialMode === 'CV' ? 'CV' : 'JV') : 'PV';
  const [voucherMode, setVoucherMode] = useState<ExpenseVoucherMode>(defaultModeForScope);
  useEffect(() => {
    if (scope === 'expense') {
      setVoucherMode('PV');
    } else if (initialMode === 'CV' || initialMode === 'JV') {
      setVoucherMode(initialMode);
    } else {
      setVoucherMode('JV');
    }
  }, [scope, initialMode]);

  const [voucherDate, setVoucherDate] = useState<string>(todayIso);
  const [payeeName, setPayeeName] = useState<string>('');
  const [expenseAccountId, setExpenseAccountId] = useState<string>('');
  const [treasuryAccountId, setTreasuryAccountId] = useState<string>(
    () => financePoliciesStore.getPolicies(activeTenantId).default_treasury_account_id || ''
  );
  const [contraToAccountId, setContraToAccountId] = useState<string>('');
  const [fundId, setFundId] = useState<string>(
    () => financePoliciesStore.getPolicies(activeTenantId).default_fund_id || ''
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    () => financePoliciesStore.getPolicies(activeTenantId).default_payment_method || 'CASH'
  );
  const [amount, setAmount] = useState<string>('');
  const [remarks, setRemarks] = useState<string>('');
  const [journalLines, setJournalLines] = useState<JournalLineInput[]>([
    { id: '1', account_id: '', entry_type: 'DEBIT', amount: '', fund_id: '' },
    { id: '2', account_id: '', entry_type: 'CREDIT', amount: '', fund_id: '' },
  ]);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [issuedVoucherItem, setIssuedVoucherItem] = useState<MoneyReceipt | null>(null);

  const authorizedByName = useMemo(
    () => user?.name || user?.name_en || user?.email || user?.phone_number || 'Accounts Officer',
    [user]
  );
  const currencySymbol = policy.currency_symbol || '৳';

  const outgoingVouchersCount = useMemo(
    () =>
      vouchers.filter((v) =>
        scope === 'expense' ? v.voucher_type === 'PV' : v.voucher_type === 'JV' || v.voucher_type === 'CV'
      ).length,
    [vouchers, scope]
  );

  const expenseDraft = useMemo(
    () => ({
      voucherMode,
      voucherDate,
      payeeName,
      expenseAccountId,
      treasuryAccountId,
      contraToAccountId,
      fundId,
      paymentMethod,
      amount,
      remarks,
    }),
    [
      voucherMode,
      voucherDate,
      payeeName,
      expenseAccountId,
      treasuryAccountId,
      contraToAccountId,
      fundId,
      paymentMethod,
      amount,
      remarks,
    ]
  );

  const restoreDraft = useCallback(
    (updater: (prev: typeof expenseDraft) => typeof expenseDraft) => {
      const next = updater(expenseDraft);
      if (next.voucherMode === 'PV' || next.voucherMode === 'CV' || next.voucherMode === 'JV') {
        setVoucherMode(next.voucherMode);
      }
      if (next.voucherDate !== undefined) setVoucherDate(next.voucherDate || todayIso);
      if (next.payeeName !== undefined) setPayeeName(next.payeeName);
      if (next.expenseAccountId !== undefined) setExpenseAccountId(next.expenseAccountId);
      if (next.treasuryAccountId !== undefined) setTreasuryAccountId(next.treasuryAccountId);
      if (next.contraToAccountId !== undefined) setContraToAccountId(next.contraToAccountId);
      if (next.fundId !== undefined) setFundId(next.fundId);
      if (next.paymentMethod !== undefined) setPaymentMethod(next.paymentMethod);
      if (next.amount !== undefined) setAmount(next.amount);
      if (next.remarks !== undefined) setRemarks(next.remarks);
    },
    [expenseDraft, todayIso]
  );

  const autoSave = useFinanceAutoSave({
    formData: expenseDraft,
    setFormData: restoreDraft,
    formKey: `quick_expense_voucher_${scope}`,
  });

  const markDraftEdited = () => {
    if (issuedVoucherItem) setIssuedVoucherItem(null);
  };

  // Clean Dropdowns WITHOUT internal GL/Fund numeric code prefixes
  const expenseAccountOptions = useMemo(
    () =>
      accounts
        .filter((a) => !a.is_group && a.category === 'EXPENSE')
        .map((a) => ({ value: a.id, label: a.name_en })),
    [accounts]
  );

  const treasuryAccountOptions = useMemo(
    () =>
      accounts
        .filter((a) => !a.is_group && a.category === 'ASSET')
        .map((a) => ({ value: a.id, label: a.name_en })),
    [accounts]
  );

  const allLeafAccountOptions = useMemo(
    () =>
      accounts
        .filter((a) => !a.is_group)
        .map((a) => ({
          value: a.id,
          label: a.name_en,
          description: a.category,
        })),
    [accounts]
  );

  const fundOptions = useMemo(
    () => [
      { value: '', label: t('generalFund', 'General Institutional Fund') },
      ...funds.map((f) => ({ value: f.id, label: f.name })),
    ],
    [funds, t]
  );

  const methodOptions: Array<{ value: PaymentMethod; label: string }> = [
    { value: 'CASH', label: 'Cash Counter' },
    { value: 'BANK', label: 'Bank Transfer' },
    { value: 'BKASH', label: 'bKash' },
    { value: 'NAGAD', label: 'Nagad' },
    { value: 'CARD', label: 'Card' },
  ];

  const resolvedExpenseAccId =
    expenseAccountId && expenseAccountOptions.some((o) => o.value === expenseAccountId)
      ? expenseAccountId
      : expenseAccountOptions[0]?.value || '';

  const resolvedTreasuryAccId =
    treasuryAccountId && treasuryAccountOptions.some((o) => o.value === treasuryAccountId)
      ? treasuryAccountId
      : policy.default_treasury_account_id &&
        treasuryAccountOptions.some((o) => o.value === policy.default_treasury_account_id)
      ? policy.default_treasury_account_id
      : treasuryAccountOptions[0]?.value || '';

  const resolvedContraToId =
    contraToAccountId && treasuryAccountOptions.some((o) => o.value === contraToAccountId)
      ? contraToAccountId
      : treasuryAccountOptions.find((o) => o.value !== resolvedTreasuryAccId)?.value ||
        treasuryAccountOptions[0]?.value ||
        '';

  const activeCategoryLabel =
    voucherMode === 'CV'
      ? treasuryAccountOptions.find((o) => o.value === resolvedContraToId)?.label || 'Destination Account'
      : voucherMode === 'JV'
      ? t('journalVoucherLabel', 'Multi-Line Journal')
      : expenseAccountOptions.find((o) => o.value === resolvedExpenseAccId)?.label ||
        t('expenseCategory', 'Expense Category');

  const activeTreasuryLabel =
    treasuryAccountOptions.find((o) => o.value === resolvedTreasuryAccId)?.label ||
    t('paidFromAccount', 'Cash / Bank');
  const activeFundLabel =
    funds.find((f) => f.id === fundId)?.name || t('generalFund', 'General Fund');

  const totalDebit = useMemo(
    () =>
      journalLines
        .filter((l) => l.entry_type === 'DEBIT')
        .reduce((acc, l) => acc + (parseFloat(l.amount) || 0), 0),
    [journalLines]
  );

  const totalCredit = useMemo(
    () =>
      journalLines
        .filter((l) => l.entry_type === 'CREDIT')
        .reduce((acc, l) => acc + (parseFloat(l.amount) || 0), 0),
    [journalLines]
  );

  const isJournalBalanced = totalDebit > 0 && Math.abs(totalDebit - totalCredit) < 0.01;
  const effectiveAmount = voucherMode === 'JV' ? totalDebit : parseFloat(amount || '0') || 0;

  const liveTrxRef =
    issuedVoucherItem?.transaction_ref ||
    generateVoucherTrxCode(voucherMode, paymentMethod, voucherDate, trxNonce);

  const liveAmountInWords = useMemo(() => {
    if (!policy.auto_amount_in_words) return '';
    return convertAmountToWords(effectiveAmount, {
      language,
      unitEn: policy.currency_word_unit,
      subunitEn: policy.currency_word_subunit,
    });
  }, [effectiveAmount, language, policy.auto_amount_in_words, policy.currency_word_unit, policy.currency_word_subunit]);

  const handleAddJournalLine = () => {
    markDraftEdited();
    setJournalLines((prev) => [
      ...prev,
      { id: String(Date.now()), account_id: '', entry_type: 'DEBIT', amount: '', fund_id: '' },
    ]);
  };

  const handleRemoveJournalLine = (id: string) => {
    if (journalLines.length <= 2) return;
    markDraftEdited();
    setJournalLines((prev) => prev.filter((l) => l.id !== id));
  };

  const handleJournalLineChange = (id: string, field: keyof JournalLineInput, value: string) => {
    markDraftEdited();
    setJournalLines((prev) =>
      prev.map((l) => (l.id === id ? { ...l, [field]: value } : l))
    );
  };

  const livePreviewItem: MoneyReceipt = useMemo(() => {
    if (issuedVoucherItem) return issuedVoucherItem;
    const partyLabel =
      voucherMode === 'CV'
        ? activeCategoryLabel
        : voucherMode === 'JV'
        ? payeeName.trim() || t('journalVoucherLabel', 'General Ledger Adjustment')
        : payeeName.trim() || t('payeePlaceholderName', 'Vendor or Payee Name');

    return {
      id: 'live-expense-preview',
      institution: activeTenantId || 'default',
      receipt_number: `${voucherMode}-${(voucherDate || todayIso).replace(/-/g, '')}`,
      invoice: null,
      invoice_number: '',
      student: 'payee',
      student_name: partyLabel,
      student_uniq_id: activeCategoryLabel,
      payer_type: 'PAYEE',
      donor_name: partyLabel,
      category_name: activeCategoryLabel,
      paid_from_name: voucherMode === 'JV' ? t('journalVoucherLabel', 'Double-Entry Ledger') : activeTreasuryLabel,
      fund_name: activeFundLabel,
      payment_date: voucherDate || todayIso,
      amount_paid: effectiveAmount,
      payment_method: voucherMode === 'JV' ? 'BANK' : paymentMethod,
      transaction_ref: liveTrxRef,
      collected_by_name: authorizedByName,
      security_hash: 'LIVE-VOUCHER-PREVIEW',
      qr_verification_token: 'LIVE-PREVIEW',
      verification_url: '',
      print_count: 0,
      allocations: [],
      status: 'VALID',
      remarks: remarks.trim(),
      created_at: new Date().toISOString(),
    };
  }, [
    issuedVoucherItem,
    activeTenantId,
    voucherMode,
    voucherDate,
    todayIso,
    payeeName,
    activeCategoryLabel,
    activeTreasuryLabel,
    activeFundLabel,
    effectiveAmount,
    paymentMethod,
    liveTrxRef,
    authorizedByName,
    remarks,
    t,
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const refCode = generateVoucherTrxCode(
      voucherMode,
      paymentMethod,
      voucherDate,
      Math.random().toString(36).slice(2, 6).toUpperCase()
    );

    if (voucherMode === 'JV') {
      if (!isJournalBalanced) {
        showToast('Journal voucher must have equal Debit and Credit totals', 'error');
        return;
      }
      if (journalLines.some((l) => !l.account_id || !(parseFloat(l.amount) > 0))) {
        showToast('Every journal line requires an account and positive amount', 'error');
        return;
      }
      setSubmitting(true);
      try {
        const created = await onCreateExpenseVoucher({
          voucher_type: 'JV',
          date: voucherDate || todayIso,
          reference_no: refCode,
          narration: remarks.trim() || payeeName.trim() || 'Journal Adjustment Voucher',
          entries: journalLines.map((l) => ({
            account_id: l.account_id,
            entry_type: l.entry_type,
            amount: (parseFloat(l.amount) || 0).toFixed(2),
            fund_id: l.fund_id || null,
            description: remarks.trim() || payeeName.trim() || 'Journal Line',
          })),
        });
        const mapped = mapExpenseVoucherToPrintItem(created);
        setIssuedVoucherItem({
          ...mapped,
          collected_by_name: authorizedByName,
        });
        autoSave.clearDraft();
        showToast(t('voucherIssuedSuccess', 'Voucher issued and posted'), 'success');
        setPayeeName('');
        setRemarks('');
        setJournalLines([
          { id: '1', account_id: '', entry_type: 'DEBIT', amount: '', fund_id: '' },
          { id: '2', account_id: '', entry_type: 'CREDIT', amount: '', fund_id: '' },
        ]);
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : 'Failed to post journal voucher', 'error');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const parsedAmt = parseFloat(amount);
    if (Number.isNaN(parsedAmt) || parsedAmt <= 0) {
      showToast('Enter a valid voucher amount', 'error');
      return;
    }

    if (voucherMode === 'CV') {
      if (!resolvedTreasuryAccId || !resolvedContraToId || resolvedTreasuryAccId === resolvedContraToId) {
        showToast('Select two distinct cash or bank accounts for transfer', 'error');
        return;
      }
      setSubmitting(true);
      try {
        const structuredNarration = [
          `Payee: ${activeCategoryLabel}`,
          `Method: ${paymentMethod}`,
          remarks.trim() || `Transfer from ${activeTreasuryLabel} to ${activeCategoryLabel}`,
        ]
          .filter(Boolean)
          .join(' | ');

        const created = await onCreateExpenseVoucher({
          voucher_type: 'CV',
          date: voucherDate || todayIso,
          reference_no: refCode,
          narration: structuredNarration,
          entries: [
            {
              account_id: resolvedContraToId,
              entry_type: 'DEBIT',
              amount: parsedAmt.toFixed(2),
              fund_id: fundId || null,
              description: structuredNarration,
            },
            {
              account_id: resolvedTreasuryAccId,
              entry_type: 'CREDIT',
              amount: parsedAmt.toFixed(2),
              fund_id: fundId || null,
              description: structuredNarration,
            },
          ],
        });
        const mapped = mapExpenseVoucherToPrintItem(created);
        setIssuedVoucherItem({
          ...mapped,
          student_name: activeCategoryLabel,
          category_name: 'Contra Transfer',
          paid_from_name: activeTreasuryLabel,
          collected_by_name: authorizedByName,
        });
        autoSave.clearDraft();
        showToast(t('voucherIssuedSuccess', 'Contra voucher posted cleanly'), 'success');
        setAmount('');
        setRemarks('');
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : 'Contra transfer failed', 'error');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Standard Payment Voucher (PV)
    if (!payeeName.trim()) {
      showToast(t('payeeRequiredToast', 'Please enter Payee or Vendor name'), 'error');
      return;
    }
    if (!resolvedExpenseAccId || !resolvedTreasuryAccId) {
      showToast('Expense head and payment account are required', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const structuredNarration = [
        `Payee: ${payeeName.trim()}`,
        `Method: ${paymentMethod}`,
        remarks.trim(),
      ]
        .filter(Boolean)
        .join(' | ');

      const created = await onCreateExpenseVoucher({
        voucher_type: 'PV',
        date: voucherDate || todayIso,
        reference_no: refCode,
        narration: structuredNarration,
        entries: [
          {
            account_id: resolvedExpenseAccId,
            entry_type: 'DEBIT',
            amount: parsedAmt.toFixed(2),
            fund_id: fundId || null,
            description: structuredNarration,
          },
          {
            account_id: resolvedTreasuryAccId,
            entry_type: 'CREDIT',
            amount: parsedAmt.toFixed(2),
            fund_id: fundId || null,
            description: `Payment Voucher to ${payeeName.trim()}`,
          },
        ],
      });

      const mapped = mapExpenseVoucherToPrintItem(created);
      setIssuedVoucherItem({
        ...mapped,
        student_name: payeeName.trim(),
        donor_name: payeeName.trim(),
        category_name: activeCategoryLabel,
        paid_from_name: activeTreasuryLabel,
        fund_name: activeFundLabel,
        payment_method: paymentMethod,
        transaction_ref: created.reference_no || refCode,
        collected_by_name: authorizedByName,
        remarks: remarks.trim() || structuredNarration,
      });
      autoSave.clearDraft();
      showToast(t('voucherIssuedSuccess', 'Expense voucher issued and posted'), 'success');
      setPayeeName('');
      setAmount('');
      setRemarks('');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to issue expense voucher', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const institutionName =
    currentInstitution?.name_en ||
    currentInstitution?.name ||
    activeTenant?.name_en ||
    activeTenant?.name ||
    user?.institution_name ||
    user?.institution_details?.name_en ||
    user?.institution_details?.name ||
    availableInstitutions?.[0]?.name_en ||
    availableInstitutions?.[0]?.name ||
    institutions?.[0]?.name_en ||
    institutions?.[0]?.name ||
    t('institutionFallback', 'Institutional Accounts');

  const isDraftMode = !issuedVoucherItem;
  const verificationUrl = `${
    typeof window !== 'undefined' ? window.location.origin : ''
  }/verify-receipt/${livePreviewItem.receipt_number}?token=${livePreviewItem.qr_verification_token}`;

  const canSubmit =
    voucherMode === 'JV'
      ? isJournalBalanced && journalLines.every((l) => Boolean(l.account_id) && parseFloat(l.amount) > 0)
      : voucherMode === 'CV'
      ? Boolean(amount && parseFloat(amount) > 0 && resolvedTreasuryAccId && resolvedContraToId && resolvedTreasuryAccId !== resolvedContraToId)
      : Boolean(amount && parseFloat(amount) > 0 && payeeName.trim());

  return (
    <div className="@container grid grid-cols-1 @[920px]:grid-cols-12 gap-5 items-start">
      {/* Left 8 Cols: Unified Voucher Terminal (Payment / Contra / Journal) */}
      <form
        onSubmit={handleSubmit}
        className="@[920px]:col-span-8 p-5 rounded-3xl border-0 theme-bg-surface shadow-xs flex flex-col justify-between gap-5"
      >
        <div className="space-y-4">
          {/* Clean Header Strip (Zero Subtitle) */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                  scope === 'ledger'
                    ? 'theme-bg-accent-soft theme-accent'
                    : 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                }`}
              >
                {scope === 'ledger' ? (
                  <ScaleIcon className="w-5 h-5" />
                ) : (
                  <TrendingDownIcon className="w-5 h-5" />
                )}
              </div>
              <h3 className="text-sm font-bold theme-text-primary truncate">
                {scope === 'ledger'
                  ? t('journalContraTab', 'Journal & Contra')
                  : t('expenseVoucherTab', 'Expense Voucher')}
              </h3>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl theme-bg-accent-soft text-[11px] font-mono font-bold theme-accent">
                <LockClosedIcon className="w-3 h-3 shrink-0" />
                {liveTrxRef}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl theme-bg-app text-[11px] font-semibold theme-text-secondary shrink-0">
                <ShieldCheckIcon className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                {t('voucherControlBadge', 'Voucher Control')}
              </span>
            </div>
          </div>

          {/* Top Bar: Mode Switch + Date ONLY in General Ledger; Expense (PV) pairs Payee + Date seamlessly */}
          {scope === 'ledger' ? (
            <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4 items-end">
              <CustomSelect
                label={t('voucherType', 'Voucher Type')}
                value={voucherMode}
                onChange={(val: string) => {
                  const nextMode = val === 'CV' ? 'CV' : 'JV';
                  setVoucherMode(nextMode);
                  setIssuedVoucherItem(null);
                }}
                options={[
                  { value: 'JV', label: t('journalShort', 'Journal (JV)') },
                  { value: 'CV', label: t('contraShort', 'Contra (CV)') },
                ]}
                required
              />

              <ReusableCalendar
                label={t('voucherDate', 'Voucher Date')}
                selectedDate={voucherDate}
                onSelectDate={(val: string) => {
                  markDraftEdited();
                  setVoucherDate(val || todayIso);
                }}
                required
              />
            </div>
          ) : null}

          {voucherMode === 'PV' && (
            <>
              <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4 items-end">
                <CustomInput
                  multiLanguage={true}
                  label={t('payeeNameLabel', 'Payee or Vendor Name')}
                  value={payeeName}
                  onChange={(val: any) => {
                    markDraftEdited();
                    const text =
                      typeof val === 'string'
                        ? val
                        : val?.en || val?.bn || val?.ar || val?.ur || '';
                    setPayeeName(String(text));
                  }}
                  placeholder={t('payeeNamePlaceholder', 'Enter vendor, utility, or recipient name...')}
                  required
                />
                <ReusableCalendar
                  label={t('voucherDate', 'Voucher Date')}
                  selectedDate={voucherDate}
                  onSelectDate={(val: string) => {
                    markDraftEdited();
                    setVoucherDate(val || todayIso);
                  }}
                  required
                />
              </div>

              <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
                <CustomSelect
                  label={t('expenseCategory', 'Expense Category')}
                  value={resolvedExpenseAccId}
                  onChange={(val: string) => {
                    markDraftEdited();
                    setExpenseAccountId(val);
                  }}
                  options={expenseAccountOptions}
                  searchable
                  required
                />
                <CustomSelect
                  label={t('paidFromAccount', 'Paid From Account')}
                  value={resolvedTreasuryAccId}
                  onChange={(val: string) => {
                    markDraftEdited();
                    setTreasuryAccountId(val);
                  }}
                  options={treasuryAccountOptions}
                  searchable
                  required
                />
              </div>

              <div className="grid grid-cols-1 @[480px]:grid-cols-3 gap-4 items-end">
                <CustomSelect
                  label={t('fund', 'Fund')}
                  value={fundId}
                  onChange={(val: string) => {
                    markDraftEdited();
                    setFundId(val || '');
                  }}
                  options={fundOptions}
                />
                <CustomInput
                  label={t('amount', 'Amount')}
                  type="currency"
                  currencySymbol={currencySymbol}
                  value={amount}
                  onChange={(val: string) => {
                    markDraftEdited();
                    setAmount(String(val ?? ''));
                  }}
                  placeholder="0.00"
                  required
                />
                <CustomSelect
                  label={t('paymentMethod', 'Payment Method')}
                  value={paymentMethod}
                  onChange={(val: string) => {
                    markDraftEdited();
                    setPaymentMethod((val as PaymentMethod) || 'CASH');
                  }}
                  options={methodOptions}
                />
              </div>
            </>
          )}

          {voucherMode === 'CV' && (
            <>
              <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
                <CustomSelect
                  label={t('paidFromAccount', 'From Account (Source)')}
                  value={resolvedTreasuryAccId}
                  onChange={(val: string) => {
                    markDraftEdited();
                    setTreasuryAccountId(val);
                  }}
                  options={treasuryAccountOptions}
                  searchable
                  required
                />
                <CustomSelect
                  label={t('depositToAccount', 'To Account (Destination)')}
                  value={resolvedContraToId}
                  onChange={(val: string) => {
                    markDraftEdited();
                    setContraToAccountId(val);
                  }}
                  options={treasuryAccountOptions}
                  searchable
                  required
                />
              </div>

              <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4 items-end">
                <CustomInput
                  label={t('amount', 'Transfer Amount')}
                  type="currency"
                  currencySymbol={currencySymbol}
                  value={amount}
                  onChange={(val: string) => {
                    markDraftEdited();
                    setAmount(String(val ?? ''));
                  }}
                  placeholder="0.00"
                  required
                />
                <CustomSelect
                  label={t('fund', 'Fund')}
                  value={fundId}
                  onChange={(val: string) => {
                    markDraftEdited();
                    setFundId(val || '');
                  }}
                  options={fundOptions}
                />
              </div>
            </>
          )}

          {voucherMode === 'JV' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
                  {t('doubleEntryLinesLabel', 'Double-Entry Journal Lines')}
                </span>
                <CustomButton
                  type="button"
                  size="xs"
                  variant="sub"
                  icon={PlusIcon}
                  onClick={handleAddJournalLine}
                >
                  {t('addLineBtn', 'Add Line')}
                </CustomButton>
              </div>

              <div className="space-y-2.5">
                {journalLines.map((line, index) => (
                  <div key={line.id} className="p-3.5 rounded-2xl theme-bg-app space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider theme-text-secondary">
                        {t('lineHashLabel', 'Line')} #{formatNumber(index + 1)}
                      </span>
                      {journalLines.length > 2 && (
                        <CustomButton
                          type="button"
                          size="xs"
                          variant="ghost"
                          icon={TrashIcon}
                          onClick={() => handleRemoveJournalLine(line.id)}
                        >
                          {t('removeLineBtn', 'Remove')}
                        </CustomButton>
                      )}
                    </div>
                    <div className="grid grid-cols-1 @[480px]:grid-cols-3 gap-2.5 items-end">
                      <CustomSelect
                        label={t('accountLabel', 'Account')}
                        value={line.account_id}
                        onChange={(val: string) => handleJournalLineChange(line.id, 'account_id', val)}
                        options={allLeafAccountOptions}
                        searchable
                        required
                      />
                      <CustomSelect
                        label={t('drCrLabel', 'Dr / Cr')}
                        value={line.entry_type}
                        onChange={(val: string) => handleJournalLineChange(line.id, 'entry_type', val)}
                        options={[
                          { value: 'DEBIT', label: t('debit', 'Debit (Dr)') },
                          { value: 'CREDIT', label: t('credit', 'Credit (Cr)') },
                        ]}
                      />
                      <CustomInput
                        label={t('amount', 'Amount')}
                        type="currency"
                        currencySymbol={currencySymbol}
                        value={line.amount}
                        onChange={(val: string) =>
                          handleJournalLineChange(line.id, 'amount', String(val ?? ''))
                        }
                        placeholder="0.00"
                        required
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-3 rounded-2xl theme-bg-app flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-4">
                  <span>
                    <strong className="theme-text-secondary">{t('debit', 'Dr')}: </strong>
                    <span className="font-mono font-bold theme-text-primary">
                      {currencySymbol} {formatNumber(totalDebit)}
                    </span>
                  </span>
                  <span>
                    <strong className="theme-text-secondary">{t('credit', 'Cr')}: </strong>
                    <span className="font-mono font-bold theme-text-primary">
                      {currencySymbol} {formatNumber(totalCredit)}
                    </span>
                  </span>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                    isJournalBalanced
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {isJournalBalanced
                    ? t('balancedBadge', 'Balanced')
                    : t('unbalancedBadge', 'Unbalanced')}
                </span>
              </div>
            </div>
          )}

          {/* Live Amount in Words */}
          {policy.auto_amount_in_words && (
            <div className="px-3.5 py-2.5 rounded-2xl theme-bg-app flex items-center justify-between gap-3 text-xs">
              <span className="text-[11px] font-semibold theme-text-secondary shrink-0">
                {t('amountInWordsLabel', 'In Words')}:
              </span>
              <span className="font-semibold theme-accent text-right truncate">
                {liveAmountInWords}
              </span>
            </div>
          )}

          {/* Note + Authorized By */}
          <div className="grid grid-cols-1 @[480px]:grid-cols-12 gap-4 items-end">
            <div className="@[480px]:col-span-8">
              <CustomInput
                multiLanguage={true}
                label={t('paymentNoteLabel', 'Payment Note (Memo)')}
                value={remarks}
                onChange={(val: any) => {
                  markDraftEdited();
                  const text =
                    typeof val === 'string'
                      ? val
                      : val?.en || val?.bn || val?.ar || val?.ur || '';
                  setRemarks(String(text));
                }}
                placeholder={t(
                  'expenseNotePlaceholder',
                  'Bill reference, purchase details, or approval remarks...'
                )}
              />
            </div>
            <div className="@[480px]:col-span-4 px-3 py-2 rounded-2xl theme-bg-app flex items-center gap-2">
              <UserIcon className="w-4 h-4 theme-accent shrink-0" />
              <div className="min-w-0">
                <span className="text-[10px] theme-text-secondary block leading-none">
                  {t('authorizedByLabel', 'Authorized By (Auto)')}
                </span>
                <span className="text-xs font-bold theme-text-primary truncate block mt-0.5">
                  {authorizedByName}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t theme-border">
          <AutoSaveBadge status={autoSave.status} lastSavedAt={autoSave.lastSavedAt} size="sm" />

          <CustomButton
            type="submit"
            variant="primary"
            icon={CalculatorIcon}
            loading={submitting}
            disabled={!canSubmit}
          >
            {voucherMode === 'JV'
              ? t('postJournalVoucherBtn', 'Post Journal Voucher')
              : voucherMode === 'CV'
              ? t('postContraVoucherBtn', 'Post Contra Transfer')
              : t('issueExpenseVoucherBtn', 'Issue Expense Voucher')}
          </CustomButton>
        </div>
      </form>

      {/* Right 4 Cols: Compact Live Payment / Contra / Journal Voucher Preview */}
      <div className="@[920px]:col-span-4 p-4 rounded-3xl border-0 theme-bg-surface shadow-xs flex flex-col justify-between gap-4 @container">
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h4 className="text-sm font-bold theme-text-primary truncate">
              {voucherMode === 'JV'
                ? t('journalVoucherLabel', 'Journal Voucher')
                : voucherMode === 'CV'
                ? t('contraShort', 'Contra Transfer')
                : t('liveExpenseVoucherTitle', 'Payment Voucher')}
            </h4>
            <span
              className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full shrink-0 ${
                isDraftMode
                  ? 'theme-bg-accent-soft theme-accent'
                  : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {isDraftMode
                ? t('liveDraftBadge', 'Live Preview')
                : t('verifiedAuthentic', 'Issued & Posted')}
            </span>
          </div>

          <div className="rounded-2xl theme-bg-app p-4 space-y-3.5 text-xs shadow-2xs">
            <div className="space-y-1.5 pb-3 border-b theme-border">
              <div className="font-extrabold text-sm theme-text-primary leading-snug break-words">
                {institutionName}
              </div>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[10px] uppercase tracking-wider theme-text-secondary font-semibold">
                  {voucherMode === 'JV'
                    ? t('officialJournalVoucher', 'Official Journal Voucher')
                    : voucherMode === 'CV'
                    ? t('officialContraVoucher', 'Official Contra Transfer Voucher')
                    : t('officialPaymentVoucher', 'Official Expense Payment Voucher')}
                </span>
                <div className="flex items-center gap-1.5 font-mono text-[10px] shrink-0">
                  <span className="font-bold theme-accent">
                    {livePreviewItem.receipt_number}
                  </span>
                  <span className="theme-text-muted">·</span>
                  <span className="theme-text-secondary">
                    {livePreviewItem.payment_date}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-2.5 rounded-xl theme-bg-surface">
                <span className="text-[10px] uppercase tracking-wider theme-text-secondary block">
                  {voucherMode === 'CV'
                    ? t('depositToAccount', 'Destination')
                    : t('payeeNameLabel', 'Payee / Particulars')}
                </span>
                <span className="font-bold theme-text-primary block truncate mt-0.5">
                  {livePreviewItem.student_name}
                </span>
              </div>
              <div className="p-2.5 rounded-xl theme-bg-surface text-right">
                <span className="text-[10px] uppercase tracking-wider theme-text-secondary block">
                  {t('expenseCategory', 'Category')}
                </span>
                <span className="font-semibold theme-text-primary block truncate mt-0.5">
                  {activeCategoryLabel}
                </span>
              </div>
            </div>

            <div className="p-3 rounded-xl theme-bg-surface space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <span className="text-[10px] uppercase tracking-wider theme-text-secondary block">
                    {voucherMode === 'JV'
                      ? t('entrySummaryLabel', 'Entry Summary')
                      : t('paidFromAccount', 'Paid From Account')}
                  </span>
                  <span className="font-semibold theme-text-primary block truncate">
                    {livePreviewItem.paid_from_name} · {livePreviewItem.payment_method}
                  </span>
                  {livePreviewItem.remarks && (
                    <span className="text-[10px] theme-text-secondary block truncate">
                      {livePreviewItem.remarks}
                    </span>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <span className="text-[10px] uppercase tracking-wider theme-text-secondary block">
                    {t('amount', 'Amount')}
                  </span>
                  <span className="text-lg font-extrabold font-mono text-rose-600 dark:text-rose-400">
                    {currencySymbol} {formatNumber(Number(livePreviewItem.amount_paid || 0))}
                  </span>
                </div>
              </div>

              {policy.auto_amount_in_words && (
                <div className="pt-1.5 border-t theme-border text-[10px] theme-text-secondary">
                  <span className="font-semibold">{t('amountInWordsLabel', 'In Words')}: </span>
                  <span className="font-bold theme-accent">{liveAmountInWords}</span>
                </div>
              )}
            </div>

            <div className="pt-1 flex items-center justify-between gap-3">
              <div className="text-[10px] theme-text-secondary space-y-0.5 min-w-0">
                <span className="font-mono block truncate">{livePreviewItem.security_hash}</span>
                <span className="font-semibold theme-accent block truncate">
                  {t('authorizedByLabel', 'Authorized By')}: {authorizedByName}
                </span>
              </div>
              <div className="shrink-0 bg-white p-1 rounded-xl">
                <QrCodeBadge value={verificationUrl} size={46} showLabel={false} />
              </div>
            </div>
          </div>
        </div>

        {/* Single-Line / Container-Responsive Action Footer */}
        <div className="grid grid-cols-1 @[300px]:grid-cols-2 gap-2 pt-1">
          <CustomButton
            type="button"
            variant="primary"
            size="sm"
            icon={PrinterIcon}
            fullWidth
            onClick={() => onOpenVoucherPrint(livePreviewItem)}
          >
            {t('printVoucher', 'Print Voucher')}
          </CustomButton>

          {onOpenAllVouchersDrawer && scope === 'expense' && (
            <CustomButton
              type="button"
              variant="sub"
              size="sm"
              icon={CalculatorIcon}
              fullWidth
              onClick={onOpenAllVouchersDrawer}
            >
              {`${t('expenseVouchersBtn', 'Vouchers')} (${formatNumber(outgoingVouchersCount)})`}
            </CustomButton>
          )}
        </div>
      </div>
    </div>
  );
};

export default QuickExpenseVoucherDesk;
