import React, { useState, useMemo, useCallback } from 'react';
import { DrawerContainer, DrawerSection, DrawerFooter } from '@/components/layout';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomCheckbox from '@/components/ui/CustomCheckbox';
import { ClassSelect, DepartmentSelect, GroupSelect } from '@/components/selectors';
import { InvoiceIcon } from '@/components/ui/Icons';
import { useToast } from '@/context/ToastContext';
import { useFinanceAutoSave } from '../../hooks';
import { useFinanceTranslation } from '../../locales';
import type { ChartOfAccount, FeeFrequency, FeeHead, FeeStructure } from '../../types';

export interface FeeConfigDrawerProps {
  mode: 'head' | 'structure';
  initialHead?: FeeHead | null;
  initialStructure?: FeeStructure | null;
  feeHeads: FeeHead[];
  accounts: ChartOfAccount[];
  onClose: () => void;
  onSaveFeeHead: (payload: Partial<FeeHead>, editId?: string) => Promise<unknown>;
  onSaveFeeStructure: (payload: Partial<FeeStructure>, editId?: string) => Promise<unknown>;
}

export const FeeConfigDrawer: React.FC<FeeConfigDrawerProps> = ({
  mode,
  initialHead = null,
  initialStructure = null,
  feeHeads,
  accounts,
  onClose,
  onSaveFeeHead,
  onSaveFeeStructure,
}) => {
  const { t } = useFinanceTranslation();
  const { showToast } = useToast() as any;

  // FeeHead state
  const [code, setCode] = useState(initialHead?.code || '');
  const [name, setName] = useState(initialHead?.name || '');
  const [nameBn, setNameBn] = useState(initialHead?.name_bn || '');
  const [nameI18n, setNameI18n] = useState<Record<string, string>>(() => ({
    en: initialHead?.name || '',
    bn: initialHead?.name_bn || '',
  }));
  const [frequency, setFrequency] = useState<FeeFrequency>(initialHead?.frequency || 'MONTHLY');
  const [defaultAmount, setDefaultAmount] = useState(
    initialHead ? String(initialHead.default_amount || '') : ''
  );
  const [glAccountId, setGlAccountId] = useState(initialHead?.gl_account || '');
  const [isOptional, setIsOptional] = useState(Boolean(initialHead?.is_optional));

  // FeeStructure state
  const [feeHeadId, setFeeHeadId] = useState(initialStructure?.fee_head || '');
  const [departmentId, setDepartmentId] = useState(initialStructure?.department || '');
  const [classId, setClassId] = useState(initialStructure?.student_class || '');
  const [groupId, setGroupId] = useState(initialStructure?.student_group || '');
  const [structureAmount, setStructureAmount] = useState(
    initialStructure ? String(initialStructure.amount || '') : ''
  );
  const [isActive, setIsActive] = useState(initialStructure?.is_active ?? true);

  const [submitting, setSubmitting] = useState(false);

  const draftData = useMemo(
    () =>
      mode === 'head'
        ? { code, name, nameBn, frequency, defaultAmount, glAccountId, isOptional }
        : { feeHeadId, departmentId, classId, groupId, structureAmount, isActive },
    [
      mode,
      code,
      name,
      nameBn,
      frequency,
      defaultAmount,
      glAccountId,
      isOptional,
      feeHeadId,
      departmentId,
      classId,
      groupId,
      structureAmount,
      isActive,
    ]
  );

  const restoreDraft = useCallback(
    (updater: (prev: any) => any) => {
      const next = updater(draftData);
      if (mode === 'head') {
        if (next.code !== undefined) setCode(next.code);
        if (next.name !== undefined) setName(next.name);
        if (next.nameBn !== undefined) setNameBn(next.nameBn);
        if (next.frequency !== undefined) setFrequency(next.frequency);
        if (next.defaultAmount !== undefined) setDefaultAmount(next.defaultAmount);
        if (next.glAccountId !== undefined) setGlAccountId(next.glAccountId);
        if (next.isOptional !== undefined) setIsOptional(Boolean(next.isOptional));
      } else {
        if (next.feeHeadId !== undefined) setFeeHeadId(next.feeHeadId);
        if (next.departmentId !== undefined) setDepartmentId(next.departmentId);
        if (next.classId !== undefined) setClassId(next.classId);
        if (next.groupId !== undefined) setGroupId(next.groupId);
        if (next.structureAmount !== undefined) setStructureAmount(next.structureAmount);
        if (next.isActive !== undefined) setIsActive(Boolean(next.isActive));
      }
    },
    [draftData, mode]
  );

  const editTargetId = mode === 'head' ? initialHead?.id : initialStructure?.id;
  const autoSave = useFinanceAutoSave({
    formData: draftData,
    setFormData: restoreDraft,
    formKey: `fee_config_${mode}_${editTargetId || 'new'}`,
  });

  const revenueAccounts = useMemo(
    () => [
      { value: '', label: 'Default Revenue Account' },
      ...accounts
        .filter((a) => !a.is_group && a.category === 'REVENUE')
        .map((a) => ({
          value: a.id,
          label: a.name_en,
        })),
    ],
    [accounts]
  );

  const feeHeadOptions = useMemo(
    () =>
      feeHeads.map((fh) => ({
        value: fh.id,
        label: fh.name,
        description: `Default ৳ ${fh.default_amount} (${fh.frequency})`,
      })),
    [feeHeads]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (mode === 'head') {
        if (!code.trim() || !name.trim()) {
          showToast('Code and Fee Head Name are required', 'error');
          setSubmitting(false);
          return;
        }
        await onSaveFeeHead(
          {
            code: code.trim().toUpperCase(),
            name: name.trim(),
            name_bn: nameBn.trim(),
            frequency,
            default_amount: parseFloat(defaultAmount) || 0,
            gl_account: glAccountId || null,
            is_optional: isOptional,
            is_active: true,
          },
          initialHead?.id
        );
      } else {
        if (!feeHeadId || !structureAmount) {
          showToast('Please select a Fee Head and amount', 'error');
          setSubmitting(false);
          return;
        }
        await onSaveFeeStructure(
          {
            fee_head: feeHeadId,
            department: departmentId || null,
            student_class: classId || null,
            student_group: groupId || null,
            amount: parseFloat(structureAmount) || 0,
            is_active: isActive,
          },
          initialStructure?.id
        );
      }
      autoSave.clearDraft();
      showToast(t('savedSuccess', 'Saved successfully'), 'success');
      onClose();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to save configuration', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col h-full justify-between">
      <DrawerContainer padding="none" className="space-y-6 pt-2">
        {mode === 'head' ? (
          <DrawerSection title={t('feeHeads', 'Fee Head Definition')} icon={InvoiceIcon}>
            <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
              <CustomInput
                label={t('feeHeadCode', 'Code')}
                value={code}
                onChange={(val: string) => setCode(String(val ?? ''))}
                placeholder="e.g. TUITION"
                required
              />
              <CustomSelect
                label={t('frequency', 'Frequency')}
                value={frequency}
                onChange={(val: string) => setFrequency(val as FeeFrequency)}
                options={[
                  { value: 'MONTHLY', label: t('frequencyMonthly', 'Monthly') },
                  { value: 'ONCE', label: t('frequencyOnce', 'One-Time / Admission') },
                  { value: 'TERMLY', label: t('frequencyTermly', 'Termly / Semester') },
                  { value: 'ANNUAL', label: t('frequencyAnnual', 'Annual') },
                  { value: 'AD_HOC', label: t('frequencyAdHoc', 'Ad-Hoc') },
                ]}
              />
            </div>

            <div className="mt-4">
              <CustomInput
                multiLanguage={true}
                label={t('feeHeadName', 'Fee Head Name')}
                value={nameI18n}
                onChange={(val: any) => {
                  const obj = typeof val === 'object' && val ? val : { en: String(val ?? '') };
                  setNameI18n(obj);
                  setName(String(obj.en || obj.bn || obj.ar || obj.ur || ''));
                  setNameBn(String(obj.bn || ''));
                }}
                placeholder={t('feeHeadNamePlaceholder', 'Monthly Tuition Fee')}
                required
              />
            </div>

            <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4 mt-4">
              <CustomInput
                label={t('defaultAmountLabel', 'Default Amount')}
                type="currency"
                currencySymbol="৳"
                value={defaultAmount}
                onChange={(val: string) => setDefaultAmount(String(val ?? ''))}
                placeholder="1,500"
              />
              <CustomSelect
                label={t('glAccount', 'Revenue GL Account')}
                value={glAccountId}
                onChange={(val: string) => setGlAccountId(val || '')}
                options={revenueAccounts}
                searchable
              />
            </div>

            <div className="pt-3">
              <CustomCheckbox
                label={t('optionalFeeHeadLabel', 'Optional Fee Head (exclude from mandatory batch billing)')}
                checked={isOptional}
                onChange={(checked: boolean) => setIsOptional(checked)}
              />
            </div>
          </DrawerSection>
        ) : (
          <DrawerSection title={t('configureFee', 'Class Fee Schedule')} icon={InvoiceIcon}>
            <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
              <CustomSelect
                label={t('feeHeads', 'Fee Head')}
                value={feeHeadId}
                onChange={(val: string) => {
                  setFeeHeadId(val);
                  const found = feeHeads.find((f) => f.id === val);
                  if (found && !structureAmount) {
                    setStructureAmount(String(found.default_amount || ''));
                  }
                }}
                options={feeHeadOptions}
                searchable
                required
              />
              <CustomInput
                label={t('amount', 'Schedule Amount')}
                type="currency"
                currencySymbol="৳"
                value={structureAmount}
                onChange={(val: string) => setStructureAmount(String(val ?? ''))}
                placeholder="1500"
                required
              />
            </div>

            <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4 mt-4">
              <DepartmentSelect
                value={departmentId}
                onChange={(val: string) => {
                  setDepartmentId(val || '');
                  setClassId('');
                  setGroupId('');
                }}
                allowAll
                allValue=""
              />
              <ClassSelect
                label={t('classLabel', 'Target Class')}
                value={classId}
                departmentId={departmentId || null}
                onChange={(val: string) => {
                  setClassId(val || '');
                  setGroupId('');
                }}
                allowAll
                allValue=""
                allLabel={t('allClasses', 'All Classes')}
              />
            </div>

            <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4 mt-4 items-center">
              <GroupSelect
                label={t('groupLabel', 'Target Group')}
                value={groupId}
                classId={classId || null}
                onChange={(val: string) => setGroupId(val || '')}
                allowAll
                allValue=""
              />
              <div className="pt-5">
                <CustomCheckbox
                  label={t('scheduleActiveLabel', 'Schedule Active')}
                  checked={isActive}
                  onChange={(checked: boolean) => setIsActive(checked)}
                />
              </div>
            </div>
          </DrawerSection>
        )}
      </DrawerContainer>

      <DrawerFooter
        onCancel={onClose}
        onSubmit={true}
        saveLabel="Save Configuration"
        isSubmitting={submitting}
        saveIcon={InvoiceIcon}
        showAutoSave
        autoSaveStatus={autoSave.status}
        lastSavedAt={autoSave.lastSavedAt}
      />
    </form>
  );
};
