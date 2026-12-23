import React, { useState, useMemo, useEffect, useCallback } from 'react';
import apiClient from '@/api/axios';
import AutoSaveBadge from '@/components/ui/AutoSaveBadge';
import CustomButton from '@/components/ui/CustomButton';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import SegmentedSwitch from '@/components/ui/SegmentedSwitch';
import ReusableCalendar from '@/components/common/ReusableCalendar';
import QrCodeBadge from '@/components/common/QrCodeBadge';
import {
  BanknotesIcon,
  InvoiceIcon,
  LockClosedIcon,
  PrinterIcon,
  ShieldCheckIcon,
  TrendingUpIcon,
  UserIcon,
  UsersIcon,
} from '@/components/ui/Icons';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { useAuth } from '@/context/AuthContext';
import { financePoliciesStore, type FinancePolicyConfig } from '@/stores/financePoliciesStore';
import { useFinanceAutoSave } from '../../hooks';
import { convertAmountToWords } from '../../utils/amountToWords';
import { useFinanceTranslation } from '../../locales';
import { mapVoucherToReceiptItem } from './PosMoneyReceiptsDrawer';
import type {
  StudentInvoice,
  MoneyReceipt,
  PaymentMethod,
  ChartOfAccount,
  InstitutionalFund,
  FinancialVoucher,
  FeeHead,
} from '../../types';

interface StudentOptionRaw {
  id: string;
  name_en?: string;
  name_bn?: string;
  uniq_id?: string;
  roll?: number;
  class_name?: string;
  present_address?: string;
  address?: string;
}

interface QuickPosCashDeskProps {
  invoices: StudentInvoice[];
  receipts?: MoneyReceipt[];
  vouchers?: FinancialVoucher[];
  accounts?: ChartOfAccount[];
  funds?: InstitutionalFund[];
  feeHeads?: FeeHead[];
  preselectedInvoice?: StudentInvoice | null;
  onCollectPayment: (payload: {
    student_id: string;
    amount_paid: number | string;
    payment_method: string;
    payment_date?: string;
    invoice_id?: string;
    cashier_shift?: string;
    remarks?: string;
  }) => Promise<MoneyReceipt>;
  onCreateDonorReceipt?: (payload: Record<string, unknown>) => Promise<FinancialVoucher>;
  onOpenReceiptPrint: (receipt: MoneyReceipt) => void;
  onOpenAllReceiptsDrawer?: () => void;
}

function generatePosTrxPreview(method: string, prefix = 'TRX', dateValue?: string, nonce = '01'): string {
  const map: Record<string, string> = {
    CASH: 'CSH',
    BANK: 'BNK',
    BKASH: 'BKS',
    NAGAD: 'NGD',
    ROCKET: 'RKT',
    CARD: 'CRD',
  };
  const code = map[method] || 'TRX';
  const cleanDate =
    dateValue && /^\d{4}-\d{2}-\d{2}$/.test(dateValue)
      ? dateValue.replace(/-/g, '')
      : (() => {
          const d = new Date();
          return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(
            d.getDate()
          ).padStart(2, '0')}`;
        })();
  return `${prefix || 'TRX'}-${code}-${cleanDate}-${nonce}`;
}

export const QuickPosCashDesk: React.FC<QuickPosCashDeskProps> = ({
  invoices,
  receipts = [],
  vouchers = [],
  accounts = [],
  funds = [],
  feeHeads = [],
  preselectedInvoice = null,
  onCollectPayment,
  onCreateDonorReceipt,
  onOpenReceiptPrint,
  onOpenAllReceiptsDrawer,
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
  const [payerMode, setPayerMode] = useState<'DONOR' | 'STUDENT'>(() =>
    preselectedInvoice ? 'STUDENT' : 'DONOR'
  );
  const [students, setStudents] = useState<StudentOptionRaw[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>('');
  const [studentPurpose, setStudentPurpose] = useState<string>('Monthly Tuition Fee');
  const [donorName, setDonorName] = useState<string>('');
  const [payerAddress, setPayerAddress] = useState<string>('');
  const [categoryAccountId, setCategoryAccountId] = useState<string>(
    () => financePoliciesStore.getPolicies(activeTenantId).default_income_account_id || ''
  );
  const [treasuryAccountId] = useState<string>(
    () => financePoliciesStore.getPolicies(activeTenantId).default_treasury_account_id || ''
  );
  const [fundId, setFundId] = useState<string>(
    () => financePoliciesStore.getPolicies(activeTenantId).default_fund_id || ''
  );
  const [paymentDate, setPaymentDate] = useState<string>(todayIso);
  const [amountPaid, setAmountPaid] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    () => financePoliciesStore.getPolicies(activeTenantId).default_payment_method || 'CASH'
  );
  const [remarks, setRemarks] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [issuedReceipt, setIssuedReceipt] = useState<MoneyReceipt | null>(null);

  const collectedByName = useMemo(
    () => user?.name || user?.name_en || user?.email || user?.phone_number || 'Accounts Officer',
    [user]
  );

  const currencySymbol = policy.currency_symbol || '৳';

  const totalAllReceiptsCount = useMemo(() => {
    const donorRvCount = vouchers.filter(
      (v) => v.voucher_type === 'RV' && !String(v.reference_no || '').startsWith('REC-')
    ).length;
    return receipts.length + donorRvCount;
  }, [receipts.length, vouchers]);

  const posDraft = useMemo(
    () => ({
      payerMode,
      selectedStudentId,
      selectedInvoiceId,
      studentPurpose,
      donorName,
      payerAddress,
      categoryAccountId,
      fundId,
      paymentDate,
      amountPaid,
      paymentMethod,
      remarks,
    }),
    [
      payerMode,
      selectedStudentId,
      selectedInvoiceId,
      studentPurpose,
      donorName,
      payerAddress,
      categoryAccountId,
      fundId,
      paymentDate,
      amountPaid,
      paymentMethod,
      remarks,
    ]
  );

  const restorePosDraft = useCallback(
    (updater: (prev: typeof posDraft) => typeof posDraft) => {
      const next = updater(posDraft);
      if (next.payerMode === 'DONOR' || next.payerMode === 'STUDENT') setPayerMode(next.payerMode);
      if (next.selectedStudentId !== undefined) setSelectedStudentId(next.selectedStudentId);
      if (next.selectedInvoiceId !== undefined) setSelectedInvoiceId(next.selectedInvoiceId);
      if (next.studentPurpose !== undefined) setStudentPurpose(next.studentPurpose);
      if (next.donorName !== undefined) setDonorName(next.donorName);
      if (next.payerAddress !== undefined) setPayerAddress(next.payerAddress);
      if (next.categoryAccountId !== undefined) setCategoryAccountId(next.categoryAccountId);
      if (next.fundId !== undefined) setFundId(next.fundId);
      if (next.paymentDate !== undefined) setPaymentDate(next.paymentDate || todayIso);
      if (next.amountPaid !== undefined) setAmountPaid(next.amountPaid);
      if (next.paymentMethod !== undefined) setPaymentMethod(next.paymentMethod);
      if (next.remarks !== undefined) setRemarks(next.remarks);
    },
    [posDraft, todayIso]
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
      setPayerMode('STUDENT');
      setSelectedStudentId(preselectedInvoice.student);
      setSelectedInvoiceId(preselectedInvoice.id);
      setAmountPaid(String(preselectedInvoice.due_amount || preselectedInvoice.total_payable || ''));
    }
  }, [preselectedInvoice]);

  // Revenue & Treasury Account Options (clean human-readable names without GL/Fund codes)
  const revenueAccountOptions = useMemo(() => {
    return accounts
      .filter((a) => !a.is_group && a.category === 'REVENUE')
      .map((a) => ({
        value: a.id,
        label: a.name_en,
      }));
  }, [accounts]);

  const treasuryAccountOptions = useMemo(() => {
    return accounts
      .filter((a) => !a.is_group && a.category === 'ASSET')
      .map((a) => ({
        value: a.id,
        label: a.name_en,
      }));
  }, [accounts]);

  const fundOptions = useMemo(
    () => [
      { value: '', label: t('generalFund', 'General Institutional Fund') },
      ...funds.map((f) => ({ value: f.id, label: f.name })),
    ],
    [funds, t]
  );

  const studentPurposeOptions = useMemo(() => {
    const headNames = feeHeads
      .filter((h) => h.is_active !== false)
      .map((h) => h.name)
      .filter(Boolean);
    const defaults = [
      'Monthly Tuition Fee',
      'Admission Fee',
      'Exam Fee',
      'Hostel & Boarding Fee',
      'Transport Fee',
      'Books & Uniform',
      'Advance Fee Deposit',
    ];
    const combined = Array.from(new Set([...headNames, ...defaults]));
    return combined.map((name) => ({ value: name, label: name }));
  }, [feeHeads]);

  const resolvedCategoryId = useMemo(() => {
    if (categoryAccountId && revenueAccountOptions.some((o) => o.value === categoryAccountId)) {
      return categoryAccountId;
    }
    if (
      policy.default_income_account_id &&
      revenueAccountOptions.some((o) => o.value === policy.default_income_account_id)
    ) {
      return policy.default_income_account_id;
    }
    const donationAcc = revenueAccountOptions.find(
      (o) => o.label.toLowerCase().includes('donation') || o.label.toLowerCase().includes('zakat')
    );
    return donationAcc?.value || revenueAccountOptions[0]?.value || '';
  }, [categoryAccountId, policy.default_income_account_id, revenueAccountOptions]);

  const resolvedTreasuryId = useMemo(() => {
    if (treasuryAccountId && treasuryAccountOptions.some((o) => o.value === treasuryAccountId)) {
      return treasuryAccountId;
    }
    if (
      policy.default_treasury_account_id &&
      treasuryAccountOptions.some((o) => o.value === policy.default_treasury_account_id)
    ) {
      return policy.default_treasury_account_id;
    }
    const cashAcc = treasuryAccountOptions.find((o) => o.label.toLowerCase().includes('cash'));
    return cashAcc?.value || treasuryAccountOptions[0]?.value || '';
  }, [treasuryAccountId, policy.default_treasury_account_id, treasuryAccountOptions]);

  const studentOptions = useMemo(() => {
    const map = new Map<string, { value: string; label: string; description?: string; address?: string }>();
    students.forEach((s) => {
      map.set(s.id, {
        value: s.id,
        label: s.name_en || s.name_bn || s.uniq_id || 'Student',
        description: [s.uniq_id, s.class_name].filter(Boolean).join(' · '),
        address: s.present_address || s.address || '',
      });
    });
    invoices.forEach((inv) => {
      if (inv.student && !map.has(inv.student)) {
        map.set(inv.student, {
          value: inv.student,
          label: inv.student_name || inv.student_uniq_id || 'Student',
          description: [inv.student_uniq_id, inv.class_name].filter(Boolean).join(' · '),
        });
      }
    });
    return Array.from(map.values());
  }, [students, invoices]);

  const selectedStudentObj = useMemo(
    () => studentOptions.find((s) => s.value === selectedStudentId) || null,
    [studentOptions, selectedStudentId]
  );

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
      { value: '', label: t('directPurposeOption', 'Direct Purpose Payment (No Invoice Link)') },
      ...pendingStudentInvoices.map((inv) => ({
        value: inv.id,
        label: `${inv.invoice_number} · ${inv.billing_month}`,
        description: `Due: ${currencySymbol} ${formatNumber(Number(inv.due_amount || 0))}`,
      })),
    ],
    [pendingStudentInvoices, formatNumber, currencySymbol, t]
  );

  const methodOptions = useMemo(
    () => [
      { value: 'CASH', label: 'Cash Counter' },
      { value: 'BANK', label: 'Bank Transfer' },
      { value: 'BKASH', label: 'bKash Merchant' },
      { value: 'NAGAD', label: 'Nagad Pay' },
      { value: 'CARD', label: 'Card Payment' },
    ],
    []
  );

  const handleSelectStudent = (id: string) => {
    setIssuedReceipt(null);
    setSelectedStudentId(id);
    const firstPending = invoices.find(
      (inv) => inv.student === id && ['UNPAID', 'PARTIAL', 'OVERDUE'].includes(inv.status)
    );
    if (firstPending) {
      setSelectedInvoiceId(firstPending.id);
      setAmountPaid(String(firstPending.due_amount || ''));
      const firstItemName = firstPending.items?.[0]?.fee_head_name;
      if (firstItemName) setStudentPurpose(firstItemName);
    } else {
      setSelectedInvoiceId('');
      setAmountPaid('');
    }
  };

  const handleSelectInvoice = (invId: string) => {
    setIssuedReceipt(null);
    setSelectedInvoiceId(invId);
    const inv = invoices.find((i) => i.id === invId);
    if (inv) {
      setAmountPaid(String(inv.due_amount || inv.total_payable || ''));
      const firstItemName = inv.items?.[0]?.fee_head_name;
      if (firstItemName) setStudentPurpose(firstItemName);
    }
  };

  // Clear issued snapshot whenever the user edits any input so live preview mirrors typing immediately
  const markDraftEdited = () => {
    if (issuedReceipt) setIssuedReceipt(null);
  };

  const activeCategoryLabel =
    revenueAccountOptions.find((c) => c.value === resolvedCategoryId)?.label ||
    t('otherIncomeLabel', 'Institutional Income');

  const activeFundLabel =
    funds.find((f) => f.id === fundId)?.name || t('generalFund', 'General Fund');

  const liveTrxId =
    issuedReceipt?.transaction_ref ||
    generatePosTrxPreview(paymentMethod, policy.trx_prefix || 'TRX', paymentDate, trxNonce);

  const liveAmountInWords = useMemo(() => {
    if (!policy.auto_amount_in_words) return '';
    return convertAmountToWords(amountPaid, {
      language,
      unitEn: policy.currency_word_unit,
      subunitEn: policy.currency_word_subunit,
    });
  }, [amountPaid, language, policy.auto_amount_in_words, policy.currency_word_unit, policy.currency_word_subunit]);

  // Live Preview Model (reflects live inputs while drafting, or verified receipt after issuing)
  const livePreviewReceipt: MoneyReceipt = useMemo(() => {
    if (issuedReceipt) return issuedReceipt;

    const previewPayer =
      payerMode === 'DONOR'
        ? donorName.trim() || t('donorPlaceholderName', 'Donor Name')
        : selectedStudentObj?.label || t('selectStudentPlaceholder', 'Student Name');

    const previewCategoryOrPurpose =
      payerMode === 'DONOR'
        ? activeCategoryLabel
        : selectedInvoice
        ? `${studentPurpose} (${selectedInvoice.invoice_number})`
        : studentPurpose || 'Student Fee';

    const recPrefix = policy.receipt_prefix || 'REC';
    const previewNumber =
      payerMode === 'DONOR' ? `RV-${paymentDate.replace(/-/g, '')}` : `${recPrefix}-${paymentDate.replace(/-/g, '')}`;

    return {
      id: 'live-preview',
      institution: activeTenantId || 'default',
      receipt_number: previewNumber,
      invoice: selectedInvoice?.id || null,
      invoice_number: selectedInvoice?.invoice_number || '',
      student: selectedStudentId || 'donor',
      student_name: previewPayer,
      student_uniq_id: previewCategoryOrPurpose,
      payer_type: payerMode,
      donor_name: payerMode === 'DONOR' ? previewPayer : undefined,
      payer_address: payerMode === 'DONOR' ? payerAddress.trim() : '',
      category_name: payerMode === 'DONOR' ? activeCategoryLabel : previewCategoryOrPurpose,
      purpose_name: payerMode === 'STUDENT' ? previewCategoryOrPurpose : undefined,
      fund_name: activeFundLabel,
      payment_date: paymentDate || todayIso,
      amount_paid: parseFloat(amountPaid || '0') || 0,
      payment_method: paymentMethod,
      transaction_ref: liveTrxId,
      collected_by_name: collectedByName,
      cashier_shift: collectedByName,
      security_hash: 'LIVE-VERIFIED-SESSION',
      qr_verification_token: 'LIVE-PREVIEW',
      verification_url: '',
      print_count: 0,
      allocations: [],
      status: 'VALID',
      remarks: remarks.trim(),
      created_at: new Date().toISOString(),
    };
  }, [
    issuedReceipt,
    payerMode,
    donorName,
    selectedStudentObj,
    selectedStudentId,
    selectedInvoice,
    studentPurpose,
    activeCategoryLabel,
    activeFundLabel,
    payerAddress,
    paymentDate,
    todayIso,
    amountPaid,
    paymentMethod,
    remarks,
    liveTrxId,
    activeTenantId,
    collectedByName,
    policy.receipt_prefix,
    t,
  ]);

  const handleCollect = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmt = parseFloat(amountPaid);
    if (Number.isNaN(parsedAmt) || parsedAmt <= 0) {
      showToast('Enter a valid collection amount', 'error');
      return;
    }

    if (payerMode === 'STUDENT') {
      if (!selectedStudentId) {
        showToast(t('selectStudentPlaceholder', 'Select student...'), 'error');
        return;
      }
      setSubmitting(true);
      try {
        const mergedRemarks = [
          studentPurpose ? `Purpose: ${studentPurpose}` : '',
          remarks.trim(),
        ]
          .filter(Boolean)
          .join(' | ');
        const receipt = await onCollectPayment({
          student_id: selectedStudentId,
          amount_paid: parsedAmt,
          payment_method: paymentMethod,
          payment_date: paymentDate || todayIso,
          invoice_id: selectedInvoiceId || undefined,
          cashier_shift: collectedByName,
          remarks: mergedRemarks || undefined,
        });
        setIssuedReceipt({
          ...receipt,
          payer_type: 'STUDENT',
          purpose_name: studentPurpose,
          category_name: studentPurpose,
          collected_by_name: receipt.collected_by_name || collectedByName,
        });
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
      return;
    }

    // DONOR / INSTITUTIONAL RECEIPT PATH (Posts Balanced Double-Entry RV Voucher)
    if (!donorName.trim()) {
      showToast(t('donorRequiredToast', 'Please enter donor name'), 'error');
      return;
    }
    if (!onCreateDonorReceipt || !resolvedCategoryId || !resolvedTreasuryId) {
      showToast('Revenue & Treasury accounts are required to post receipt', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const trxRef = generatePosTrxPreview(
        paymentMethod,
        policy.trx_prefix || 'TRX',
        paymentDate,
        Math.random().toString(36).slice(2, 6).toUpperCase()
      );
      const structuredNarration = [
        `Donor: ${donorName.trim()}`,
        payerAddress.trim() ? `Address: ${payerAddress.trim()}` : '',
        `Method: ${paymentMethod}`,
        remarks.trim(),
      ]
        .filter(Boolean)
        .join(' | ');

      const createdVoucher = await onCreateDonorReceipt({
        voucher_type: 'RV',
        date: paymentDate || todayIso,
        reference_no: trxRef,
        narration: structuredNarration,
        entries: [
          {
            account_id: resolvedTreasuryId,
            entry_type: 'DEBIT',
            amount: parsedAmt.toFixed(2),
            fund_id: fundId || null,
            description: `Quick POS Donor Receipt (${donorName.trim()})`,
          },
          {
            account_id: resolvedCategoryId,
            entry_type: 'CREDIT',
            amount: parsedAmt.toFixed(2),
            fund_id: fundId || null,
            description: structuredNarration,
          },
        ],
      });

      const voucherAsReceipt = mapVoucherToReceiptItem(createdVoucher);
      setIssuedReceipt({
        ...voucherAsReceipt,
        donor_name: donorName.trim(),
        student_name: donorName.trim(),
        payer_address: payerAddress.trim(),
        category_name: activeCategoryLabel,
        fund_name: activeFundLabel,
        payment_date: paymentDate || todayIso,
        payment_method: paymentMethod,
        transaction_ref: createdVoucher.reference_no || trxRef,
        collected_by_name: collectedByName,
        remarks: remarks.trim() || structuredNarration,
      });
      autoSave.clearDraft();
      showToast(t('collectionSuccess', 'Payment collected and receipt generated'), 'success');
      setDonorName('');
      setPayerAddress('');
      setAmountPaid('');
      setRemarks('');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Receipt generation failed', 'error');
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
  const isDraftMode = !issuedReceipt;
  const verificationUrl = `${
    typeof window !== 'undefined' ? window.location.origin : ''
  }/verify-receipt/${livePreviewReceipt.receipt_number}?token=${livePreviewReceipt.qr_verification_token}`;

  const canSubmit =
    Boolean(amountPaid && parseFloat(amountPaid) > 0) &&
    (payerMode === 'DONOR' ? Boolean(donorName.trim()) : Boolean(selectedStudentId));

  return (
    <div className="@container grid grid-cols-1 @[920px]:grid-cols-12 gap-5">
      {/* Left 7 Cols: Quick POS Terminal */}
      <form
        onSubmit={handleCollect}
        className="@[920px]:col-span-7 p-5 rounded-3xl border-0 theme-bg-surface shadow-xs flex flex-col justify-between gap-5"
      >
        <div className="space-y-4">
          {/* Header with Top Transaction ID Badge + POS Live Badge */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl theme-bg-emerald-soft text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <TrendingUpIcon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold theme-text-primary truncate">
                  {t('quickPosTitle', 'Money Receipt')}
                </h3>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl theme-bg-accent-soft text-[11px] font-mono font-bold theme-accent">
                <LockClosedIcon className="w-3 h-3 shrink-0" />
                {liveTrxId}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl theme-bg-app text-[11px] font-semibold theme-text-secondary shrink-0">
                <ShieldCheckIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                POS Live
              </span>
            </div>
          </div>

          {/* Top Bar: Mode Switch on LEFT + Receipt Date on RIGHT */}
          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4 items-end">
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold theme-text-secondary block">
                {payerMode === 'DONOR'
                  ? t('donorPosHint', 'Donations, Zakat, Grants & General Income')
                  : t('studentPosHint', 'Tuition Invoices & Fee Collections')}
              </span>
              <SegmentedSwitch<'DONOR' | 'STUDENT'>
                size="sm"
                value={payerMode}
                onChange={(m) => {
                  setPayerMode(m);
                  setIssuedReceipt(null);
                }}
                options={[
                  { value: 'DONOR', label: t('donorModeLabel', 'Donor & General'), icon: UsersIcon },
                  { value: 'STUDENT', label: t('studentFeeModeLabel', 'Student Fee'), icon: UserIcon },
                ]}
              />
            </div>

            <ReusableCalendar
              label={t('paymentDateLabel', 'Receipt Date')}
              selectedDate={paymentDate}
              onSelectDate={(val: string) => {
                markDraftEdited();
                setPaymentDate(val || todayIso);
              }}
              required
            />
          </div>

          {payerMode === 'DONOR' ? (
            <>
              <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
                <CustomInput
                  multiLanguage={true}
                  label={t('donorNameLabel', 'Donor Name')}
                  value={donorName}
                  onChange={(val: any) => {
                    markDraftEdited();
                    const text =
                      typeof val === 'string'
                        ? val
                        : val?.en || val?.bn || val?.ar || val?.ur || '';
                    setDonorName(String(text));
                  }}
                  placeholder={t('donorNamePlaceholder', 'Enter donor or payer name...')}
                  required
                />
                <CustomInput
                  multiLanguage={true}
                  label={t('addressLabel', 'Address')}
                  value={payerAddress}
                  onChange={(val: any) => {
                    markDraftEdited();
                    const text =
                      typeof val === 'string'
                        ? val
                        : val?.en || val?.bn || val?.ar || val?.ur || '';
                    setPayerAddress(String(text));
                  }}
                  placeholder={t('addressPlaceholder', 'House, Road, City...')}
                />
              </div>

              <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
                <CustomSelect
                  label={t('incomeCategory', 'Income Category')}
                  value={resolvedCategoryId}
                  onChange={(val: string) => {
                    markDraftEdited();
                    setCategoryAccountId(val);
                  }}
                  options={revenueAccountOptions}
                  searchable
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
          ) : (
            <>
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
                  label={t('paymentPurposeLabel', 'Payment Purpose')}
                  value={studentPurpose}
                  onChange={(val: string) => {
                    markDraftEdited();
                    setStudentPurpose(val || 'Monthly Tuition Fee');
                  }}
                  options={studentPurposeOptions}
                  required
                />
              </div>

              <CustomSelect
                label={t('pendingInvoiceOptional', 'Link Pending Invoice (Optional)')}
                value={selectedInvoiceId}
                onChange={(val: string) => handleSelectInvoice(val)}
                options={invoiceOptions}
                disabled={!selectedStudentId}
                searchable
              />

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
                        {currencySymbol} {formatNumber(Number(selectedInvoice.total_payable || 0))}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] theme-text-secondary block">{t('due', 'Due')}</span>
                      <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                        {currencySymbol} {formatNumber(Number(selectedInvoice.due_amount || 0))}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Amount (Inline Currency Symbol + Commas) + Payment Method Row */}
          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4 items-end">
            <CustomInput
              label={t('amount', 'Amount')}
              type="currency"
              currencySymbol={currencySymbol}
              value={amountPaid}
              onChange={(val: string) => {
                markDraftEdited();
                setAmountPaid(String(val ?? ''));
              }}
              placeholder="0.00"
              required
            />
            <CustomSelect
              label={t('paymentMethod', 'Payment Method')}
              value={paymentMethod}
              onChange={(val: string) => {
                markDraftEdited();
                setPaymentMethod(val as PaymentMethod);
              }}
              options={methodOptions}
            />
          </div>

          {/* Live Auto-Converted Amount in Words Banner */}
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
                  'paymentNotePlaceholder',
                  'Optional billing month, bank reference, or purpose note...'
                )}
              />
            </div>
            <div className="@[480px]:col-span-4 px-3 py-2 rounded-2xl theme-bg-app flex items-center gap-2">
              <UserIcon className="w-4 h-4 theme-accent shrink-0" />
              <div className="min-w-0">
                <span className="text-[10px] theme-text-secondary block leading-none">
                  {t('cashierAutoLabel', 'Cashier (Auto)')}
                </span>
                <span className="text-xs font-bold theme-text-primary truncate block mt-0.5">
                  {collectedByName}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Footer: AutoSaveBadge on Left + Submit Action on Right */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t theme-border">
          <AutoSaveBadge status={autoSave.status} lastSavedAt={autoSave.lastSavedAt} size="sm" />

          <CustomButton
            type="submit"
            variant="primary"
            icon={BanknotesIcon}
            loading={submitting}
            disabled={!canSubmit}
          >
            {t('collectPaymentTitle', 'Collect & Issue Receipt')}
          </CustomButton>
        </div>
      </form>

      {/* Right 5 Cols: Live High-Level Money Receipt Preview (Zero Recent List) */}
      <div className="@[920px]:col-span-5 p-5 rounded-3xl border-0 theme-bg-surface shadow-xs flex flex-col justify-between gap-4">
        <div className="space-y-4">
          {/* Preview Header */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h4 className="text-sm font-bold theme-text-primary truncate">
              {t('liveReceiptPreviewTitle', 'Money Receipt')}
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
                : t('verifiedAuthentic', 'Issued & Verified')}
            </span>
          </div>

          {/* Enterprise Structured Official Receipt Card */}
          <div className="rounded-2xl theme-bg-app p-4 space-y-3.5 text-xs shadow-2xs">
            {/* Institutional Header Strip: Full-width institution name, code & date below */}
            <div className="space-y-1.5 pb-3 border-b theme-border">
              <div className="font-extrabold text-sm theme-text-primary leading-snug break-words">
                {institutionName}
              </div>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[10px] uppercase tracking-wider theme-text-secondary font-semibold">
                  {payerMode === 'DONOR'
                    ? t('officialDonorReceipt', 'Official Institutional Receipt')
                    : t('officialFeeReceipt', 'Official Student Fee Receipt')}
                </span>
                <div className="flex items-center gap-1.5 font-mono text-[10px] shrink-0">
                  <span className="font-bold theme-accent">
                    {livePreviewReceipt.receipt_number}
                  </span>
                  <span className="theme-text-muted">·</span>
                  <span className="theme-text-secondary">
                    {livePreviewReceipt.payment_date}
                  </span>
                </div>
              </div>
            </div>

            {/* Payer / Donor Info Block */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-2.5 rounded-xl theme-bg-surface">
                <span className="text-[10px] uppercase tracking-wider theme-text-secondary block">
                  {payerMode === 'DONOR'
                    ? t('donorNameLabel', 'Donor Name')
                    : t('student', 'Student')}
                </span>
                <span className="font-bold theme-text-primary block truncate mt-0.5">
                  {livePreviewReceipt.student_name}
                </span>
              </div>
              <div className="p-2.5 rounded-xl theme-bg-surface text-right">
                <span className="text-[10px] uppercase tracking-wider theme-text-secondary block">
                  {payerMode === 'DONOR'
                    ? t('incomeCategory', 'Income Category')
                    : t('paymentPurposeLabel', 'Payment Purpose')}
                </span>
                <span className="font-semibold theme-text-primary block truncate mt-0.5">
                  {livePreviewReceipt.student_uniq_id}
                </span>
              </div>
            </div>

            {/* Address Row (Shown for Donor Mode Only) */}
            {payerMode === 'DONOR' && (
              <div className="p-2.5 rounded-xl theme-bg-surface">
                <span className="text-[10px] uppercase tracking-wider theme-text-secondary block">
                  {t('addressLabel', 'Address')}
                </span>
                <span
                  className={`text-xs block truncate mt-0.5 ${
                    livePreviewReceipt.payer_address
                      ? 'font-medium theme-text-primary'
                      : 'theme-text-muted italic'
                  }`}
                >
                  {livePreviewReceipt.payer_address || t('addressNotProvided', 'Not specified')}
                </span>
              </div>
            )}

            {/* Payment & Amount Summary */}
            <div className="p-3 rounded-xl theme-bg-surface space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <span className="text-[10px] uppercase tracking-wider theme-text-secondary block">
                    {t('paymentMethod', 'Payment Method')}
                  </span>
                  <span className="font-semibold theme-text-primary block truncate">
                    {livePreviewReceipt.payment_method}
                  </span>
                  {livePreviewReceipt.remarks && (
                    <span className="text-[10px] theme-text-secondary block truncate">
                      {livePreviewReceipt.remarks}
                    </span>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <span className="text-[10px] uppercase tracking-wider theme-text-secondary block">
                    {t('paid', 'Amount')}
                  </span>
                  <span className="text-lg font-extrabold font-mono text-emerald-600 dark:text-emerald-400">
                    {currencySymbol} {formatNumber(Number(livePreviewReceipt.amount_paid || 0))}
                  </span>
                </div>
              </div>

              {policy.auto_amount_in_words && (
                <div className="pt-1.5 border-t theme-border text-[10px] theme-text-secondary">
                  <span className="font-semibold">{t('amountInWordsLabel', 'In Words')}: </span>
                  <span className="font-bold theme-accent">
                    {convertAmountToWords(livePreviewReceipt.amount_paid, {
                      language,
                      unitEn: policy.currency_word_unit,
                      subunitEn: policy.currency_word_subunit,
                    })}
                  </span>
                </div>
              )}
            </div>

            {/* QR & Verification Footer (Vertical Stacked for Scannability) */}
            <div className="pt-2 flex flex-col items-center text-center gap-2.5">
              <div className="bg-white p-2.5 rounded-2xl shadow-xs inline-flex items-center justify-center">
                <QrCodeBadge value={verificationUrl} size={136} showLabel={false} />
              </div>
              <div className="text-[10px] theme-text-secondary space-y-0.5 min-w-0">
                <span className="font-mono block truncate">
                  {livePreviewReceipt.security_hash}
                </span>
                <span className="font-semibold theme-accent block truncate">
                  {t('cashier', 'Cashier')}: {livePreviewReceipt.collected_by_name}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Single-Line Action Footer: Print Receipt + Money Receipts Drawer */}
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <CustomButton
            type="button"
            variant="primary"
            size="sm"
            icon={PrinterIcon}
            fullWidth
            onClick={() => onOpenReceiptPrint(livePreviewReceipt)}
          >
            {t('printReceipt', 'Print Receipt')}
          </CustomButton>

          {onOpenAllReceiptsDrawer && (
            <CustomButton
              type="button"
              variant="sub"
              size="sm"
              icon={InvoiceIcon}
              fullWidth
              onClick={onOpenAllReceiptsDrawer}
            >
              {`${t('receipts', 'Money Receipts')} (${formatNumber(totalAllReceiptsCount)})`}
            </CustomButton>
          )}
        </div>
      </div>
    </div>
  );
};
