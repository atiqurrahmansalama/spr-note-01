import React from 'react';
import Modal from '@/components/ui/Modal';
import CustomButton from '@/components/ui/CustomButton';
import SegmentedSwitch from '@/components/ui/SegmentedSwitch';
import QrCodeBadge from '@/components/common/QrCodeBadge';
import { PrinterIcon, ShieldCheckIcon } from '@/components/ui/Icons';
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
  const { t, formatNumber } = useFinanceTranslation();

  if (!receipt) return null;

  const verificationUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/verify-receipt/${receipt.receipt_number}?token=${receipt.qr_verification_token}`;

  const renderReceiptSlip = (copyTitle: string) => (
    <div className="p-4 rounded-2xl bg-white text-zinc-900 text-xs space-y-3 shadow-xs">
      <div className="flex items-start justify-between pb-2">
        <div>
          <h4 className="font-bold text-sm tracking-tight">SPR Institutional Academy</h4>
          <p className="text-[10px] text-zinc-500">Official Money Receipt • {copyTitle}</p>
        </div>
        <div className="text-right font-mono text-[11px]">
          <span className="font-bold text-emerald-700">{receipt.receipt_number}</span>
          <span className="text-[10px] text-zinc-500 block">{receipt.payment_date}</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 text-[11px] bg-zinc-50 p-2.5 rounded-xl">
        <div>
          <span className="text-zinc-500 block">{t('student', 'Student')}:</span>
          <span className="font-bold">{receipt.student_name}</span>
        </div>
        <div className="text-right">
          <span className="text-zinc-500 block">ID:</span>
          <span className="font-mono font-semibold">{receipt.student_uniq_id}</span>
        </div>
      </div>

      <div className="p-2.5 rounded-xl bg-zinc-100 flex items-center justify-between">
        <div>
          <span className="text-[10px] text-zinc-500 block">
            {t('paymentMethod', 'Payment Method')}:
          </span>
          <span className="font-semibold">
            {receipt.payment_method}{' '}
            {receipt.transaction_ref ? `(${receipt.transaction_ref})` : ''}
          </span>
        </div>
        <div className="text-right">
          <span className="text-[10px] text-zinc-500 block">{t('paid', 'Amount Paid')}:</span>
          <span className="font-bold text-sm text-emerald-700 font-mono">
            ৳ {formatNumber(Number(receipt.amount_paid || 0))}
          </span>
        </div>
      </div>

      <div className="pt-2 flex items-center justify-between">
        <div className="text-[9px] text-zinc-500 space-y-0.5">
          <span className="block font-mono">Hash: {receipt.security_hash?.slice(0, 16)}...</span>
          <span className="block text-emerald-700 font-semibold">
            ✓ {t('verifiedAuthentic', 'Genuine Verified Receipt')}
          </span>
          <span className="block">
            {t('cashier', 'Cashier')}: {receipt.collected_by_name || 'Accounts Desk'}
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
