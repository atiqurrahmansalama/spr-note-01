import React, { useState, useMemo, useCallback } from 'react';
import { DrawerContainer, DrawerSection, DrawerFooter } from '@/components/layout';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomButton from '@/components/ui/CustomButton';
import { ScaleIcon, PlusIcon, TrashIcon } from '@/components/ui/Icons';
import { useToast } from '@/context/ToastContext';
import { useFinanceAutoSave } from '../../hooks';
import { useFinanceTranslation } from '../../locales';
import type { ChartOfAccount, InstitutionalFund, VoucherType, EntryType } from '../../types';

export interface CreateVoucherDrawerProps {
  onClose: () => void;
  accounts: ChartOfAccount[];
  funds: InstitutionalFund[];
  onCreateVoucher: (payload: Record<string, unknown>) => Promise<unknown>;
}

interface VoucherLineInput {
  id: string;
  account_id: string;
  entry_type: EntryType;
  amount: string;
  description: string;
  fund_id: string;
}

export const CreateVoucherDrawer: React.FC<CreateVoucherDrawerProps> = ({
  onClose,
  accounts,
  funds,
  onCreateVoucher,
}) => {
  const { t, formatNumber } = useFinanceTranslation();
  const { showToast } = useToast() as any;

  const [voucherType, setVoucherType] = useState<VoucherType>('JV');
  const [dateVal, setDateVal] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [referenceNo, setReferenceNo] = useState<string>('');
  const [narration, setNarration] = useState<string>('');
  const [lines, setLines] = useState<VoucherLineInput[]>([
    { id: '1', account_id: '', entry_type: 'DEBIT', amount: '', description: '', fund_id: '' },
    { id: '2', account_id: '', entry_type: 'CREDIT', amount: '', description: '', fund_id: '' },
  ]);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const formDraft = useMemo(
    () => ({ voucherType, dateVal, referenceNo, narration, lines }),
    [voucherType, dateVal, referenceNo, narration, lines]
  );

  const restoreDraft = useCallback(
    (updater: (prev: typeof formDraft) => typeof formDraft) => {
      const next = updater(formDraft);
      if (next.voucherType !== undefined) setVoucherType(next.voucherType);
      if (next.dateVal !== undefined) setDateVal(next.dateVal);
      if (next.referenceNo !== undefined) setReferenceNo(next.referenceNo);
      if (next.narration !== undefined) setNarration(next.narration);
      if (Array.isArray(next.lines) && next.lines.length >= 2) setLines(next.lines);
    },
    [formDraft]
  );

  const autoSave = useFinanceAutoSave({
    formData: formDraft,
    setFormData: restoreDraft,
    formKey: 'create_voucher',
  });

  const accountOptions = useMemo(
    () =>
      accounts
        .filter((a) => !a.is_group)
        .map((a) => ({
          value: a.id,
          label: `${a.code} • ${a.name_en}`,
          description: a.category,
        })),
    [accounts]
  );

  const fundOptions = useMemo(
    () => [
      { value: '', label: 'Default General Fund' },
      ...funds.map((f) => ({
        value: f.id,
        label: `${f.fund_code} • ${f.name}`,
      })),
    ],
    [funds]
  );

  const handleAddLine = () => {
    setLines((prev) => [
      ...prev,
      {
        id: String(Date.now()),
        account_id: '',
        entry_type: 'DEBIT',
        amount: '',
        description: '',
        fund_id: '',
      },
    ]);
  };

  const handleRemoveLine = (id: string) => {
    if (lines.length <= 2) {
      showToast('A double-entry voucher requires at least 2 lines', 'error');
      return;
    }
    setLines((prev) => prev.filter((l) => l.id !== id));
  };

  const handleLineChange = (id: string, field: keyof VoucherLineInput, value: string) => {
    setLines((prev) => prev.map((l) => (l.id === id ? { ...l, [field]: value } : l)));
  };

  const totalDebit = lines
    .filter((l) => l.entry_type === 'DEBIT')
    .reduce((sum, l) => sum + (parseFloat(l.amount) || 0), 0);

  const totalCredit = lines
    .filter((l) => l.entry_type === 'CREDIT')
    .reduce((sum, l) => sum + (parseFloat(l.amount) || 0), 0);

  const isBalanced = totalDebit > 0 && Math.abs(totalDebit - totalCredit) < 0.01;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!narration.trim()) {
      showToast('Please enter voucher narration / memo', 'error');
      return;
    }
    if (!isBalanced) {
      showToast('Debit and Credit totals must match and be greater than zero', 'error');
      return;
    }

    const formattedEntries = lines.map((l) => ({
      account_id: l.account_id,
      entry_type: l.entry_type,
      amount: parseFloat(l.amount) || 0,
      description: l.description,
      fund_id: l.fund_id || undefined,
    }));

    if (formattedEntries.some((en) => !en.account_id || en.amount <= 0)) {
      showToast('All journal lines require a GL Account and valid amount', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await onCreateVoucher({
        voucher_type: voucherType,
        date: dateVal,
        reference_no: referenceNo,
        narration,
        entries: formattedEntries,
      });
      autoSave.clearDraft();
      showToast(t('savedSuccess', 'Saved successfully'), 'success');
      onClose();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to post voucher', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col h-full justify-between">
      <DrawerContainer padding="none" className="space-y-6 pt-2">
        <DrawerSection title={t('voucherType', 'Voucher Header')} icon={ScaleIcon}>
          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
            <CustomSelect
              label={t('voucherType', 'Voucher Type')}
              value={voucherType}
              onChange={(val: string) => setVoucherType(val as VoucherType)}
              options={[
                { value: 'JV', label: 'Journal Voucher (JV)' },
                { value: 'PV', label: 'Payment Voucher (PV)' },
                { value: 'RV', label: 'Receipt Voucher (RV)' },
                { value: 'CV', label: 'Contra Voucher (CV)' },
              ]}
            />
            <CustomInput
              label={t('voucherDate', 'Date')}
              type="date"
              value={dateVal}
              onChange={(val: string) => setDateVal(String(val ?? ''))}
              required
            />
          </div>

          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4 mt-4">
            <CustomInput
              label={t('externalBillRef', 'External Bill / Cheque Ref')}
              value={referenceNo}
              onChange={(val: string) => setReferenceNo(String(val ?? ''))}
              placeholder="Bill / Cheque #"
            />
            <CustomInput
              label={t('narration', 'Narration / Memo')}
              value={narration}
              onChange={(val: string) => setNarration(String(val ?? ''))}
              placeholder="Brief accounting description..."
              required
            />
          </div>
        </DrawerSection>

        <DrawerSection
          title="Double-Entry Journal Lines"
          icon={ScaleIcon}
          headerRight={
            <CustomButton size="xs" variant="sub" icon={PlusIcon} onClick={handleAddLine}>
              Add Line
            </CustomButton>
          }
        >
          <div className="space-y-3">
            {lines.map((line, index) => (
              <div
                key={line.id}
                className="p-3.5 rounded-2xl theme-bg-app space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider theme-text-secondary">
                    Line #{index + 1}
                  </span>
                  {lines.length > 2 && (
                    <CustomButton
                      size="xs"
                      variant="ghost"
                      icon={TrashIcon}
                      onClick={() => handleRemoveLine(line.id)}
                    >
                      Remove
                    </CustomButton>
                  )}
                </div>

                <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3">
                  <CustomSelect
                    label="GL Account"
                    value={line.account_id}
                    onChange={(val: string) => handleLineChange(line.id, 'account_id', val)}
                    options={accountOptions}
                    searchable
                    required
                  />
                  <CustomSelect
                    label="Dr / Cr"
                    value={line.entry_type}
                    onChange={(val: string) => handleLineChange(line.id, 'entry_type', val)}
                    options={[
                      { value: 'DEBIT', label: t('debit', 'Debit (Dr)') },
                      { value: 'CREDIT', label: t('credit', 'Credit (Cr)') },
                    ]}
                  />
                </div>

                <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3">
                  <CustomInput
                    label={`${t('amount', 'Amount')} (৳)`}
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={line.amount}
                    onChange={(val: string) =>
                      handleLineChange(line.id, 'amount', String(val ?? ''))
                    }
                    placeholder="0.00"
                    required
                  />
                  <CustomSelect
                    label={t('fund', 'Fund')}
                    value={line.fund_id}
                    onChange={(val: string) => handleLineChange(line.id, 'fund_id', val || '')}
                    options={fundOptions}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 p-4 rounded-2xl theme-bg-app flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-4">
              <div>
                <span className="theme-text-secondary block text-[10px]">
                  {t('debit', 'Debit')}
                </span>
                <span className="font-mono font-bold theme-text-primary">
                  ৳ {formatNumber(totalDebit)}
                </span>
              </div>
              <div>
                <span className="theme-text-secondary block text-[10px]">
                  {t('credit', 'Credit')}
                </span>
                <span className="font-mono font-bold theme-text-primary">
                  ৳ {formatNumber(totalCredit)}
                </span>
              </div>
            </div>

            <span
              className={`px-3 py-1 rounded-full text-[11px] font-bold ${
                isBalanced
                  ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                  : 'bg-amber-500/12 text-amber-600 dark:text-amber-400'
              }`}
            >
              {isBalanced ? t('balanced', 'Balanced') : t('unbalanced', 'Out of Balance')}
            </span>
          </div>
        </DrawerSection>
      </DrawerContainer>

      <DrawerFooter
        onCancel={onClose}
        onSubmit={true}
        saveLabel={t('newVoucher', 'Post Voucher')}
        isSubmitting={submitting}
        isSaveDisabled={!isBalanced}
        saveIcon={ScaleIcon}
        showAutoSave
        autoSaveStatus={autoSave.status}
        lastSavedAt={autoSave.lastSavedAt}
      />
    </form>
  );
};
