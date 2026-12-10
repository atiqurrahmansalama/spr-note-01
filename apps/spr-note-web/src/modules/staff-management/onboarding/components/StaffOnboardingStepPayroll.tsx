import React, { useMemo } from 'react';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomCheckbox from '@/components/ui/CustomCheckbox';
import CustomButton from '@/components/ui/CustomButton';
import IconButton from '@/components/ui/IconButton';
import AddressPickerInput from '@/components/ui/AddressPickerInput';
import {
  BankIcon,
  LocationIcon,
  PhoneIcon,
  PlusIcon,
  TrashIcon,
} from '@/components/ui/Icons';
import { hasAnyLanguageContent, type LocalizedFieldInput } from '@/i18n/localizedEntity';
import { useStaffTranslation } from '../../locales';
import type {
  StaffBankAccountItem,
  StaffMobileBankingItem,
  StaffOnboardingPayload,
} from '../../types';

interface StaffOnboardingStepPayrollProps {
  formData: StaffOnboardingPayload;
  sameAsPresent: boolean;
  showPayroll: boolean;
  isPublic?: boolean;
  errors: Record<string, string>;
  onSameAsPresentChange: (val: boolean) => void;
  onChange: (field: keyof StaffOnboardingPayload, val: any) => void;
}

const DEFAULT_EMERGENCY_RELATIONS = [
  'Father',
  'Mother',
  'Spouse',
  'Brother',
  'Sister',
  'Son',
  'Daughter',
  'Uncle',
  'Guardian',
  'Friend',
  'Other Relative',
];

const getSalaryAmountMeta = (
  salaryType: string | undefined,
  t: (k: string, d: string) => string,
  isExpected: boolean
) => {
  const type = String(salaryType || 'MONTHLY_FIXED').toUpperCase();
  if (isExpected) {
    switch (type) {
      case 'HOURLY':
        return {
          label: t('expectedHourlyRateBdt', 'Expected Hourly Rate (BDT)'),
          placeholder: 'e.g. 500',
        };
      case 'PER_PERIOD':
        return {
          label: t('expectedPerPeriodRateBdt', 'Expected Per Class Rate (BDT)'),
          placeholder: 'e.g. 400',
        };
      case 'FIXED':
        return {
          label: t('expectedContractAmountBdt', 'Expected Fixed Contract Amount (BDT)'),
          placeholder: 'e.g. 50000',
        };
      case 'VOLUNTEER':
        return {
          label: t('expectedHonorariumBdt', 'Expected Honorarium (Optional, BDT)'),
          placeholder: '0',
        };
      case 'MONTHLY_FIXED':
      default:
        return {
          label: t('expectedMonthlySalaryBdt', 'Expected Monthly Salary (BDT)'),
          placeholder: 'e.g. 25000',
        };
    }
  }

  switch (type) {
    case 'HOURLY':
      return {
        label: t('hourlyRateBdt', 'Hourly Rate (BDT)'),
        placeholder: 'e.g. 500',
      };
    case 'PER_PERIOD':
      return {
        label: t('perPeriodRateBdt', 'Per Class Rate (BDT)'),
        placeholder: 'e.g. 400',
      };
    case 'FIXED':
      return {
        label: t('fixedContractAmountBdt', 'Fixed Contract Amount (BDT)'),
        placeholder: 'e.g. 50000',
      };
    case 'VOLUNTEER':
      return {
        label: t('honorariumBdt', 'Honorary Allowance (Optional, BDT)'),
        placeholder: '0',
      };
    case 'MONTHLY_FIXED':
    default:
      return {
        label: t('baseSalaryBdt', 'Base Monthly Salary (BDT)'),
        placeholder: 'e.g. 25000',
      };
  }
};

export const StaffOnboardingStepPayroll: React.FC<StaffOnboardingStepPayrollProps> = ({
  formData,
  sameAsPresent,
  showPayroll,
  isPublic = false,
  errors,
  onSameAsPresentChange,
  onChange,
}) => {
  const { t } = useStaffTranslation();

  const emergencyRelationOptions = useMemo(() => {
    const list = [...DEFAULT_EMERGENCY_RELATIONS];
    if (
      formData.emergency_contact_relation &&
      !list.includes(formData.emergency_contact_relation)
    ) {
      list.unshift(formData.emergency_contact_relation);
    }
    return list.map((rel) => ({ label: rel, value: rel }));
  }, [formData.emergency_contact_relation]);

  const emergencyContactNameValue =
    formData.emergency_contact_name_i18n &&
    hasAnyLanguageContent(formData.emergency_contact_name_i18n)
      ? formData.emergency_contact_name_i18n
      : formData.emergency_contact_name || '';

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
      {
        id: 'bank_0',
        bank_name: formData.bank_name || '',
        account_no: formData.bank_account_no || '',
      },
    ];
  }, [formData.bank_accounts, formData.bank_name, formData.bank_account_no]);

  const updateBankRow = (idx: number, key: 'bank_name' | 'account_no', val: string) => {
    const next = bankAccounts.map((item, i) =>
      i === idx ? { ...item, [key]: val } : item
    );
    onChange('bank_accounts', next);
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

  // Dynamic Mobile Financial Accounts list (Number + Provider/Short Note)
  const mobileAccounts: StaffMobileBankingItem[] = useMemo(() => {
    if (
      Array.isArray(formData.mobile_banking_accounts) &&
      formData.mobile_banking_accounts.length > 0
    ) {
      return formData.mobile_banking_accounts;
    }
    return [
      {
        id: 'mfs_0',
        number: formData.mobile_banking_no || '',
        note: '',
      },
    ];
  }, [formData.mobile_banking_accounts, formData.mobile_banking_no]);

  const updateMobileRow = (idx: number, key: 'number' | 'note', val: string) => {
    const next = mobileAccounts.map((item, i) =>
      i === idx ? { ...item, [key]: val } : item
    );
    onChange('mobile_banking_accounts', next);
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
      {/* Section 1: Emergency Contact Person, Phone & Relationship */}
      <div className="theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs space-y-4 border-0">
        <div className="flex items-center gap-2 pb-1">
          <PhoneIcon className="w-4 h-4 theme-accent shrink-0" />
          <h3 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
            {t('emergencySectionTitle', 'Emergency Contact')}
          </h3>
        </div>

        <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[760px]:grid-cols-3 gap-4 items-start border-0">
          <div data-field-id="emergency_contact_name">
            <CustomInput
              id="staff-field-emergency_contact_name"
              multiLanguage={true}
              label={t('emergencyContactPerson', 'Emergency Contact Person')}
              placeholder={t(
                'emergencyContactNamePlaceholder',
                'Full name of contact person'
              )}
              value={emergencyContactNameValue}
              onChange={(val: LocalizedFieldInput) =>
                onChange('emergency_contact_name', val)
              }
            />
          </div>

          <div data-field-id="emergency_contact">
            <CustomInput
              id="staff-field-emergency_contact"
              label={t('emergencyContact', 'Emergency Contact Phone')}
              name="emergency_contact"
              type="tel"
              placeholder={t('phoneNumberPlaceholder', '017XXXXXXXX')}
              value={formData.emergency_contact || ''}
              onChange={(val) => onChange('emergency_contact', val)}
              error={errors.emergency_contact}
            />
          </div>

          <div data-field-id="emergency_contact_relation">
            <CustomSelect
              label={t('emergencyRelation', 'Relationship')}
              searchable={true}
              allowCustom={true}
              customOptionLabel={t('customValueAction', 'Use custom:')}
              options={emergencyRelationOptions}
              value={formData.emergency_contact_relation || ''}
              onChange={(val: string) =>
                onChange('emergency_contact_relation', val || '')
              }
              placeholder={t(
                'emergencyRelationPlaceholder',
                'Select or type relation (Father, Spouse...)'
              )}
            />
          </div>
        </div>
      </div>

      {/* Section 2: Residential Address */}
      <div className="theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs space-y-5 border-0">
        <div className="flex items-center gap-2 pb-1">
          <LocationIcon className="w-4 h-4 theme-accent shrink-0" />
          <h3 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
            {t('addressSectionTitle', 'Residential Address')}
          </h3>
        </div>

        <AddressPickerInput
          title={t('presentAddress', 'Present Address')}
          value={{
            address: formData.address || '',
            street_address: formData.address || '',
            division: formData.division || '',
            district: formData.district || '',
            upazila: formData.upazila_thana || '',
            post_code: formData.postal_code || '',
            postalCode: formData.postal_code || '',
          }}
          onChange={(val: any) => {
            onChange('address', val?.street_address ?? val?.address ?? '');
            onChange('division', val?.division || '');
            onChange('district', val?.district || '');
            onChange('upazila_thana', val?.upazila || val?.upazila_thana || '');
            onChange('postal_code', val?.post_code || val?.postalCode || '');
          }}
        />

        <div className="p-4 rounded-2xl theme-bg-app border-0">
          <CustomCheckbox
            label={t(
              'sameAsPresentAddress',
              'Permanent address is identical to present address'
            )}
            checked={sameAsPresent}
            onChange={(checked) => onSameAsPresentChange(checked)}
          />
        </div>

        {!sameAsPresent && (
          <div className="pt-2 animate-fade-in border-0">
            <AddressPickerInput
              title={t('permanentAddress', 'Permanent Address')}
              value={{
                address: formData.permanent_address || '',
                street_address: formData.permanent_address || '',
                division: formData.permanent_division || '',
                district: formData.permanent_district || '',
                upazila: formData.permanent_upazila_thana || '',
              }}
              onChange={(val: any) => {
                onChange('permanent_address', val?.street_address ?? val?.address ?? '');
                onChange('permanent_division', val?.division || '');
                onChange('permanent_district', val?.district || '');
                onChange('permanent_upazila_thana', val?.upazila || val?.upazila_thana || '');
              }}
            />
          </div>
        )}
      </div>

      {/* Section 3: Salary Structure & Multi-Account Payout Details */}
      {showPayroll && (
        <div className="theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs space-y-5 border-0">
          <div className="flex items-center gap-2 pb-1">
            <BankIcon className="w-4 h-4 theme-accent shrink-0" />
            <h3 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
              {t('payrollSectionTitle', 'Salary Structure & Payout Details')}
            </h3>
          </div>

          {/* Expected Compensation (Shown in Online Onboarding AND Admin Onboarding) */}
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
              type="number"
              placeholder={expectedAmountMeta.placeholder}
              value={String(formData.expected_salary || '')}
              onChange={(val) => onChange('expected_salary', Number(val) || 0)}
            />
          </div>

          {/* Official Approved Salary Structure (Shown exclusively in Institutional Admin Wizard) */}
          {!isPublic && (
            <div className="grid grid-cols-1 @[520px]:grid-cols-2 gap-4 items-start border-0">
              <CustomSelect
                label={t('salaryType', 'Salary Type')}
                options={salaryTypeOptions}
                value={formData.salary_type || 'MONTHLY_FIXED'}
                onChange={(val) => onChange('salary_type', val)}
              />

              <CustomInput
                label={approvedAmountMeta.label}
                name="base_salary"
                type="number"
                placeholder={approvedAmountMeta.placeholder}
                value={String(formData.base_salary || '')}
                onChange={(val) => onChange('base_salary', Number(val) || 0)}
              />
            </div>
          )}

          {/* Dynamic Multi-Entry Bank Accounts */}
          <div className="space-y-3 pt-1">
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
                  <div className="min-w-0">
                    <CustomInput
                      label={idx === 0 ? t('bankNameLabel', 'Bank Name') : ''}
                      name={`bank_name_${idx}`}
                      placeholder={t('bankNamePlaceholder', 'e.g. Islami Bank Bangladesh')}
                      value={bank.bank_name || ''}
                      onChange={(val) => updateBankRow(idx, 'bank_name', String(val ?? ''))}
                    />
                  </div>

                  <div className="min-w-0">
                    <CustomInput
                      label={idx === 0 ? t('bankAccountNo', 'Bank Account No.') : ''}
                      name={`bank_account_no_${idx}`}
                      placeholder="2050XXXXXXXXXXXXX"
                      value={bank.account_no || ''}
                      onChange={(val) => updateBankRow(idx, 'account_no', String(val ?? ''))}
                    />
                  </div>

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

          {/* Dynamic Multi-Entry Mobile Banking Accounts (Number + Short Provider Note) */}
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
                  <div className="min-w-0">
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
                  </div>

                  <div className="min-w-0">
                    <CustomInput
                      label={idx === 0 ? t('mobileBankingNote', 'Provider / Short Note') : ''}
                      name={`mobile_banking_note_${idx}`}
                      placeholder={t(
                        'mobileBankingNotePlaceholder',
                        'e.g. Provider name, Personal, Payroll'
                      )}
                      value={acc.note || ''}
                      onChange={(val) => updateMobileRow(idx, 'note', String(val ?? ''))}
                    />
                  </div>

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
      )}
    </div>
  );
};
