import React from 'react';
import {
  BanknotesIcon,
  InvoiceIcon,
  ScaleIcon,
  CalculatorIcon,
  ReceiptPercentIcon,
  WalletIcon,
} from '@/components/ui/Icons';
import { useFinanceTranslation } from '../../locales';

interface QuickActionToolbarProps {
  onOpenQuickPos: () => void;
  onOpenBatchBilling: () => void;
  onOpenCreateVoucher: () => void;
  onOpenProcessPayroll: () => void;
  onOpenGrantWaiver: () => void;
  onOpenSalaryAdvance: () => void;
}

export const QuickActionToolbar: React.FC<QuickActionToolbarProps> = ({
  onOpenQuickPos,
  onOpenBatchBilling,
  onOpenCreateVoucher,
  onOpenProcessPayroll,
  onOpenGrantWaiver,
  onOpenSalaryAdvance,
}) => {
  const { t } = useFinanceTranslation();

  const actions = [
    {
      id: 'quick_pos',
      label: t('quickPosCashier', 'Quick POS Cash Desk'),
      description: t('collectPaymentTitle', 'Collect & Issue Receipt'),
      Icon: BanknotesIcon,
      onClick: onOpenQuickPos,
      badgeTone: 'theme-bg-emerald-soft text-emerald-600 dark:text-emerald-400',
    },
    {
      id: 'batch_billing',
      label: t('batchInvoicing', 'Batch Invoicing'),
      description: t('billingMonth', 'Monthly fee invoices'),
      Icon: InvoiceIcon,
      onClick: onOpenBatchBilling,
      badgeTone: 'theme-bg-accent-soft theme-accent',
    },
    {
      id: 'create_voucher',
      label: t('newVoucher', 'Create Voucher'),
      description: 'JV, PV, RV & Contra',
      Icon: ScaleIcon,
      onClick: onOpenCreateVoucher,
      badgeTone: 'theme-bg-purple-soft text-purple-600 dark:text-purple-400',
    },
    {
      id: 'process_payroll',
      label: t('processPayroll', 'Run Payroll'),
      description: t('tabStaffPayroll', 'Staff Payroll'),
      Icon: CalculatorIcon,
      onClick: onOpenProcessPayroll,
      badgeTone: 'theme-bg-sky-soft text-sky-600 dark:text-sky-400',
    },
    {
      id: 'grant_waiver',
      label: t('grantWaiver', 'Grant Waiver'),
      description: t('waivers', 'Scholarships & Waivers'),
      Icon: ReceiptPercentIcon,
      onClick: onOpenGrantWaiver,
      badgeTone: 'theme-bg-amber-soft text-amber-600 dark:text-amber-400',
    },
    {
      id: 'salary_advance',
      label: t('salaryAdvance', 'Salary Advance'),
      description: t('advances', 'Advances & Loans'),
      Icon: WalletIcon,
      onClick: onOpenSalaryAdvance,
      badgeTone: 'theme-bg-rose-soft text-rose-600 dark:text-rose-400',
    },
  ];

  return (
    <div className="@container w-full">
      <div className="grid grid-cols-1 @[420px]:grid-cols-2 @[760px]:grid-cols-3 @[1120px]:grid-cols-6 gap-3">
        {actions.map((act) => {
          const IconComponent = act.Icon;
          return (
            <button
              key={act.id}
              type="button"
              onClick={act.onClick}
              className="group p-4 rounded-3xl border-0 theme-bg-surface hover:bg-[var(--accent-main)]/10 transition-all text-left flex flex-col justify-between gap-3 shadow-xs cursor-pointer focus:outline-none"
            >
              <div
                className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${act.badgeTone}`}
              >
                <IconComponent className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold theme-text-primary truncate">{act.label}</div>
                <div className="text-[11px] theme-text-secondary truncate mt-0.5">
                  {act.description}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
