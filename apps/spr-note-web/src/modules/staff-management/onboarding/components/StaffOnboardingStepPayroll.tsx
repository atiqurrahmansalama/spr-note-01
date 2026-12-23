import React, { useEffect, useMemo, useState } from 'react';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomButton from '@/components/ui/CustomButton';
import IconButton from '@/components/ui/IconButton';
import EmptyState from '@/components/ui/EmptyState';
import {
  BankIcon,
  CalculatorIcon,
  CheckIcon,
  PlusIcon,
  TrashIcon,
} from '@/components/ui/Icons';
import { fetchWithAuth } from '@/utils/authService';
import { useStaffTranslation } from '../../locales';
import type {
  StaffBankAccountItem,
  StaffMobileBankingItem,
  StaffOnboardingPayload,
  StaffSalaryStructureInput,
} from '../../types';

interface StaffOnboardingStepPayrollProps {
  formData: StaffOnboardingPayload;
  isPublic?: boolean;
  errors: Record<string, string>;
  onChange: (field: keyof StaffOnboardingPayload, val: any) => void;
}

interface RawPayHead {
  id: string;
  code?: string;
  name: string;
  name_bn?: string;
  head_type: 'EARNING' | 'DEDUCTION';
  is_active?: boolean;
}

function parseList<T>(res: unknown): T[] {
  if (Array.isArray(res)) return res as T[];
  if (res && typeof res === 'object' && Array.isArray((res as any).results)) {
    return (res as any).results as T[];
  }
  return [];
}

function formatBDT(value: number): string {
  const num = Number.isFinite(value) ? Math.max(0, value) : 0;
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(num);
}

const getSalaryAmountMeta = (
  salaryType: string | undefined,
  t: (k: string, d: string) => string,
  isExpected: boolean
) => {
  const type = String(salaryType || 'MONTHLY_FIXED').toUpperCase();
  if (isExpected) {
    switch (type) {
      case 'HOURLY':
        return { label: t('expectedHourlyRateBdt', 'Expected Hourly Rate'), placeholder: '500' };
      case 'PER_PERIOD':
        return { label: t('expectedPerPeriodRateBdt', 'Expected Per Class Rate'), placeholder: '400' };
      case 'FIXED':
        return { label: t('expectedContractAmountBdt', 'Expected Contract Amount'), placeholder: '50,000' };
      case 'VOLUNTEER':
        return { label: t('expectedHonorariumBdt', 'Expected Honorarium'), placeholder: '0' };
      case 'MONTHLY_FIXED':
      default:
        return { label: t('expectedMonthlySalaryBdt', 'Expected Monthly Salary'), placeholder: '25,000' };
    }
  }

  switch (type) {
    case 'HOURLY':
      return { label: t('hourlyRateBdt', 'Approved Hourly Rate'), placeholder: '500' };
    case 'PER_PERIOD':
      return { label: t('perPeriodRateBdt', 'Approved Per Class Rate'), placeholder: '400' };
    case 'FIXED':
      return { label: t('fixedContractAmountBdt', 'Approved Contract Amount'), placeholder: '50,000' };
    case 'VOLUNTEER':
      return { label: t('honorariumBdt', 'Honorary Allowance'), placeholder: '0' };
    case 'MONTHLY_FIXED':
    default:
      return { label: t('baseSalaryBdt', 'Base Monthly Salary'), placeholder: '25,000' };
  }
};

export const StaffOnboardingStepPayroll: React.FC<StaffOnboardingStepPayrollProps> = ({
  formData,
  isPublic = false,
  errors,
  onChange,
}) => {
  const { t, language } = useStaffTranslation();
  const [payHeadsLoading, setPayHeadsLoading] = useState(false);

  const salaryTypeOptions = useMemo(
    () => [
      { value: 'MONTHLY_FIXED', label: t('salaryMonthlyFixed', 'Monthly Fixed Salary (Standard)') },
      { value: 'HOURLY', label: t('salaryHourly', 'Hourly Rate') },
      { value: 'PER_PERIOD', label: t('salaryPerPeriod', 'Per Class / Lecture Period') },
      { value: 'FIXED', label: t('salaryFixed', 'Fixed Term Contract') },
      { value: 'VOLUNTEER', label: t('salaryVolunteer', 'Honorary / Volunteer Faculty') },
    ],
    [t]
  );

  const calcTypeOptions = useMemo(
    () => [
      { value: 'FIXED', label: t('calcFixed', 'Fixed Amount') },
      { value: 'PERCENTAGE_OF_BASIC', label: t('calcPercentBasic', '% of Basic') },
    ],
    [t]
  );

  // Hydrate Finance StaffPayHeads automatically for admin onboarding
  useEffect(() => {
    if (isPublic) return;
    let active = true;
    setPayHeadsLoading(true);
    fetchWithAuth('/api/v1/finance/pay-heads/?is_active=true')
      .then((r) => (r.ok ? r.json() : []))
      .then((raw) => {
        if (!active) return;
        const list = parseList<RawPayHead>(raw).filter((h) => h.is_active !== false);
        const existing = Array.isArray(formData.salary_structure_items)
          ? formData.salary_structure_items
          : [];
        if (list.length > 0 && existing.length === 0) {
          onChange(
            'salary_structure_items',
            list.map((h) => ({
              pay_head: h.id,
              pay_head_name: h.name,
              pay_head_name_bn: h.name_bn || '',
              head_type: h.head_type,
              calculation_type: 'FIXED',
              amount_or_percent: 0,
              is_active: false,
            }))
          );
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setPayHeadsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isPublic]);

  const payItems: StaffSalaryStructureInput[] = useMemo(
    () => (Array.isArray(formData.salary_structure_items) ? formData.salary_structure_items : []),
    [formData.salary_structure_items]
  );

  const togglePayItem = (payHeadId: string) => {
    onChange(
      'salary_structure_items',
      payItems.map((item) =>
        String(item.pay_head) === String(payHeadId)
          ? { ...item, is_active: !item.is_active }
          : item
      )
    );
  };

  const updatePayItem = (
    payHeadId: string,
    patch: Partial<StaffSalaryStructureInput>
  ) => {
    onChange(
      'salary_structure_items',
      payItems.map((item) =>
        String(item.pay_head) === String(payHeadId) ? { ...item, ...patch } : item
      )
    );
  };

  // Live Gross -> Deductions -> Net Payable Calculator
  const compensationSummary = useMemo(() => {
    const basic = Math.max(0, Number(formData.base_salary || 0));
    let totalAllowances = 0;
    let totalDeductions = 0;

    payItems.forEach((item) => {
      if (!item.is_active) return;
      const val = Math.max(0, Number(item.amount_or_percent || 0));
      const amt =
        item.calculation_type === 'PERCENTAGE_OF_BASIC' ? (basic * val) / 100 : val;
      if (item.head_type === 'EARNING') totalAllowances += amt;
      else totalDeductions += amt;
    });

    const grossSalary = basic + totalAllowances;
    const netPayable = Math.max(0, grossSalary - totalDeductions);
    return { basic, totalAllowances, totalDeductions, grossSalary, netPayable };
  }, [formData.base_salary, payItems]);

  const expectedAmountMeta = useMemo(
    () => getSalaryAmountMeta(formData.expected_salary_type || formData.salary_type, t, true),
    [formData.expected_salary_type, formData.salary_type, t]
  );
  const approvedAmountMeta = useMemo(
    () => getSalaryAmountMeta(formData.salary_type, t, false),
    [formData.salary_type, t]
  );

  // Dynamic Bank Accounts list
  const bankAccounts: StaffBankAccountItem[] = useMemo(() => {
    if (Array.isArray(formData.bank_accounts) && formData.bank_accounts.length > 0) {
      return formData.bank_accounts;
    }
    return [
      { id: 'bank_0', bank_name: formData.bank_name || '', account_no: formData.bank_account_no || '' },
    ];
  }, [formData.bank_accounts, formData.bank_name, formData.bank_account_no]);

  const updateBankRow = (idx: number, key: 'bank_name' | 'account_no', val: string) => {
    onChange(
      'bank_accounts',
      bankAccounts.map((item, i) => (i === idx ? { ...item, [key]: val } : item))
    );
  };

  const addBankRow = () => {
    onChange('bank_accounts', [
      ...bankAccounts,
      { id: `bank_${Date.now()}`, bank_name: '', account_no: '' },
    ]);
  };

  const removeBankRow = (idx: number) => {
    const next = bankAccounts.filter((_, i) => i !== idx);
    onChange(
      'bank_accounts',
      next.length > 0 ? next : [{ id: 'bank_0', bank_name: '', account_no: '' }]
    );
  };

  // Dynamic Mobile Financial Accounts list
  const mobileAccounts: StaffMobileBankingItem[] = useMemo(() => {
    if (Array.isArray(formData.mobile_banking_accounts) && formData.mobile_banking_accounts.length > 0) {
      return formData.mobile_banking_accounts;
    }
    return [{ id: 'mfs_0', number: formData.mobile_banking_no || '', note: '' }];
  }, [formData.mobile_banking_accounts, formData.mobile_banking_no]);

  const updateMobileRow = (idx: number, key: 'number' | 'note', val: string) => {
    onChange(
      'mobile_banking_accounts',
      mobileAccounts.map((item, i) => (i === idx ? { ...item, [key]: val } : item))
    );
  };

  const addMobileRow = () => {
    onChange('mobile_banking_accounts', [
      ...mobileAccounts,
      { id: `mfs_${Date.now()}`, number: '', note: '' },
    ]);
  };

  const removeMobileRow = (idx: number) => {
    const next = mobileAccounts.filter((_, i) => i !== idx);
    onChange(
      'mobile_banking_accounts',
      next.length > 0 ? next : [{ id: 'mfs_0', number: '', note: '' }]
    );
  };

  return (
    <div className="@container space-y-5 animate-fade-in border-0">
      {/* Section 1: Compensation & Live Net Payable Calculator */}
      <div className="theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs space-y-5 border-0">
        <div className="flex items-center gap-2 pb-1">
          <CalculatorIcon className="w-4 h-4 theme-accent shrink-0" />
          <h3 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
            {t('payrollSectionTitle', 'Salary Structure & Compensation')}
          </h3>
        </div>

        {/* Expected Salary */}
        <div className="grid grid-cols-1 @[520px]:grid-cols-2 gap-4 items-start border-0">
          <CustomSelect
            label={t('expectedSalaryType', 'Expected Salary Type')}
            options={salaryTypeOptions}
            value={formData.expected_salary_type || 'MONTHLY_FIXED'}
            onChange={(val) => onChange('expected_salary_type', val)}
          />
          <CustomInput
            label={expectedAmountMeta.label}
            name="expected_salary"
            type="currency"
            placeholder={expectedAmountMeta.placeholder}
            value={String(formData.expected_salary ?? '')}
            onChange={(val) =>
              onChange('expected_salary', Number(String(val ?? '').replace(/,/g, '')) || 0)
            }
          />
        </div>

        {/* Official Approved Base Salary (Admin only) */}
        {!isPublic && (
          <>
            <div className="grid grid-cols-1 @[520px]:grid-cols-2 gap-4 items-start border-0">
              <CustomSelect
                label={t('salaryType', 'Official Salary Type')}
                options={salaryTypeOptions}
                value={formData.salary_type || 'MONTHLY_FIXED'}
                onChange={(val) => onChange('salary_type', val)}
              />
              <CustomInput
                label={approvedAmountMeta.label}
                name="base_salary"
                type="currency"
                placeholder={approvedAmountMeta.placeholder}
                value={String(formData.base_salary ?? '')}
                onChange={(val) =>
                  onChange('base_salary', Number(String(val ?? '').replace(/,/g, '')) || 0)
                }
              />
            </div>

            {/* Live Compensation Breakdown Strip */}
            <div className="grid grid-cols-2 @[680px]:grid-cols-4 gap-3 pt-1">
              <div className="rounded-2xl theme-bg-app p-3.5 border-0">
                <span className="text-[11px] font-medium theme-text-secondary block">
                  {t('calcBasicSalary', 'Basic Salary')}
                </span>
                <span className="text-base font-mono font-bold theme-text-primary mt-0.5 block">
                  ৳ {formatBDT(compensationSummary.basic)}
                </span>
              </div>
              <div className="rounded-2xl theme-bg-app p-3.5 border-0">
                <span className="text-[11px] font-medium theme-text-secondary block">
                  {t('calcTotalAllowances', 'Allowances (+)')}
                </span>
                <span className="text-base font-mono font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 block">
                  + ৳ {formatBDT(compensationSummary.totalAllowances)}
                </span>
              </div>
              <div className="rounded-2xl theme-bg-app p-3.5 border-0">
                <span className="text-[11px] font-medium theme-text-secondary block">
                  {t('calcTotalDeductions', 'Deductions (-)')}
                </span>
                <span className="text-base font-mono font-bold text-rose-600 dark:text-rose-400 mt-0.5 block">
                  - ৳ {formatBDT(compensationSummary.totalDeductions)}
                </span>
              </div>
              <div className="rounded-2xl bg-[var(--accent-main)]/12 dark:bg-[var(--accent-main)]/20 p-3.5 border-0">
                <span className="text-[11px] font-semibold theme-accent block">
                  {t('calcNetPayable', 'Net Payable')}
                </span>
                <span className="text-base font-mono font-bold theme-accent mt-0.5 block">
                  ৳ {formatBDT(compensationSummary.netPayable)}
                </span>
              </div>
            </div>

            {/* Finance Pay Heads (Allowances & Deductions) */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
                  {t('payHeadsTitle', 'Allowances & Deductions (Synced with Finance)')}
                </span>
              </div>

              {payHeadsLoading && payItems.length === 0 ? (
                <div className="space-y-2 animate-pulse">
                  {[1, 2].map((i) => (
                    <div key={i} className="h-14 rounded-2xl theme-bg-app" />
                  ))}
                </div>
              ) : payItems.length === 0 ? (
                <EmptyState
                  icon={CalculatorIcon}
                  title={t('noPayHeadsTitle', 'No Pay Heads Configured Yet')}
                  description={t(
                    'noPayHeadsDesc',
                    'You can add allowances (HRA, Medical) and deductions (PF, Tax) later in Finance Settings.'
                  )}
                />
              ) : (
                <div className="space-y-2.5">
                  {payItems.map((item) => {
                    const isEarning = item.head_type === 'EARNING';
                    const computedAmt = item.is_active
                      ? item.calculation_type === 'PERCENTAGE_OF_BASIC'
                        ? (compensationSummary.basic * Number(item.amount_or_percent || 0)) / 100
                        : Number(item.amount_or_percent || 0)
                      : 0;
                    const displayLabel =
                      language === 'bn' && item.pay_head_name_bn
                        ? item.pay_head_name_bn
                        : item.pay_head_name;

                    return (
                      <div
                        key={String(item.pay_head)}
                        className={`rounded-2xl p-3.5 border-0 transition-all ${
                          item.is_active
                            ? 'bg-[var(--accent-main)]/10 dark:bg-[var(--accent-main)]/18'
                            : 'theme-bg-app opacity-75'
                        }`}
                      >
                        <div className="grid grid-cols-1 @[760px]:grid-cols-12 gap-3 items-center">
                          <button
                            type="button"
                            onClick={() => togglePayItem(String(item.pay_head))}
                            className="@[760px]:col-span-4 flex items-center gap-3 text-start cursor-pointer min-w-0"
                          >
                            <span
                              className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border-0 shadow-xs transition-colors ${
                                item.is_active ? 'theme-bg-accent theme-accent-text' : 'theme-bg-surface'
                              }`}
                            >
                              {item.is_active && <CheckIcon className="w-3 h-3" />}
                            </span>
                            <div className="min-w-0">
                              <span className="text-xs font-bold theme-text-primary block truncate">
                                {displayLabel}
                              </span>
                              <span
                                className={`text-[10px] font-semibold uppercase tracking-wide ${
                                  isEarning
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {isEarning ? t('allowanceBadge', 'Allowance') : t('deductionBadge', 'Deduction')}
                              </span>
                            </div>
                          </button>

                          <div className="@[760px]:col-span-3">
                            <CustomSelect
                              size="sm"
                              options={calcTypeOptions}
                              value={item.calculation_type}
                              onChange={(val) =>
                                updatePayItem(String(item.pay_head), {
                                  calculation_type: val as 'FIXED' | 'PERCENTAGE_OF_BASIC',
                                })
                              }
                              disabled={!item.is_active}
                            />
                          </div>

                          <div className="@[760px]:col-span-3">
                            <CustomInput
                              size="sm"
                              type={item.calculation_type === 'PERCENTAGE_OF_BASIC' ? 'number' : 'currency'}
                              value={String(item.amount_or_percent ?? 0)}
                              onChange={(val: string) =>
                                updatePayItem(String(item.pay_head), {
                                  amount_or_percent: Math.max(
                                    0,
                                    Number(String(val ?? '').replace(/,/g, '')) || 0
                                  ),
                                })
                              }
                              disabled={!item.is_active}
                              placeholder="0"
                            />
                          </div>

                          <div className="@[760px]:col-span-2 text-start @[760px]:text-end">
                            <span
                              className={`text-xs font-mono font-bold ${
                                !item.is_active
                                  ? 'theme-text-secondary'
                                  : isEarning
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {isEarning ? '+' : '-'} ৳ {formatBDT(computedAmt)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Section 2: Bank & Mobile Financial Accounts */}
      <div className="theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs space-y-5 border-0">
        <div className="flex items-center gap-2 pb-1">
          <BankIcon className="w-4 h-4 theme-accent shrink-0" />
          <h3 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
            {t('payoutAccountsTitle', 'Payout Accounts & Banking')}
          </h3>
        </div>

        {/* Dynamic Multi-Entry Bank Accounts */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
              {t('bankAccountsSection', 'Bank Accounts')}
            </span>
            <CustomButton
              type="button"
              variant="ghost"
              size="xs"
              icon={PlusIcon}
              onClick={addBankRow}
            >
              {t('addBankAccountBtn', 'Add Bank Account')}
            </CustomButton>
          </div>

          <div className="space-y-3">
            {bankAccounts.map((bank, idx) => (
              <div
                key={bank.id || idx}
                className={`grid ${
                  bankAccounts.length > 1
                    ? 'grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]'
                    : 'grid-cols-2'
                } gap-2 @[480px]:gap-3 items-end`}
              >
                <CustomInput
                  label={idx === 0 ? t('bankNameLabel', 'Bank Name') : ''}
                  name={`bank_name_${idx}`}
                  placeholder={t('bankNamePlaceholder', 'e.g. Islami Bank Bangladesh')}
                  value={bank.bank_name || ''}
                  onChange={(val) => updateBankRow(idx, 'bank_name', String(val ?? ''))}
                />
                <CustomInput
                  label={idx === 0 ? t('bankAccountNo', 'Bank Account No.') : ''}
                  name={`bank_account_no_${idx}`}
                  placeholder="2050XXXXXXXXXXXXX"
                  value={bank.account_no || ''}
                  onChange={(val) => updateBankRow(idx, 'account_no', String(val ?? ''))}
                />
                {bankAccounts.length > 1 && (
                  <div className="flex justify-end pb-1">
                    <IconButton
                      icon={TrashIcon}
                      variant="danger"
                      size="sm"
                      onClick={() => removeBankRow(idx)}
                      title={t('common.remove', 'Remove')}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Dynamic Multi-Entry Mobile Banking Accounts */}
        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
              {t('mobileAccountsSection', 'Mobile Financial Accounts')}
            </span>
            <CustomButton
              type="button"
              variant="ghost"
              size="xs"
              icon={PlusIcon}
              onClick={addMobileRow}
            >
              {t('addMobileAccountBtn', 'Add Account')}
            </CustomButton>
          </div>

          <div data-field-id="mobile_banking_no" className="space-y-3">
            {mobileAccounts.map((acc, idx) => (
              <div
                key={acc.id || idx}
                className={`grid ${
                  mobileAccounts.length > 1
                    ? 'grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]'
                    : 'grid-cols-2'
                } gap-2 @[480px]:gap-3 items-end`}
              >
                <CustomInput
                  id={idx === 0 ? 'staff-field-mobile_banking_no' : undefined}
                  label={idx === 0 ? t('mobileBankingNumber', 'Mobile Account Number') : ''}
                  name={`mobile_banking_no_${idx}`}
                  type="tel"
                  placeholder="01XXXXXXXXX"
                  value={acc.number || ''}
                  onChange={(val) => updateMobileRow(idx, 'number', String(val ?? ''))}
                  error={idx === 0 ? errors.mobile_banking_no : undefined}
                />
                <CustomInput
                  label={idx === 0 ? t('mobileBankingNote', 'Provider / Short Note') : ''}
                  name={`mobile_banking_note_${idx}`}
                  placeholder={t('mobileBankingNotePlaceholder', 'e.g. Provider name, Personal, Payroll')}
                  value={acc.note || ''}
                  onChange={(val) => updateMobileRow(idx, 'note', String(val ?? ''))}
                />
                {mobileAccounts.length > 1 && (
                  <div className="flex justify-end pb-1">
                    <IconButton
                      icon={TrashIcon}
                      variant="danger"
                      size="sm"
                      onClick={() => removeMobileRow(idx)}
                      title={t('common.remove', 'Remove')}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
