import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { getStaffList } from '@/api/staff';
import { DrawerContainer, DrawerSection, DrawerFooter } from '@/components/layout';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomCheckbox from '@/components/ui/CustomCheckbox';
import { CalculatorIcon } from '@/components/ui/Icons';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { useFinanceAutoSave } from '../../hooks';
import { useFinanceTranslation } from '../../locales';
import type {
  CalculationType,
  ChartOfAccount,
  PayHeadType,
  StaffPayHead,
  StaffSalaryStructureItem,
} from '../../types';

export interface SalaryConfigDrawerProps {
  mode: 'pay_head' | 'salary_item';
  payHeads: StaffPayHead[];
  accounts: ChartOfAccount[];
  onClose: () => void;
  onCreatePayHead: (payload: Partial<StaffPayHead>) => Promise<unknown>;
  onCreateSalaryItem: (payload: Partial<StaffSalaryStructureItem>) => Promise<unknown>;
}

export const SalaryConfigDrawer: React.FC<SalaryConfigDrawerProps> = ({
  mode,
  payHeads,
  accounts,
  onClose,
  onCreatePayHead,
  onCreateSalaryItem,
}) => {
  const { t } = useFinanceTranslation();
  const { showToast } = useToast() as any;
  const { activeTenantId } = useTenant() as any;

  // Pay Head state
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [nameBn, setNameBn] = useState('');
  const [nameI18n, setNameI18n] = useState<Record<string, string>>({});
  const [headType, setHeadType] = useState<PayHeadType>('EARNING');
  const [glAccountId, setGlAccountId] = useState('');
  const [isTaxable, setIsTaxable] = useState(false);

  // Salary Structure Item state
  const [staffRows, setStaffRows] = useState<
    Array<{ id: string; full_name?: string; employee_id?: string }>
  >([]);
  const [staffId, setStaffId] = useState('');
  const [payHeadId, setPayHeadId] = useState('');
  const [calcType, setCalcType] = useState<CalculationType>('FIXED');
  const [amountOrPercent, setAmountOrPercent] = useState('');

  const [submitting, setSubmitting] = useState(false);

  const formDraft = useMemo(
    () =>
      mode === 'pay_head'
        ? { code, name, headType, glAccountId, isTaxable }
        : { staffId, payHeadId, calcType, amountOrPercent },
    [mode, code, name, headType, glAccountId, isTaxable, staffId, payHeadId, calcType, amountOrPercent]
  );

  const restoreDraft = useCallback(
    (updater: (prev: any) => any) => {
      const next = updater(formDraft);
      if (mode === 'pay_head') {
        if (next.code !== undefined) setCode(next.code);
        if (next.name !== undefined) setName(next.name);
        if (next.headType !== undefined) setHeadType(next.headType);
        if (next.glAccountId !== undefined) setGlAccountId(next.glAccountId);
        if (next.isTaxable !== undefined) setIsTaxable(Boolean(next.isTaxable));
      } else {
        if (next.staffId !== undefined) setStaffId(next.staffId);
        if (next.payHeadId !== undefined) setPayHeadId(next.payHeadId);
        if (next.calcType !== undefined) setCalcType(next.calcType);
        if (next.amountOrPercent !== undefined) setAmountOrPercent(next.amountOrPercent);
      }
    },
    [formDraft, mode]
  );

  const autoSave = useFinanceAutoSave({
    formData: formDraft,
    setFormData: restoreDraft,
    formKey: `salary_config_${mode}`,
  });

  useEffect(() => {
    if (mode !== 'salary_item') return;
    let active = true;
    getStaffList({ page_size: 200 })
      .then((res) => {
        if (!active) return;
        setStaffRows(Array.isArray(res) ? res : res?.results || []);
      })
      .catch(() => {
        if (active) setStaffRows([]);
      });
    return () => {
      active = false;
    };
  }, [mode, activeTenantId]);

  const glOptions = useMemo(
    () => [
      { value: '', label: 'Default Expense / Liability Account' },
      ...accounts
        .filter((a) => !a.is_group)
        .map((a) => ({ value: a.id, label: a.name_en })),
    ],
    [accounts]
  );

  const staffOptions = useMemo(
    () =>
      staffRows.map((s) => ({
        value: s.id,
        label: s.full_name || s.employee_id || 'Staff Member',
      })),
    [staffRows]
  );

  const payHeadOptions = useMemo(
    () =>
      payHeads.map((ph) => ({
        value: ph.id,
        label: ph.name,
        description: ph.head_type,
      })),
    [payHeads]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (mode === 'pay_head') {
        await onCreatePayHead({
          code: code.trim().toUpperCase(),
          name: name.trim(),
          name_bn: nameBn.trim(),
          head_type: headType,
          gl_account: glAccountId || null,
          is_taxable: isTaxable,
          is_active: true,
        });
      } else {
        if (!staffId || !payHeadId || !amountOrPercent) {
          showToast('Staff, Pay Head and Amount/% are required', 'error');
          setSubmitting(false);
          return;
        }
        await onCreateSalaryItem({
          staff: staffId,
          pay_head: payHeadId,
          calculation_type: calcType,
          amount_or_percent: parseFloat(amountOrPercent) || 0,
          is_active: true,
        });
      }
      autoSave.clearDraft();
      showToast(t('savedSuccess', 'Saved successfully'), 'success');
      onClose();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col h-full justify-between">
      <DrawerContainer padding="none" className="space-y-6 pt-2">
        {mode === 'pay_head' ? (
          <DrawerSection title={t('payHeads', 'Salary Pay Head')} icon={CalculatorIcon}>
            <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
              <CustomInput
                label={t('feeHeadCode', 'Code')}
                value={code}
                onChange={(val: string) => setCode(String(val ?? ''))}
                placeholder="e.g. HRA"
                required
              />
              <CustomSelect
                label={t('voucherType', 'Type')}
                value={headType}
                onChange={(val: string) => setHeadType(val as PayHeadType)}
                options={[
                  { value: 'EARNING', label: t('earningAllowanceOption', 'Earning / Allowance') },
                  { value: 'DEDUCTION', label: t('deductionOption', 'Deduction / Contribution') },
                ]}
              />
            </div>

            <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4 mt-4">
              <CustomInput
                multiLanguage={true}
                label={t('payHeadNameLabel', 'Pay Head Name')}
                value={nameI18n}
                onChange={(val: any) => {
                  const obj = typeof val === 'object' && val ? val : { en: String(val ?? '') };
                  setNameI18n(obj);
                  setName(String(obj.en || obj.bn || obj.ar || obj.ur || ''));
                  setNameBn(String(obj.bn || ''));
                }}
                placeholder="House Rent Allowance"
                required
              />
              <CustomSelect
                label={t('glAccount', 'Linked GL Account')}
                value={glAccountId}
                onChange={(val: string) => setGlAccountId(val || '')}
                options={glOptions}
                searchable
              />
            </div>

            <div className="pt-3">
              <CustomCheckbox
                label={t('taxableComponentLabel', 'Taxable Component')}
                checked={isTaxable}
                onChange={(checked: boolean) => setIsTaxable(checked)}
              />
            </div>
          </DrawerSection>
        ) : (
          <DrawerSection title={t('configureSalary', 'Assign Salary Rule')} icon={CalculatorIcon}>
            <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
              <CustomSelect
                label={t('employee', 'Staff Member')}
                value={staffId}
                onChange={(val: string) => setStaffId(val)}
                options={staffOptions}
                searchable
                required
              />
              <CustomSelect
                label={t('payHeads', 'Pay Head')}
                value={payHeadId}
                onChange={(val: string) => setPayHeadId(val)}
                options={payHeadOptions}
                searchable
                required
              />
            </div>

            <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4 mt-4">
              <CustomSelect
                label={t('calculationType', 'Calculation')}
                value={calcType}
                onChange={(val: string) => setCalcType(val as CalculationType)}
                options={[
                  { value: 'FIXED', label: t('fixedAmountOption', 'Fixed Amount (৳)') },
                  { value: 'PERCENTAGE_OF_BASIC', label: t('percentOfBasicOption', '% of Basic Salary') },
                ]}
              />
              <CustomInput
                label={t('amountOrPercent', 'Value')}
                type="number"
                min="0"
                step="0.01"
                value={amountOrPercent}
                onChange={(val: string) => setAmountOrPercent(String(val ?? ''))}
                placeholder={calcType === 'FIXED' ? '3000' : '20'}
                required
              />
            </div>
          </DrawerSection>
        )}
      </DrawerContainer>

      <DrawerFooter
        onCancel={onClose}
        onSubmit={true}
        saveLabel={t('saveBtn', 'Save')}
        isSubmitting={submitting}
        saveIcon={CalculatorIcon}
        showAutoSave
        autoSaveStatus={autoSave.status}
        lastSavedAt={autoSave.lastSavedAt}
      />
    </form>
  );
};
