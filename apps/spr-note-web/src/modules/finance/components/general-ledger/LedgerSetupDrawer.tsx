import React, { useState, useMemo, useCallback } from 'react';
import { DrawerContainer, DrawerSection, DrawerFooter } from '@/components/layout';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomCheckbox from '@/components/ui/CustomCheckbox';
import { DepartmentSelect } from '@/components/selectors';
import ReusableCalendar from '@/components/common/ReusableCalendar';
import { ScaleIcon } from '@/components/ui/Icons';
import { useToast } from '@/context/ToastContext';
import { useFinanceAutoSave } from '../../hooks';
import { useFinanceTranslation } from '../../locales';
import type {
  AccountCategory,
  ChartOfAccount,
  DepartmentBudget,
  FiscalYear,
  FundType,
  InstitutionalFund,
} from '../../types';

export interface LedgerSetupDrawerProps {
  mode: 'account' | 'fund' | 'fiscal_year' | 'budget';
  accounts: ChartOfAccount[];
  funds: InstitutionalFund[];
  fiscalYears: FiscalYear[];
  onClose: () => void;
  onCreateAccount: (payload: Partial<ChartOfAccount>) => Promise<unknown>;
  onCreateFund: (payload: Partial<InstitutionalFund>) => Promise<unknown>;
  onCreateFiscalYear: (payload: Partial<FiscalYear>) => Promise<unknown>;
  onCreateBudget: (payload: Partial<DepartmentBudget>) => Promise<unknown>;
}

export const LedgerSetupDrawer: React.FC<LedgerSetupDrawerProps> = ({
  mode,
  accounts,
  funds,
  fiscalYears,
  onClose,
  onCreateAccount,
  onCreateFund,
  onCreateFiscalYear,
  onCreateBudget,
}) => {
  const { t } = useFinanceTranslation();
  const { showToast } = useToast() as any;

  // GL Account state
  const [accCode, setAccCode] = useState('');
  const [accNameEn, setAccNameEn] = useState('');
  const [accNameBn, setAccNameBn] = useState('');
  const [accNameI18n, setAccNameI18n] = useState<Record<string, string>>({});
  const [accCategory, setAccCategory] = useState<AccountCategory>('EXPENSE');
  const [accParent, setAccParent] = useState('');
  const [accFund, setAccFund] = useState('');
  const [accIsGroup, setAccIsGroup] = useState(false);

  // Fund state
  const [fundCode, setFundCode] = useState('');
  const [fundName, setFundName] = useState('');
  const [fundNameI18n, setFundNameI18n] = useState<Record<string, string>>({});
  const [fundType, setFundType] = useState<FundType>('GENERAL');
  const [fundDesc, setFundDesc] = useState('');
  const [fundDescI18n, setFundDescI18n] = useState<Record<string, string>>({});

  // Fiscal Year state
  const [fyName, setFyName] = useState('');
  const [fyStart, setFyStart] = useState(`${new Date().getFullYear()}-01-01`);
  const [fyEnd, setFyEnd] = useState(`${new Date().getFullYear()}-12-31`);

  // Budget state
  const [deptId, setDeptId] = useState('');
  const [budgetFyId, setBudgetFyId] = useState(fiscalYears[0]?.id || '');
  const [allocatedAmt, setAllocatedAmt] = useState('');
  const [thresholdPct, setThresholdPct] = useState('80');

  const [submitting, setSubmitting] = useState(false);

  const formDraft = useMemo(() => {
    if (mode === 'account') {
      return { accCode, accNameEn, accNameBn, accCategory, accParent, accFund, accIsGroup };
    }
    if (mode === 'fund') {
      return { fundCode, fundName, fundType, fundDesc };
    }
    if (mode === 'fiscal_year') {
      return { fyName, fyStart, fyEnd };
    }
    return { deptId, budgetFyId, allocatedAmt, thresholdPct };
  }, [
    mode,
    accCode,
    accNameEn,
    accNameBn,
    accCategory,
    accParent,
    accFund,
    accIsGroup,
    fundCode,
    fundName,
    fundType,
    fundDesc,
    fyName,
    fyStart,
    fyEnd,
    deptId,
    budgetFyId,
    allocatedAmt,
    thresholdPct,
  ]);

  const restoreDraft = useCallback(
    (updater: (prev: any) => any) => {
      const next = updater(formDraft);
      if (mode === 'account') {
        if (next.accCode !== undefined) setAccCode(next.accCode);
        if (next.accNameEn !== undefined) setAccNameEn(next.accNameEn);
        if (next.accNameBn !== undefined) setAccNameBn(next.accNameBn);
        if (next.accCategory !== undefined) setAccCategory(next.accCategory);
        if (next.accParent !== undefined) setAccParent(next.accParent);
        if (next.accFund !== undefined) setAccFund(next.accFund);
        if (next.accIsGroup !== undefined) setAccIsGroup(Boolean(next.accIsGroup));
      } else if (mode === 'fund') {
        if (next.fundCode !== undefined) setFundCode(next.fundCode);
        if (next.fundName !== undefined) setFundName(next.fundName);
        if (next.fundType !== undefined) setFundType(next.fundType);
        if (next.fundDesc !== undefined) setFundDesc(next.fundDesc);
      } else if (mode === 'fiscal_year') {
        if (next.fyName !== undefined) setFyName(next.fyName);
        if (next.fyStart !== undefined) setFyStart(next.fyStart);
        if (next.fyEnd !== undefined) setFyEnd(next.fyEnd);
      } else {
        if (next.deptId !== undefined) setDeptId(next.deptId);
        if (next.budgetFyId !== undefined) setBudgetFyId(next.budgetFyId);
        if (next.allocatedAmt !== undefined) setAllocatedAmt(next.allocatedAmt);
        if (next.thresholdPct !== undefined) setThresholdPct(next.thresholdPct);
      }
    },
    [formDraft, mode]
  );

  const autoSave = useFinanceAutoSave({
    formData: formDraft,
    setFormData: restoreDraft,
    formKey: `ledger_setup_${mode}`,
  });

  const parentAccountOptions = useMemo(
    () => [
      { value: '', label: t('topLevelAccountLabel', 'Top-Level Root Account') },
      ...accounts
        .filter((a) => a.is_group)
        .map((a) => ({ value: a.id, label: a.name_en })),
    ],
    [accounts, t]
  );

  const fundOptions = useMemo(
    () => [
      { value: '', label: t('noSpecificFundLabel', 'No Specific Fund') },
      ...funds.map((f) => ({ value: f.id, label: f.name })),
    ],
    [funds, t]
  );

  const fyOptions = useMemo(
    () =>
      fiscalYears.map((fy) => ({
        value: fy.id,
        label: fy.name,
        description: `${fy.start_date} to ${fy.end_date}`,
      })),
    [fiscalYears]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (mode === 'account') {
        await onCreateAccount({
          code: accCode.trim(),
          name_en: accNameEn.trim(),
          name_bn: accNameBn.trim(),
          category: accCategory,
          parent_account: accParent || null,
          fund: accFund || null,
          is_group: accIsGroup,
          is_active: true,
        });
      } else if (mode === 'fund') {
        await onCreateFund({
          fund_code: fundCode.trim().toUpperCase(),
          name: fundName.trim(),
          fund_type: fundType,
          description: fundDesc.trim(),
          is_active: true,
        });
      } else if (mode === 'fiscal_year') {
        await onCreateFiscalYear({
          name: fyName.trim(),
          start_date: fyStart,
          end_date: fyEnd,
          is_active: true,
          is_closed: false,
        });
      } else {
        if (!deptId || !budgetFyId || !allocatedAmt) {
          showToast('Department, Fiscal Year and Allocated Amount are required', 'error');
          setSubmitting(false);
          return;
        }
        await onCreateBudget({
          department: deptId,
          fiscal_year: budgetFyId,
          allocated_amount: parseFloat(allocatedAmt) || 0,
          alert_threshold_percent: parseInt(thresholdPct, 10) || 80,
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
        {mode === 'account' && (
          <DrawerSection title={t('newAccount', 'New Chart of Account')} icon={ScaleIcon}>
            <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
              <CustomInput
                label={t('feeHeadCode', 'Account Code')}
                value={accCode}
                onChange={(val: string) => setAccCode(String(val ?? ''))}
                placeholder="e.g. 5210"
                required
              />
              <CustomSelect
                label={t('accountCategoryLabel', 'Category')}
                value={accCategory}
                onChange={(val: string) => setAccCategory(val as AccountCategory)}
                options={[
                  { value: 'ASSET', label: t('assets', 'Asset') },
                  { value: 'LIABILITY', label: t('liabilities', 'Liability') },
                  { value: 'EQUITY', label: t('equity', 'Equity') },
                  { value: 'REVENUE', label: t('revenue', 'Revenue') },
                  { value: 'EXPENSE', label: t('expense', 'Expense') },
                ]}
              />
            </div>

            <div className="mt-4">
              <CustomInput
                multiLanguage={true}
                label={t('accountLabel', 'Account Name')}
                value={accNameI18n}
                onChange={(val: any) => {
                  const obj = typeof val === 'object' && val ? val : { en: String(val ?? '') };
                  setAccNameI18n(obj);
                  setAccNameEn(String(obj.en || obj.bn || obj.ar || obj.ur || ''));
                  setAccNameBn(String(obj.bn || ''));
                }}
                placeholder="Electricity & Utilities"
                required
              />
            </div>

            <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4 mt-4">
              <CustomSelect
                label={t('parentGroupLabel', 'Parent Group')}
                value={accParent}
                onChange={(val: string) => setAccParent(val || '')}
                options={parentAccountOptions}
                searchable
              />
              <CustomSelect
                label={t('fund', 'Linked Fund')}
                value={accFund}
                onChange={(val: string) => setAccFund(val || '')}
                options={fundOptions}
              />
            </div>

            <div className="pt-3">
              <CustomCheckbox
                label={t('summaryGroupLabel', 'Summary Group Account (cannot post direct voucher lines)')}
                checked={accIsGroup}
                onChange={(checked: boolean) => setAccIsGroup(checked)}
              />
            </div>
          </DrawerSection>
        )}

        {mode === 'fund' && (
          <DrawerSection title={t('newFund', 'Institutional Fund')} icon={ScaleIcon}>
            <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
              <CustomInput
                label={t('feeHeadCode', 'Fund Code')}
                value={fundCode}
                onChange={(val: string) => setFundCode(String(val ?? ''))}
                placeholder="e.g. ZAKAT"
                required
              />
              <CustomSelect
                label={t('voucherType', 'Fund Type')}
                value={fundType}
                onChange={(val: string) => setFundType(val as FundType)}
                options={[
                  { value: 'GENERAL', label: t('fundGeneral', 'General Operational') },
                  { value: 'ZAKAT_SADAQAH', label: t('fundZakat', 'Zakat & Sadaqah') },
                  { value: 'WAQF_BUILDING', label: t('fundWaqf', 'Waqf / Building Fund') },
                  { value: 'STUDENT_WELFARE', label: t('fundWelfare', 'Student Welfare') },
                  { value: 'EXAMINATION', label: t('fundExam', 'Examination Fund') },
                  { value: 'ORPHAN_SUPPORT', label: t('fundOrphan', 'Orphan Support') },
                  { value: 'CUSTOM', label: t('fundCustom', 'Custom Restricted') },
                ]}
              />
            </div>

            <div className="mt-4 space-y-4">
              <CustomInput
                multiLanguage={true}
                label={t('fundNameLabel', 'Fund Name')}
                value={fundNameI18n}
                onChange={(val: any) => {
                  const obj = typeof val === 'object' && val ? val : { en: String(val ?? '') };
                  setFundNameI18n(obj);
                  setFundName(String(obj.en || obj.bn || obj.ar || obj.ur || ''));
                }}
                placeholder="Zakat & Poor Student Aid Fund"
                required
              />
              <CustomInput
                multiLanguage={true}
                label={t('narration', 'Description')}
                value={fundDescI18n}
                onChange={(val: any) => {
                  const obj = typeof val === 'object' && val ? val : { en: String(val ?? '') };
                  setFundDescI18n(obj);
                  setFundDesc(String(obj.en || obj.bn || obj.ar || obj.ur || ''));
                }}
                placeholder="Purpose and utilization rules..."
              />
            </div>
          </DrawerSection>
        )}

        {mode === 'fiscal_year' && (
          <DrawerSection title={t('newFiscalYear', 'Accounting Fiscal Year')} icon={ScaleIcon}>
            <CustomInput
              label={t('fiscalYears', 'Fiscal Year Label')}
              value={fyName}
              onChange={(val: string) => setFyName(String(val ?? ''))}
              placeholder="FY 2026-2027"
              required
            />
            <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4 mt-4">
              <ReusableCalendar
                label={t('startDateLabel', 'Start Date')}
                selectedDate={fyStart}
                onSelectDate={(val: string) => setFyStart(String(val || ''))}
                required
              />
              <ReusableCalendar
                label={t('endDateLabel', 'End Date')}
                selectedDate={fyEnd}
                onSelectDate={(val: string) => setFyEnd(String(val || ''))}
                required
              />
            </div>
          </DrawerSection>
        )}

        {mode === 'budget' && (
          <DrawerSection title={t('newBudget', 'Department Budget Allocation')} icon={ScaleIcon}>
            <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
              <DepartmentSelect
                value={deptId}
                onChange={(val: string) => setDeptId(val || '')}
                allowAll={false}
                required
              />
              <CustomSelect
                label={t('fiscalYears', 'Fiscal Year')}
                value={budgetFyId}
                onChange={(val: string) => setBudgetFyId(val)}
                options={fyOptions}
                required
              />
            </div>

            <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4 mt-4">
              <CustomInput
                label={t('allocated', 'Allocated Amount')}
                type="currency"
                currencySymbol="৳"
                value={allocatedAmt}
                onChange={(val: string) => setAllocatedAmt(String(val ?? ''))}
                placeholder="1,00,000"
                required
              />
              <CustomInput
                label={t('alertThresholdLabel', 'Alert Threshold (%)')}
                type="number"
                min="10"
                max="100"
                value={thresholdPct}
                onChange={(val: string) => setThresholdPct(String(val ?? ''))}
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
        saveIcon={ScaleIcon}
        showAutoSave
        autoSaveStatus={autoSave.status}
        lastSavedAt={autoSave.lastSavedAt}
      />
    </form>
  );
};
