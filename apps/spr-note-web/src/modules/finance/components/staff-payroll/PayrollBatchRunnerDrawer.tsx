import React, { useState, useMemo, useCallback } from 'react';
import { DrawerContainer, DrawerSection, DrawerFooter } from '@/components/layout';
import ReusableCalendar from '@/components/common/ReusableCalendar';
import { CalculatorIcon } from '@/components/ui/Icons';
import { useToast } from '@/context/ToastContext';
import { useFinanceAutoSave } from '../../hooks';
import { useFinanceTranslation } from '../../locales';

export interface PayrollBatchRunnerDrawerProps {
  onClose: () => void;
  onProcessMonth: (month: string) => Promise<unknown>;
}

export const PayrollBatchRunnerDrawer: React.FC<PayrollBatchRunnerDrawerProps> = ({
  onClose,
  onProcessMonth,
}) => {
  const { t } = useFinanceTranslation();
  const { showToast } = useToast() as any;

  const [payrollMonth, setPayrollMonth] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [submitting, setSubmitting] = useState<boolean>(false);

  const formDraft = useMemo(() => ({ payrollMonth }), [payrollMonth]);
  const restoreDraft = useCallback(
    (updater: (prev: typeof formDraft) => typeof formDraft) => {
      const next = updater(formDraft);
      if (next.payrollMonth !== undefined) setPayrollMonth(next.payrollMonth);
    },
    [formDraft]
  );

  const autoSave = useFinanceAutoSave({
    formData: formDraft,
    setFormData: restoreDraft,
    formKey: 'payroll_batch_runner',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payrollMonth) {
      showToast('Please select payroll month', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await onProcessMonth(payrollMonth);
      autoSave.clearDraft();
      showToast(t('payrollSuccess', 'Payroll processed successfully'), 'success');
      onClose();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to process payroll', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col h-full justify-between">
      <DrawerContainer padding="none" className="space-y-6 pt-2">
        <DrawerSection title={t('processPayroll', 'Payroll Execution Cycle')} icon={CalculatorIcon}>
          <ReusableCalendar
            pickerMode="month"
            label={t('billingMonth', 'Target Payroll Month')}
            selectedDate={payrollMonth}
            onSelectDate={(val: string) => setPayrollMonth(String(val ?? '').slice(0, 7))}
            placeholder="Select Payroll Month & Year"
            required
          />
          <div className="mt-4 p-4 rounded-2xl theme-bg-app text-xs theme-text-secondary space-y-1.5">
            <p className="font-semibold theme-text-primary">Automated GL & Advance Sync</p>
            <p>
              Running payroll computes base pay, salary structure allowances/deductions, deducts
              active advance installments, issues payslips, and posts a balanced Journal Voucher.
            </p>
          </div>
        </DrawerSection>
      </DrawerContainer>

      <DrawerFooter
        onCancel={onClose}
        onSubmit={true}
        saveLabel={t('processPayroll', 'Run Monthly Payroll')}
        isSubmitting={submitting}
        saveIcon={CalculatorIcon}
        showAutoSave
        autoSaveStatus={autoSave.status}
        lastSavedAt={autoSave.lastSavedAt}
      />
    </form>
  );
};
