import React, { useState, useMemo, useCallback, useEffect } from 'react';
import apiClient from '@/api/axios';
import { DrawerContainer, DrawerSection, DrawerFooter } from '@/components/layout';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import SegmentedSwitch from '@/components/ui/SegmentedSwitch';
import ReusableCalendar from '@/components/common/ReusableCalendar';
import { ClassSelect, GroupSelect } from '@/components/selectors';
import { InvoiceIcon, UsersIcon, UserIcon, CalendarIcon } from '@/components/ui/Icons';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { financePoliciesStore } from '@/stores/financePoliciesStore';
import { useFinanceAutoSave } from '../../hooks';
import { useFinanceTranslation } from '../../locales';

function buildConsecutiveMonths(startYm: string, count = 12): string[] {
  const parts = String(startYm || '').split('-').map(Number);
  if (parts.length !== 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return [];
  const res: string[] = [];
  let y = parts[0];
  let m = parts[1];
  for (let i = 0; i < count; i += 1) {
    res.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return res;
}

export interface BatchInvoiceGeneratorDrawerProps {
  onClose: () => void;
  onRunBatch: (payload: {
    billing_month: string;
    billing_months?: string[];
    custom_monthly_amount?: number | string;
    due_date: string;
    student_id?: string;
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
  const { activeTenantId } = useTenant() as any;
  const currencySymbol = financePoliciesStore.getPolicies(activeTenantId).currency_symbol || '৳';

  const [invoiceScope, setInvoiceScope] = useState<'batch' | 'single'>('batch');
  const [billingCycle, setBillingCycle] = useState<'single_month' | 'full_year'>('single_month');
  const [students, setStudents] = useState<Array<{ id: string; name_en?: string; name_bn?: string; uniq_id?: string; class_name?: string }>>([]);
  const [studentId, setStudentId] = useState<string>('');
  const [agreedMonthlyAmount, setAgreedMonthlyAmount] = useState<string>('');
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

  const studentOptions = useMemo(
    () =>
      students.map((s) => ({
        value: s.id,
        label: s.name_en || s.name_bn || s.uniq_id || 'Student',
        description: [s.uniq_id, s.class_name].filter(Boolean).join(' • '),
      })),
    [students]
  );

  const formDraft = useMemo(
    () => ({ invoiceScope, billingCycle, studentId, agreedMonthlyAmount, billingMonth, dueDate, classId, groupId }),
    [invoiceScope, billingCycle, studentId, agreedMonthlyAmount, billingMonth, dueDate, classId, groupId]
  );

  const restoreDraft = useCallback(
    (updater: (prev: typeof formDraft) => typeof formDraft) => {
      const next = updater(formDraft);
      if (next.invoiceScope === 'single' || next.invoiceScope === 'batch') {
        setInvoiceScope(next.invoiceScope);
      }
      if (next.billingCycle === 'single_month' || next.billingCycle === 'full_year') {
        setBillingCycle(next.billingCycle);
      }
      if (next.studentId !== undefined) setStudentId(next.studentId);
      if (next.agreedMonthlyAmount !== undefined) setAgreedMonthlyAmount(next.agreedMonthlyAmount);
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
    if (invoiceScope === 'single' && !studentId) {
      showToast(t('selectStudentPlaceholder', 'Select student...'), 'error');
      return;
    }

    const monthsBatch =
      billingCycle === 'full_year' ? buildConsecutiveMonths(billingMonth, 12) : [billingMonth];

    setSubmitting(true);
    try {
      const res = await onRunBatch({
        billing_month: billingMonth,
        ...(billingCycle === 'full_year' ? { billing_months: monthsBatch } : {}),
        due_date: dueDate,
        ...(invoiceScope === 'single'
          ? {
              student_id: studentId,
              ...(agreedMonthlyAmount && parseFloat(agreedMonthlyAmount) >= 0
                ? { custom_monthly_amount: agreedMonthlyAmount }
                : {}),
            }
          : {
              class_id: classId || undefined,
              group_id: groupId || undefined,
            }),
      });
      autoSave.clearDraft();
      showToast(res.message || t('batchSuccess', 'Invoices generated successfully'), 'success');
      onClose();
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : 'Failed to generate invoices',
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col h-full justify-between">
      <DrawerContainer padding="none" className="space-y-6 pt-2">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <SegmentedSwitch<'batch' | 'single'>
            value={invoiceScope}
            onChange={(val) => setInvoiceScope(val)}
            options={[
              {
                value: 'batch',
                label: t('batchInvoicing', 'Batch Invoicing'),
                icon: UsersIcon,
              },
              {
                value: 'single',
                label: t('singleInvoiceLabel', 'Single Invoice'),
                icon: UserIcon,
              },
            ]}
          />

          <SegmentedSwitch<'single_month' | 'full_year'>
            size="sm"
            value={billingCycle}
            onChange={(val) => setBillingCycle(val)}
            options={[
              {
                value: 'single_month',
                label: t('singleMonthCycle', 'Single Month'),
                icon: CalendarIcon,
              },
              {
                value: 'full_year',
                label: t('fullYearCycle', 'Full Year (12 Months)'),
                icon: InvoiceIcon,
              },
            ]}
          />
        </div>

        <DrawerSection title={t('billingCycleLabel', 'Billing Period & Due Date')} icon={InvoiceIcon}>
          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
            <ReusableCalendar
              pickerMode={billingCycle === 'full_year' ? 'year' : 'month'}
              label={
                billingCycle === 'full_year'
                  ? t('billingYearLabel', 'Billing Year (12 Months)')
                  : t('billingMonth', 'Billing Month')
              }
              selectedDate={
                billingCycle === 'full_year'
                  ? billingMonth.slice(0, 4)
                  : billingMonth
              }
              onSelectDate={(val: string) => {
                const clean = String(val ?? '').trim();
                if (!clean) {
                  setBillingMonth('');
                  return;
                }
                if (billingCycle === 'full_year') {
                  setBillingMonth(`${clean.slice(0, 4)}-01`);
                } else {
                  setBillingMonth(clean.slice(0, 7));
                }
              }}
              placeholder={
                billingCycle === 'full_year' ? 'Select Year' : 'Select Month & Year'
              }
              required
            />
            <ReusableCalendar
              label={t('dueDate', 'Due Date')}
              selectedDate={dueDate}
              onSelectDate={(val: string) => setDueDate(String(val || ''))}
              required
            />
          </div>
          {billingCycle === 'full_year' && (
            <p className="text-[11px] theme-text-secondary mt-2.5 leading-relaxed">
              {t(
                'fullYearHint',
                'Generates monthly bills across 12 consecutive months starting from the selected month, auto-applying scholarships & fee schedules.'
              )}
            </p>
          )}
        </DrawerSection>

        <DrawerSection title={t('classLabel', 'Target Scope')} icon={InvoiceIcon}>
          {invoiceScope === 'single' ? (
            <div className="space-y-4">
              <CustomSelect
                label={t('student', 'Select Student')}
                value={studentId}
                onChange={(val: string) => setStudentId(val || '')}
                options={studentOptions}
                placeholder={t('selectStudentPlaceholder', 'Select student...')}
                searchable
                required
              />
              <CustomInput
                label={t('agreedMonthlyFeeLabel', 'Agreed Fixed Monthly Fee (Optional)')}
                type="currency"
                currencySymbol={currencySymbol}
                value={agreedMonthlyAmount}
                onChange={(val: string) => setAgreedMonthlyAmount(String(val ?? ''))}
                placeholder="0.00"
              />
            </div>
          ) : (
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
          )}
        </DrawerSection>
      </DrawerContainer>

      <DrawerFooter
        onCancel={onClose}
        onSubmit={true}
        saveLabel={
          invoiceScope === 'single'
            ? t('createSingleInvoiceBtn', 'Generate Single Invoice')
            : t('batchInvoicing', 'Generate Batch Invoices')
        }
        isSubmitting={submitting}
        saveIcon={InvoiceIcon}
        showAutoSave
        autoSaveStatus={autoSave.status}
        lastSavedAt={autoSave.lastSavedAt}
      />
    </form>
  );
};
