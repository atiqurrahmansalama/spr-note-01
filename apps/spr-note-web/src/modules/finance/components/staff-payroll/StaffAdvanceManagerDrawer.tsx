import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { getStaffList } from '@/api/staff';
import { DrawerContainer, DrawerSection, DrawerFooter } from '@/components/layout';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import { WalletIcon } from '@/components/ui/Icons';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { useFinanceAutoSave } from '../../hooks';
import { useFinanceTranslation } from '../../locales';
import type { StaffSalaryAdvance } from '../../types';

export interface StaffAdvanceManagerDrawerProps {
  onClose: () => void;
  onRequestAdvance: (payload: Partial<StaffSalaryAdvance>) => Promise<unknown>;
}

export const StaffAdvanceManagerDrawer: React.FC<StaffAdvanceManagerDrawerProps> = ({
  onClose,
  onRequestAdvance,
}) => {
  const { t } = useFinanceTranslation();
  const { showToast } = useToast() as any;
  const { activeTenantId } = useTenant() as any;

  const [staffRows, setStaffRows] = useState<
    Array<{ id: string; full_name?: string; employee_id?: string; designation?: string }>
  >([]);
  const [staffId, setStaffId] = useState<string>('');
  const [amount, setAmount] = useState<string>('5000');
  const [installment, setInstallment] = useState<string>('2500');
  const [purpose, setPurpose] = useState<string>('Personal / Emergency');
  const [submitting, setSubmitting] = useState<boolean>(false);

  const formDraft = useMemo(
    () => ({ staffId, amount, installment, purpose }),
    [staffId, amount, installment, purpose]
  );

  const restoreDraft = useCallback(
    (updater: (prev: typeof formDraft) => typeof formDraft) => {
      const next = updater(formDraft);
      if (next.staffId !== undefined) setStaffId(next.staffId);
      if (next.amount !== undefined) setAmount(next.amount);
      if (next.installment !== undefined) setInstallment(next.installment);
      if (next.purpose !== undefined) setPurpose(next.purpose);
    },
    [formDraft]
  );

  const autoSave = useFinanceAutoSave({
    formData: formDraft,
    setFormData: restoreDraft,
    formKey: 'staff_salary_advance',
  });

  useEffect(() => {
    let active = true;
    getStaffList({ page_size: 200 })
      .then((res) => {
        if (!active) return;
        const rows = Array.isArray(res) ? res : res?.results || [];
        setStaffRows(rows);
      })
      .catch(() => {
        if (active) setStaffRows([]);
      });
    return () => {
      active = false;
    };
  }, [activeTenantId]);

  const staffOptions = useMemo(
    () =>
      staffRows.map((s) => ({
        value: s.id,
        label: s.full_name || s.employee_id || 'Staff Member',
        description: [s.employee_id, s.designation].filter(Boolean).join(' • '),
      })),
    [staffRows]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffId) {
      showToast('Please select a staff member', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const principal = parseFloat(amount) || 0;
      await onRequestAdvance({
        staff: staffId,
        principal_amount: principal,
        monthly_installment: parseFloat(installment) || 0,
        remaining_balance: principal,
        purpose,
        status: 'APPROVED',
      });
      autoSave.clearDraft();
      showToast(t('savedSuccess', 'Saved successfully'), 'success');
      onClose();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to submit advance', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col h-full justify-between">
      <DrawerContainer padding="none" className="space-y-6 pt-2">
        <DrawerSection title={t('salaryAdvance', 'Advance & Installment Plan')} icon={WalletIcon}>
          <CustomSelect
            label={t('employee', 'Staff Member')}
            value={staffId}
            onChange={(val: string) => setStaffId(val)}
            options={staffOptions}
            placeholder={t('selectStaffPlaceholder', 'Select staff member...')}
            searchable
            required
          />

          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4 mt-4">
            <CustomInput
              label={t('principalAmountLabel', 'Principal Amount')}
              type="currency"
              currencySymbol="৳"
              value={amount}
              onChange={(val: string) => setAmount(String(val ?? ''))}
              required
            />
            <CustomInput
              label={t('monthlyInstallmentLabel', 'Monthly Installment')}
              type="currency"
              currencySymbol="৳"
              value={installment}
              onChange={(val: string) => setInstallment(String(val ?? ''))}
              required
            />
          </div>

          <div className="mt-4">
            <CustomInput
              multiLanguage={true}
              label={t('narration', 'Purpose / Memo')}
              value={purpose}
              onChange={(val: any) => {
                const text =
                  typeof val === 'string'
                    ? val
                    : val?.en || val?.bn || val?.ar || val?.ur || '';
                setPurpose(String(text));
              }}
              required
            />
          </div>
        </DrawerSection>
      </DrawerContainer>

      <DrawerFooter
        onCancel={onClose}
        onSubmit={true}
        saveLabel={t('salaryAdvance', 'Approve Advance')}
        isSubmitting={submitting}
        saveIcon={WalletIcon}
        showAutoSave
        autoSaveStatus={autoSave.status}
        lastSavedAt={autoSave.lastSavedAt}
      />
    </form>
  );
};
