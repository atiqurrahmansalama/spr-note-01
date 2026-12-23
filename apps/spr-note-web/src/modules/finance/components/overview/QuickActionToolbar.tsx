import React from 'react';
import {
  BanknotesIcon,
  InvoiceIcon,
  ScaleIcon,
  CalculatorIcon,
  TrendingDownIcon,
  PlusIcon,
} from '@/components/ui/Icons';
import { useFinanceTranslation } from '../../locales';

interface QuickActionToolbarProps {
  onOpenRecordIncome: () => void;
  onOpenRecordExpense: () => void;
  onOpenQuickPos: () => void;
  onOpenBatchBilling: () => void;
  onOpenProcessPayroll: () => void;
  onOpenCreateVoucher: () => void;
}

export const QuickActionToolbar: React.FC<QuickActionToolbarProps> = ({
  onOpenRecordIncome,
  onOpenRecordExpense,
  onOpenQuickPos,
  onOpenBatchBilling,
  onOpenProcessPayroll,
  onOpenCreateVoucher,
}) => {
  const { t } = useFinanceTranslation();

  const actions = [
    {
      id: 'record_income',
      label: t('recordIncomeBtn', 'Record Income'),
      description: t('otherIncomeShortDesc', 'Donations, grants & revenue'),
      Icon: PlusIcon,
      onClick: onOpenRecordIncome,
      badgeTone: 'theme-bg-emerald-soft text-emerald-600 dark:text-emerald-400',
    },
    {
      id: 'record_expense',
      label: t('recordExpenseBtn', 'Record Expense'),
      description: t('expenseShortDesc', 'Bills, supplies & operational'),
      Icon: TrendingDownIcon,
      onClick: onOpenRecordExpense,
      badgeTone: 'theme-bg-rose-soft text-rose-600 dark:text-rose-400',
    },
    {
      id: 'quick_pos',
      label: t('quickPosCashier', 'Quick POS Cash Desk'),
      description: t('collectPaymentTitle', 'Collect & Issue Receipt'),
      Icon: BanknotesIcon,
      onClick: onOpenQuickPos,
      badgeTone: 'theme-bg-accent-soft theme-accent',
    },
    {
      id: 'batch_billing',
      label: t('batchInvoicing', 'Batch Invoicing'),
      description: t('billingMonth', 'Monthly fee invoices'),
      Icon: InvoiceIcon,
      onClick: onOpenBatchBilling,
      badgeTone: 'theme-bg-amber-soft text-amber-600 dark:text-amber-400',
    },
    {
      id: 'process_payroll',
      label: t('processPayroll', 'Run Payroll'),
      description: t('tabStaffPayroll', 'Expenses & Staff Payroll'),
      Icon: CalculatorIcon,
      onClick: onOpenProcessPayroll,
      badgeTone: 'theme-bg-sky-soft text-sky-600 dark:text-sky-400',
    },
    {
      id: 'create_voucher',
      label: t('newVoucher', 'Create Voucher'),
      description: 'JV, PV, RV & Contra',
      Icon: ScaleIcon,
      onClick: onOpenCreateVoucher,
      badgeTone: 'theme-bg-purple-soft text-purple-600 dark:text-purple-400',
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
