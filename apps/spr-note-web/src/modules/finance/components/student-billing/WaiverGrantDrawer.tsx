import React, { useState, useEffect, useMemo, useCallback } from 'react';
import apiClient from '@/api/axios';
import { DrawerContainer, DrawerSection, DrawerFooter } from '@/components/layout';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import ReusableCalendar from '@/components/common/ReusableCalendar';
import { ReceiptPercentIcon } from '@/components/ui/Icons';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { useFinanceAutoSave } from '../../hooks';
import { useFinanceTranslation } from '../../locales';
import type { StudentFeeWaiver, FeeHead, WaiverType } from '../../types';

export interface WaiverGrantDrawerProps {
  onClose: () => void;
  feeHeads: FeeHead[];
  onGrantWaiver: (payload: Partial<StudentFeeWaiver>) => Promise<StudentFeeWaiver>;
}

export const WaiverGrantDrawer: React.FC<WaiverGrantDrawerProps> = ({
  onClose,
  feeHeads,
  onGrantWaiver,
}) => {
  const { t } = useFinanceTranslation();
  const { showToast } = useToast() as any;
  const { activeTenantId } = useTenant() as any;

  const [students, setStudents] = useState<Array<{ id: string; name_en?: string; uniq_id?: string }>>([]);
  const [studentId, setStudentId] = useState('');
  const [feeHeadId, setFeeHeadId] = useState('');
  const [waiverType, setWaiverType] = useState<WaiverType>('PERCENTAGE');
  const [discountValue, setDiscountValue] = useState<string>('50');
  const [reason, setReason] = useState<string>('Merit Scholarship');
  const [validFrom, setValidFrom] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const formDraft = useMemo(
    () => ({ studentId, feeHeadId, waiverType, discountValue, reason, validFrom }),
    [studentId, feeHeadId, waiverType, discountValue, reason, validFrom]
  );

  const restoreDraft = useCallback(
    (updater: (prev: typeof formDraft) => typeof formDraft) => {
      const next = updater(formDraft);
      if (next.studentId !== undefined) setStudentId(next.studentId);
      if (next.feeHeadId !== undefined) setFeeHeadId(next.feeHeadId);
      if (next.waiverType !== undefined) setWaiverType(next.waiverType);
      if (next.discountValue !== undefined) setDiscountValue(next.discountValue);
      if (next.reason !== undefined) setReason(next.reason);
      if (next.validFrom !== undefined) setValidFrom(next.validFrom);
    },
    [formDraft]
  );

  const autoSave = useFinanceAutoSave({
    formData: formDraft,
    setFormData: restoreDraft,
    formKey: 'waiver_grant',
  });

  useEffect(() => {
    let active = true;
    apiClient
      .get('/api/v1/students/', { params: { all: true, page_size: 500 } })
      .then((res) => {
        if (!active) return;
        setStudents(Array.isArray(res.data) ? res.data : res.data?.results || []);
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
        label: s.name_en || s.uniq_id || 'Student',
        description: s.uniq_id || '',
      })),
    [students]
  );

  const feeHeadOptions = useMemo(
    () => [
      { value: '', label: t('allFeeHeadsOption', 'All Applicable Fee Heads') },
      ...feeHeads.map((fh) => ({
        value: fh.id,
        label: fh.name,
      })),
    ],
    [feeHeads, t]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentId) {
      showToast(t('selectStudentPlaceholder', 'Select student...'), 'error');
      return;
    }

    setSubmitting(true);
    try {
      await onGrantWaiver({
        student: studentId,
        fee_head: feeHeadId || null,
        waiver_type: waiverType,
        discount_value: parseFloat(discountValue) || 0,
        reason,
        valid_from: validFrom,
      });
      autoSave.clearDraft();
      showToast(t('savedSuccess', 'Saved successfully'), 'success');
      onClose();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to grant waiver', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col h-full justify-between">
      <DrawerContainer padding="none" className="space-y-6 pt-2">
        <DrawerSection title={t('student', 'Student & Fee Head Target')} icon={ReceiptPercentIcon}>
          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
            <CustomSelect
              label={t('student', 'Student')}
              value={studentId}
              onChange={(val: string) => setStudentId(val)}
              options={studentOptions}
              placeholder={t('selectStudentPlaceholder', 'Select student...')}
              searchable
              required
            />
            <CustomSelect
              label={t('feeHeads', 'Target Fee Head')}
              value={feeHeadId}
              onChange={(val: string) => setFeeHeadId(val || '')}
              options={feeHeadOptions}
            />
          </div>
        </DrawerSection>

        <DrawerSection title={t('waivers', 'Discount Rules & Validity')} icon={ReceiptPercentIcon}>
          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
            <CustomSelect
              label={t('waiverTypeLabel', 'Waiver Type')}
              value={waiverType}
              onChange={(val: string) => setWaiverType(val as WaiverType)}
              options={[
                { value: 'PERCENTAGE', label: t('waiverPercentOption', 'Percentage Discount (%)') },
                { value: 'FIXED_AMOUNT', label: t('waiverFixedOption', 'Fixed Amount (৳)') },
                { value: 'FULL_SCHOLARSHIP', label: t('waiverFullOption', '100% Full Scholarship') },
              ]}
            />
            <CustomInput
              label={
                waiverType === 'PERCENTAGE'
                  ? t('discountPercentLabel', 'Discount (%)')
                  : t('discountAmountLabel', 'Discount Amount (৳)')
              }
              type="number"
              min="0"
              step="0.01"
              value={discountValue}
              onChange={(val: string) => setDiscountValue(String(val ?? ''))}
              required
            />
          </div>

          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4 mt-4">
            <ReusableCalendar
              label={t('voucherDate', 'Effective From')}
              selectedDate={validFrom}
              onSelectDate={(val: string) => setValidFrom(String(val || ''))}
              required
            />
            <CustomInput
              multiLanguage={true}
              label={t('reasonJustificationLabel', 'Reason / Justification')}
              value={reason}
              onChange={(val: any) => {
                const text =
                  typeof val === 'string'
                    ? val
                    : val?.en || val?.bn || val?.ar || val?.ur || '';
                setReason(String(text));
              }}
              required
            />
          </div>
        </DrawerSection>
      </DrawerContainer>

      <DrawerFooter
        onCancel={onClose}
        onSubmit={true}
        saveLabel={t('grantWaiver', 'Grant Waiver')}
        isSubmitting={submitting}
        saveIcon={ReceiptPercentIcon}
        showAutoSave
        autoSaveStatus={autoSave.status}
        lastSavedAt={autoSave.lastSavedAt}
      />
    </form>
  );
};
