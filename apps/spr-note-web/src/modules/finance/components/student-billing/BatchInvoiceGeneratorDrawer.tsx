import React, { useState, useMemo, useCallback } from 'react';
import { DrawerContainer, DrawerSection, DrawerFooter } from '@/components/layout';
import CustomInput from '@/components/ui/custom-input';
import { ClassSelect, GroupSelect } from '@/components/selectors';
import { InvoiceIcon } from '@/components/ui/Icons';
import { useToast } from '@/context/ToastContext';
import { useFinanceAutoSave } from '../../hooks';
import { useFinanceTranslation } from '../../locales';

export interface BatchInvoiceGeneratorDrawerProps {
  onClose: () => void;
  onRunBatch: (payload: {
    billing_month: string;
    due_date: string;
    class_id?: string;
    group_id?: string;
    branch_id?: string;
  }) => Promise<{ message: string; created_count: number; skipped_count: number }>;
}

export const BatchInvoiceGeneratorDrawer: React.FC<BatchInvoiceGeneratorDrawerProps> = ({
  onClose,
  onRunBatch,
}) => {
  const { t } = useFinanceTranslation();
  const { showToast } = useToast() as any;

  const [billingMonth, setBillingMonth] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [dueDate, setDueDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(15);
    return d.toISOString().split('T')[0];
  });
  const [classId, setClassId] = useState<string>('');
  const [groupId, setGroupId] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  const formDraft = useMemo(
    () => ({ billingMonth, dueDate, classId, groupId }),
    [billingMonth, dueDate, classId, groupId]
  );

  const restoreDraft = useCallback(
    (updater: (prev: typeof formDraft) => typeof formDraft) => {
      const next = updater(formDraft);
      if (next.billingMonth !== undefined) setBillingMonth(next.billingMonth);
      if (next.dueDate !== undefined) setDueDate(next.dueDate);
      if (next.classId !== undefined) setClassId(next.classId);
      if (next.groupId !== undefined) setGroupId(next.groupId);
    },
    [formDraft]
  );

  const autoSave = useFinanceAutoSave({
    formData: formDraft,
    setFormData: restoreDraft,
    formKey: 'batch_invoice_generator',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!billingMonth || !dueDate) {
      showToast('Please select billing month and due date', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await onRunBatch({
        billing_month: billingMonth,
        due_date: dueDate,
        class_id: classId || undefined,
        group_id: groupId || undefined,
      });
      autoSave.clearDraft();
      showToast(res.message || t('batchSuccess', 'Batch invoices generated successfully'), 'success');
      onClose();
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : 'Failed to generate batch invoices',
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col h-full justify-between">
      <DrawerContainer padding="none" className="space-y-6 pt-2">
        <DrawerSection title={t('billingMonth', 'Billing Period & Due Date')} icon={InvoiceIcon}>
          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
            <CustomInput
              label={t('billingMonth', 'Billing Month')}
              type="month"
              value={billingMonth}
              onChange={(val: string) => setBillingMonth(String(val ?? ''))}
              required
            />
            <CustomInput
              label={t('dueDate', 'Due Date')}
              type="date"
              value={dueDate}
              onChange={(val: string) => setDueDate(String(val ?? ''))}
              required
            />
          </div>
        </DrawerSection>

        <DrawerSection title={t('classLabel', 'Target Scope')} icon={InvoiceIcon}>
          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
            <ClassSelect
              label={t('classLabel', 'Class')}
              value={classId}
              onChange={(val: string) => {
                setClassId(val || '');
                setGroupId('');
              }}
              allowAll
              allValue=""
              allLabel={t('allClasses', 'All Classes')}
            />
            <GroupSelect
              label={t('groupLabel', 'Group / Track')}
              value={groupId}
              classId={classId || null}
              onChange={(val: string) => setGroupId(val || '')}
              allowAll
              allValue=""
            />
          </div>
        </DrawerSection>
      </DrawerContainer>

      <DrawerFooter
        onCancel={onClose}
        onSubmit={true}
        saveLabel={t('batchInvoicing', 'Generate Invoices')}
        isSubmitting={submitting}
        saveIcon={InvoiceIcon}
        showAutoSave
        autoSaveStatus={autoSave.status}
        lastSavedAt={autoSave.lastSavedAt}
      />
    </form>
  );
};
