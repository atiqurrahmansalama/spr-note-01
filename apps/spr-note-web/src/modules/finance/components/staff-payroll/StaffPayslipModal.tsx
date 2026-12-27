import React, { useMemo } from 'react';
import Modal from '@/components/ui/Modal';
import CustomButton from '@/components/ui/CustomButton';
import QrCodeBadge from '@/components/common/QrCodeBadge';
import { DocLabPrintButton } from '@/components/print/components/DocLabPrintButton';
import { CalculatorIcon } from '@/components/ui/Icons';
import { useFinanceTranslation } from '../../locales';
import {
  STAFF_PAYSLIP_SCOPE_ID,
  mapStaffPayslipToDocLabRecord,
  registerFinanceDocLabScopes,
} from '../../docLabSchemas';
import type { StaffPayslip } from '../../types';

registerFinanceDocLabScopes();

interface StaffPayslipModalProps {
  isOpen: boolean;
  onClose: () => void;
  payslip: StaffPayslip | null;
}

export const StaffPayslipModal: React.FC<StaffPayslipModalProps> = ({
  isOpen,
  onClose,
  payslip,
}) => {
  const { t, formatNumber } = useFinanceTranslation();

  const docLabRecords = useMemo(
    () => (payslip ? [mapStaffPayslipToDocLabRecord(payslip)] : []),
    [payslip]
  );

  if (!payslip) return null;

  const otherDeductions = Math.max(
    0,
    Number(payslip.total_deductions || 0) - Number(payslip.advance_deduction || 0)
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`${t('payslip', 'Monthly Pay Slip')} — ${payslip.payslip_number}`}
      subtitle="Verified Institutional Salary Statement"
      icon={CalculatorIcon}
      size="2xl"
      footer={
        <div className="flex items-center justify-end gap-2">
          <DocLabPrintButton
            scopeId={STAFF_PAYSLIP_SCOPE_ID}
            records={docLabRecords}
            title={`${t('payslip', 'Monthly Pay Slip')} — ${payslip.payslip_number}`}
            label={t('printReceipt', 'Print Payslip')}
            variant="sub"
          />
          <CustomButton variant="primary" onClick={onClose}>
            Close
          </CustomButton>
        </div>
      }
    >
      <div className="@container space-y-5 text-xs">
        <div className="grid grid-cols-1 @[460px]:grid-cols-2 gap-4 p-4 rounded-2xl theme-bg-app">
          <div>
            <span className="text-[11px] theme-text-secondary block">
              {t('employee', 'Employee')}
            </span>
            <span className="font-bold theme-text-primary text-sm">
              {payslip.staff_name || 'Staff Member'}
            </span>
            <span className="text-[11px] theme-text-secondary font-mono block mt-1">
              ID: {payslip.staff_employee_id}
            </span>
          </div>
          <div className="@[460px]:text-right">
            <span className="text-[11px] theme-text-secondary block">
              {t('designation', 'Designation')}
            </span>
            <span className="font-semibold theme-text-primary">
              {payslip.designation || 'Faculty'}
            </span>
            <span className="text-[11px] theme-text-secondary block mt-1">
              {payslip.department_name || 'Academic'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 @[460px]:grid-cols-2 gap-4">
          <div className="p-4 rounded-2xl theme-bg-emerald-soft space-y-2.5">
            <span className="font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider text-[11px] block">
              {t('allowances', 'Earnings & Allowances')}
            </span>
            <div className="flex justify-between">
              <span className="theme-text-secondary">{t('baseSalary', 'Base Salary')}</span>
              <span className="font-mono font-semibold theme-text-primary">
                ৳ {formatNumber(Number(payslip.base_salary || 0))}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="theme-text-secondary">{t('allowances', 'Allowances')}</span>
              <span className="font-mono font-semibold theme-text-primary">
                ৳ {formatNumber(Number(payslip.total_allowances || 0))}
              </span>
            </div>
          </div>

          <div className="p-4 rounded-2xl theme-bg-rose-soft space-y-2.5">
            <span className="font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider text-[11px] block">
              {t('deductions', 'Deductions & Advances')}
            </span>
            <div className="flex justify-between">
              <span className="theme-text-secondary">{t('advances', 'Advance Deduction')}</span>
              <span className="font-mono font-semibold text-rose-600 dark:text-rose-400">
                - ৳ {formatNumber(Number(payslip.advance_deduction || 0))}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="theme-text-secondary">{t('deductions', 'Other Deductions')}</span>
              <span className="font-mono font-semibold text-rose-600 dark:text-rose-400">
                - ৳ {formatNumber(otherDeductions)}
              </span>
            </div>
          </div>
        </div>

        <div className="p-4 rounded-2xl theme-bg-accent-soft flex items-center justify-between gap-4">
          <span className="text-sm font-bold theme-text-primary">
            {t('netPayable', 'Net Payable')}
          </span>
          <span className="text-xl font-extrabold font-mono theme-accent">
            ৳ {formatNumber(Number(payslip.net_payable || 0))}
          </span>
        </div>

        <div className="p-4 rounded-2xl theme-bg-app flex items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <span className="font-bold theme-text-primary block">
              Tamper-Proof Verification Token
            </span>
            <span className="font-mono text-[10px] theme-text-secondary break-all block">
              {payslip.security_hash || payslip.qr_verification_token}
            </span>
            <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium block">
              {t('verifiedAuthentic', 'Verified & Genuine')}
            </span>
          </div>
          <div className="shrink-0">
            <QrCodeBadge
              value={payslip.qr_verification_token || payslip.payslip_number}
              size={64}
            />
          </div>
        </div>
      </div>
    </Modal>
  );
};
