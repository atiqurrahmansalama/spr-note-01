import React, { useState, useMemo, useCallback, useEffect } from 'react';
import apiClient from '@/api/axios';
import { DrawerContainer, DrawerSection, DrawerFooter } from '@/components/layout';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import SegmentedSwitch from '@/components/ui/SegmentedSwitch';
import ReusableCalendar from '@/components/common/ReusableCalendar';
import {
  AcademicYearSelect,
  DepartmentSelect,
  ClassSelect,
  SectionSelect,
  type AcademicYearOption,
} from '@/components/selectors';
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
    department_id?: string;
    class_id?: string;
    section_id?: string;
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
  const [academicYearId, setAcademicYearId] = useState<string>('');
  const [academicYearStartYm, setAcademicYearStartYm] = useState<string>('');
  const [billingMonth, setBillingMonth] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [dueDate, setDueDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(15);
    return d.toISOString().split('T')[0];
  });

  // Dynamic cascading academic filters — hidden automatically when option count is 0
  const [departmentId, setDepartmentId] = useState<string>('');
  const [classId, setClassId] = useState<string>('');
  const [sectionId, setSectionId] = useState<string>('');
  const [deptCount, setDeptCount] = useState<number>(-1);
  const [classCount, setClassCount] = useState<number>(-1);
  const [sectionCount, setSectionCount] = useState<number>(-1);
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
    () => ({
      invoiceScope,
      billingCycle,
      studentId,
      agreedMonthlyAmount,
      academicYearId,
      billingMonth,
      dueDate,
      departmentId,
      classId,
      sectionId,
    }),
    [
      invoiceScope,
      billingCycle,
      studentId,
      agreedMonthlyAmount,
      academicYearId,
      billingMonth,
      dueDate,
      departmentId,
      classId,
      sectionId,
    ]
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
      if (next.academicYearId !== undefined) setAcademicYearId(next.academicYearId);
      if (next.billingMonth !== undefined) setBillingMonth(next.billingMonth);
      if (next.dueDate !== undefined) setDueDate(next.dueDate);
      if (next.departmentId !== undefined) setDepartmentId(next.departmentId);
      if (next.classId !== undefined) setClassId(next.classId);
      if (next.sectionId !== undefined) setSectionId(next.sectionId);
    },
    [formDraft]
  );

  const autoSave = useFinanceAutoSave({
    formData: formDraft,
    setFormData: restoreDraft,
    formKey: 'batch_invoice_generator',
  });

  const handleAcademicYearChange = (val: string, opt?: AcademicYearOption | null) => {
    setAcademicYearId(val || '');
    if (opt?.startDate && /^\d{4}-\d{2}/.test(opt.startDate)) {
      const ym = opt.startDate.slice(0, 7);
      setAcademicYearStartYm(ym);
      setBillingMonth(ym);
    } else {
      setAcademicYearStartYm('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveStartMonth =
      billingCycle === 'full_year' ? academicYearStartYm || billingMonth : billingMonth;

    if (billingCycle === 'full_year' && !academicYearId) {
      showToast(t('academicYearRequired', 'Please select an academic year'), 'error');
      return;
    }
    if (!effectiveStartMonth || !dueDate) {
      showToast('Please select billing month and due date', 'error');
      return;
    }
    if (invoiceScope === 'single' && !studentId) {
      showToast(t('selectStudentPlaceholder', 'Select student...'), 'error');
      return;
    }

    const monthsBatch =
      billingCycle === 'full_year'
        ? buildConsecutiveMonths(effectiveStartMonth, 12)
        : [effectiveStartMonth];

    setSubmitting(true);
    try {
      const res = await onRunBatch({
        billing_month: effectiveStartMonth,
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
              department_id: departmentId || undefined,
              class_id: classId || undefined,
              section_id: sectionId || undefined,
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

  const showDept = deptCount !== 0;
  const showClass = classCount !== 0;
  const showSection = Boolean(classId) && sectionCount !== 0;

  return (
    <form onSubmit={handleSubmit} className="flex flex-col h-full justify-between">
      <DrawerContainer padding="none" className="space-y-6 pt-2">
        {/* Top Scope Switch Only (Batch vs Single) */}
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

        {/* Billing Schedule Section (Cycle switch lives cleanly inside this section) */}
        <DrawerSection title={t('billingCycleLabel', 'Billing Schedule & Due Date')} icon={CalendarIcon}>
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
                label: t('fullYearCycle', 'Full Academic Year'),
                icon: InvoiceIcon,
              },
            ]}
          />

          {/* Compact 2-column row even on small screens */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 pt-1">
            {billingCycle === 'full_year' ? (
              <AcademicYearSelect
                label={t('academicYear', 'Academic Year')}
                value={academicYearId}
                onChange={handleAcademicYearChange}
                size="sm"
                required
              />
            ) : (
              <ReusableCalendar
                pickerMode="month"
                label={t('billingMonth', 'Billing Month')}
                selectedDate={billingMonth}
                onSelectDate={(val: string) => {
                  const clean = String(val ?? '').trim();
                  setBillingMonth(clean ? clean.slice(0, 7) : '');
                }}
                placeholder="Select Month"
                required
              />
            )}

            <ReusableCalendar
              label={t('dueDate', 'Due Date')}
              selectedDate={dueDate}
              onSelectDate={(val: string) => setDueDate(String(val || ''))}
              required
            />
          </div>

          {billingCycle === 'full_year' && (
            <p className="text-[11px] theme-text-secondary leading-relaxed">
              {t(
                'fullYearHint',
                'Generates monthly bills across 12 consecutive months for the selected academic year, auto-applying scholarships & fee schedules.'
              )}
            </p>
          )}
        </DrawerSection>

        {/* Target Scope Section */}
        <DrawerSection title={t('targetScopeLabel', 'Target Scope')} icon={InvoiceIcon}>
          {invoiceScope === 'single' ? (
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3 items-end">
              <CustomSelect
                label={t('student', 'Student Name')}
                value={studentId}
                onChange={(val: string) => setStudentId(val || '')}
                options={studentOptions}
                placeholder={t('selectStudentPlaceholder', 'Select student...')}
                searchable
                required
              />
              <CustomInput
                label={t('agreedMonthlyFeeLabel', 'Monthly Fee')}
                type="currency"
                currencySymbol={currencySymbol}
                value={agreedMonthlyAmount}
                onChange={(val: string) => setAgreedMonthlyAmount(String(val ?? ''))}
                placeholder="0.00"
              />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              {showDept && (
                <DepartmentSelect
                  label={t('departmentLabel', 'Department')}
                  value={departmentId}
                  onChange={(val: string) => {
                    setDepartmentId(val || '');
                    setClassId('');
                    setSectionId('');
                  }}
                  allowAll
                  allValue=""
                  allLabel={t('allDepartments', 'All Departments')}
                  size="sm"
                  onDepartmentsLoaded={(list) => setDeptCount(Array.isArray(list) ? list.length : 0)}
                />
              )}

              {showClass && (
                <ClassSelect
                  label={t('classLabel', 'Class')}
                  value={classId}
                  departmentId={departmentId || null}
                  onChange={(val: string) => {
                    setClassId(val || '');
                    setSectionId('');
                  }}
                  allowAll
                  allValue=""
                  allLabel={t('allClasses', 'All Classes')}
                  size="sm"
                  onClassesLoaded={(list) => setClassCount(Array.isArray(list) ? list.length : 0)}
                />
              )}

              {showSection && (
                <div className="col-span-2">
                  <SectionSelect
                    label={t('sectionLabel', 'Section')}
                    value={sectionId}
                    classId={classId}
                    onChange={(val: string) => setSectionId(val || '')}
                    allowAll
                    allValue=""
                    allLabel={t('allSections', 'All Sections')}
                    size="sm"
                    onSectionsLoaded={(list) => setSectionCount(Array.isArray(list) ? list.length : 0)}
                  />
                </div>
              )}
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
