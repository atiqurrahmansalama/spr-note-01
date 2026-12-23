import React from 'react';
import Modal from '@/components/ui/Modal';
import CustomButton from '@/components/ui/CustomButton';
import SegmentedSwitch from '@/components/ui/SegmentedSwitch';
import QrCodeBadge from '@/components/common/QrCodeBadge';
import { PrinterIcon, ShieldCheckIcon } from '@/components/ui/Icons';
import { useTenant } from '@/context/TenantContext';
import { useAuth } from '@/context/AuthContext';
import { financePoliciesStore } from '@/stores/financePoliciesStore';
import { convertAmountToWords } from '../../utils/amountToWords';
import { useFinanceTranslation } from '../../locales';
import type { MoneyReceipt } from '../../types';

interface ReceiptPrintPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  receipt: MoneyReceipt | null;
  printFormat: 'A4' | 'POS_80MM';
  onFormatChange: (format: 'A4' | 'POS_80MM') => void;
  onPrint: () => void;
}

export const ReceiptPrintPreviewModal: React.FC<ReceiptPrintPreviewModalProps> = ({
  isOpen,
  onClose,
  receipt,
  printFormat,
  onFormatChange,
  onPrint,
}) => {
  const { t, formatNumber, language } = useFinanceTranslation();
  const {
    activeTenantId,
    activeTenant,
    currentInstitution,
    availableInstitutions,
    institutions,
  } = useTenant() as any;
  const { user } = useAuth() as any;

  if (!receipt) return null;

  const policy = financePoliciesStore.getPolicies(activeTenantId);
  const currencySymbol = policy.currency_symbol || '৳';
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

  const isDonor = receipt.payer_type === 'DONOR';
  const isPayeeVoucher = receipt.payer_type === 'PAYEE';
  const receiptNumUpper = String(receipt.receipt_number || '').toUpperCase();
  const voucherHeaderTitle = receiptNumUpper.startsWith('CV')
    ? t('officialContraVoucher', 'Official Contra Transfer Voucher')
    : receiptNumUpper.startsWith('JV')
    ? t('officialJournalVoucher', 'Official Journal Voucher')
    : t('officialPaymentVoucher', 'Official Payment Voucher');
  const payerDisplay = receipt.donor_name || receipt.student_name || 'Valued Payer';
  const idOrCategoryDisplay = isPayeeVoucher
    ? receipt.category_name || 'Institutional Expense'
    : isDonor
    ? receipt.category_name || receipt.student_uniq_id || 'Institutional Contribution'
    : receipt.purpose_name || receipt.category_name || receipt.student_uniq_id || 'Student Fee';

  const amountWords = policy.auto_amount_in_words
    ? convertAmountToWords(receipt.amount_paid, {
        language,
        unitEn: policy.currency_word_unit,
        subunitEn: policy.currency_word_subunit,
      })
    : '';

  const verificationUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/verify-receipt/${receipt.receipt_number}?token=${receipt.qr_verification_token}`;

  const renderReceiptSlip = (copyTitle: string) => (
    <div className="p-5 rounded-2xl bg-white text-zinc-900 text-xs space-y-3.5 shadow-xs">
      <div className="space-y-1.5 pb-2.5 border-b border-zinc-200">
        <h4 className="font-bold text-sm tracking-tight text-zinc-900 leading-snug break-words">
          {institutionName}
        </h4>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <p className="text-[10px] text-zinc-500">
            {isPayeeVoucher
              ? `${voucherHeaderTitle} · ${copyTitle}`
              : `${t('officialMoneyReceipt', 'Official Money Receipt')} · ${copyTitle}`}
          </p>
          <div className="flex items-center gap-1.5 font-mono text-[11px] shrink-0">
            <span
              className={`font-bold ${
                isPayeeVoucher ? 'text-rose-700' : 'text-emerald-700'
              }`}
            >
              {receipt.receipt_number}
            </span>
            <span className="text-zinc-400">·</span>
            <span className="text-[10px] text-zinc-500">{receipt.payment_date}</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 text-[11px] bg-zinc-50 p-3 rounded-xl">
        <div>
          <span className="text-zinc-500 block">
            {isPayeeVoucher
              ? t('payeeNameLabel', 'Payee Name')
              : isDonor
              ? t('donorNameLabel', 'Donor Name')
              : t('student', 'Student')}:
          </span>
          <span className="font-bold text-zinc-900">{payerDisplay}</span>
        </div>
        <div className="text-right">
          <span className="text-zinc-500 block">
            {isPayeeVoucher
              ? t('expenseCategory', 'Expense Category')
              : isDonor
              ? t('incomeCategory', 'Income Category')
              : t('paymentPurposeLabel', 'Payment Purpose')}:
          </span>
          <span className="font-semibold text-zinc-800">{idOrCategoryDisplay}</span>
        </div>
        {isPayeeVoucher && receipt.paid_from_name && (
          <div className="col-span-2 pt-1 border-t border-zinc-200/70">
            <span className="text-zinc-500 block">{t('paidFromAccount', 'Paid From Account')}:</span>
            <span className="font-medium text-zinc-800">{receipt.paid_from_name}</span>
          </div>
        )}
        {isDonor && receipt.payer_address && (
          <div className="col-span-2 pt-1 border-t border-zinc-200/70">
            <span className="text-zinc-500 block">{t('addressLabel', 'Address')}:</span>
            <span className="font-medium text-zinc-800">{receipt.payer_address}</span>
          </div>
        )}
      </div>

      <div className="p-3 rounded-xl bg-zinc-100 space-y-2">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <span className="text-[10px] text-zinc-500 block">
              {t('paymentMethod', 'Payment Method')}:
            </span>
            <span className="font-semibold text-zinc-900 block">
              {receipt.payment_method}
              {receipt.transaction_ref ? ` · ${receipt.transaction_ref}` : ''}
            </span>
            {receipt.remarks && (
              <span className="text-[10px] text-zinc-600 block">{receipt.remarks}</span>
            )}
          </div>
          <div className="text-right shrink-0">
            <span className="text-[10px] text-zinc-500 block">
              {isPayeeVoucher ? t('amount', 'Voucher Amount') : t('paid', 'Amount Paid')}:
            </span>
            <span
              className={`font-bold text-base font-mono ${
                isPayeeVoucher ? 'text-rose-700' : 'text-emerald-700'
              }`}
            >
              {currencySymbol} {formatNumber(Number(receipt.amount_paid || 0))}
            </span>
          </div>
        </div>
        {amountWords && (
          <div className="pt-1.5 border-t border-zinc-200/80 text-[10px] text-zinc-700">
            <span className="text-zinc-500 font-semibold">{t('amountInWordsLabel', 'In Words')}: </span>
            <span className="font-bold italic">{amountWords}</span>
          </div>
        )}
      </div>

      <div className="pt-2 flex items-center justify-between gap-3">
        <div className="text-[9px] text-zinc-500 space-y-0.5">
          <span className="block font-mono">
            Hash: {receipt.security_hash?.slice(0, 16) || 'VERIFIED-LEDGER'}...
          </span>
          <span className="block text-emerald-700 font-semibold">
            {policy.receipt_footer_note || t('verifiedAuthentic', 'Genuine Verified Receipt')}
          </span>
          <span className="block">
            {isPayeeVoucher ? t('authorizedByLabel', 'Authorized By') : t('cashier', 'Cashier')}:{' '}
            {receipt.collected_by_name || 'Accounts Officer'}
          </span>
        </div>
        <div className="shrink-0">
          <QrCodeBadge value={verificationUrl} size={48} showLabel={false} />
        </div>
      </div>
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`${t('printReceipt', 'Print Receipt')} — ${receipt.receipt_number}`}
      subtitle="Multi-copy voucher slips & 80mm POS thermal support"
      icon={PrinterIcon}
      size="3xl"
      headerActions={
        <SegmentedSwitch
          value={printFormat}
          onChange={(v: any) => onFormatChange(v)}
          options={[
            { value: 'A4', label: t('a4Print', 'A4 (2-Up)') },
            { value: 'POS_80MM', label: t('thermalPrint', 'POS 80mm') },
          ]}
        />
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs theme-text-secondary">
            <ShieldCheckIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>Printed {receipt.print_count || 0} times • QR enabled</span>
          </div>
          <div className="flex items-center gap-2">
            <CustomButton variant="sub" onClick={onClose}>
              Close
            </CustomButton>
            <CustomButton variant="primary" icon={PrinterIcon} onClick={onPrint}>
              {t('printReceipt', 'Print Official Receipt')}
            </CustomButton>
          </div>
        </div>
      }
    >
      <div className="p-4 rounded-2xl theme-bg-app">
        {printFormat === 'A4' ? (
          <div className="space-y-4 max-w-xl mx-auto">
            {renderReceiptSlip(t('studentCopy', 'Student Copy'))}
            <div className="text-center text-[10px] theme-text-secondary py-1">
              — — — {t('officeCopy', 'Office Copy')} — — —
            </div>
            {renderReceiptSlip(t('officeCopy', 'Office Copy'))}
          </div>
        ) : (
          <div className="max-w-xs mx-auto">{renderReceiptSlip('POS Slip')}</div>
        )}
      </div>
    </Modal>
  );
};
