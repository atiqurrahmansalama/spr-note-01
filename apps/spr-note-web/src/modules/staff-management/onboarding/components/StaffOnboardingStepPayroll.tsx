import React, { useMemo } from 'react';
import CustomInput from '@/components/ui/CustomInput';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomCheckbox from '@/components/ui/CustomCheckbox';
import AddressPickerInput from '@/components/ui/AddressPickerInput';
import { useStaffTranslation } from '../../locales';
import type { StaffOnboardingPayload } from '../../types';

interface StaffOnboardingStepPayrollProps {
  formData: StaffOnboardingPayload;
  sameAsPresent: boolean;
  showPayroll: boolean;
  errors: Record<string, string>;
  onSameAsPresentChange: (val: boolean) => void;
  onChange: (field: keyof StaffOnboardingPayload, val: any) => void;
}

export const StaffOnboardingStepPayroll: React.FC<StaffOnboardingStepPayrollProps> = ({
  formData,
  sameAsPresent,
  showPayroll,
  errors,
  onSameAsPresentChange,
  onChange,
}) => {
  const { t } = useStaffTranslation();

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

  return (
    <div className="@container space-y-5 animate-fade-in border-0">
      {/* 1. Address Section */}
      <div className="theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs space-y-4 border-0">
        <div className="text-start">
          <h4 className="text-sm font-bold theme-text-primary">
            {t('addressSectionTitle', 'Present & Permanent Address')}
          </h4>
          <p className="text-xs theme-text-secondary mt-0.5">
            {t(
              'addressSectionSubtitle',
              'Specify residential address and permanent location details.'
            )}
          </p>
        </div>

        <div className="p-4 rounded-2xl theme-bg-app border-0 space-y-4">
          <div>
            <label className="text-xs font-bold theme-text-secondary block mb-1.5 text-start">
              {t('presentAddress', 'Present Address')}
            </label>
            <AddressPickerInput
              value={{
                address: formData.address || '',
                division: formData.division || '',
                district: formData.district || '',
                upazila: formData.upazila_thana || '',
                postalCode: formData.postal_code || '',
              }}
              onChange={(val: any) => {
                onChange('address', val?.address);
                onChange('division', val?.division);
                onChange('district', val?.district);
                onChange('upazila_thana', val?.upazila);
                onChange('postal_code', val?.postalCode);
              }}
            />
          </div>

          <div className="pt-1 border-0">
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
              <label className="text-xs font-bold theme-text-secondary block mb-1.5 text-start">
                {t('permanentAddress', 'Permanent Address')}
              </label>
              <AddressPickerInput
                value={{
                  address: formData.permanent_address || '',
                  division: formData.permanent_division || '',
                  district: formData.permanent_district || '',
                  upazila: formData.permanent_upazila_thana || '',
                }}
                onChange={(val: any) => {
                  onChange('permanent_address', val?.address);
                  onChange('permanent_division', val?.division);
                  onChange('permanent_district', val?.district);
                  onChange('permanent_upazila_thana', val?.upazila);
                }}
              />
            </div>
          )}
        </div>
      </div>

      {/* 2. Payroll & Banking Section */}
      {showPayroll && (
        <div className="theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs space-y-4 border-0">
          <div className="text-start">
            <h4 className="text-sm font-bold theme-text-primary">
              {t('payrollSectionTitle', 'Salary Structure & Banking Details')}
            </h4>
            <p className="text-xs theme-text-secondary mt-0.5">
              {t(
                'payrollSectionSubtitle',
                'Configure compensation schedule and direct deposit or mobile banking account.'
              )}
            </p>
          </div>

          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4 border-0">
            <CustomSelect
              label={t('salaryType', 'Salary Type')}
              options={salaryTypeOptions}
              value={formData.salary_type || 'MONTHLY_FIXED'}
              onChange={(val) => onChange('salary_type', val)}
            />

            <CustomInput
              label={t('baseSalaryBdt', 'Base Monthly Salary (BDT)')}
              name="base_salary"
              type="number"
              placeholder="e.g. 25000"
              value={String(formData.base_salary || '')}
              onChange={(val) => onChange('base_salary', Number(val) || 0)}
            />
          </div>

          <div className="grid grid-cols-1 @[520px]:grid-cols-3 gap-4 border-0">
            <CustomInput
              label={t('bankNameOptional', 'Bank Name (Optional)')}
              name="bank_name"
              placeholder="e.g. Islami Bank Bangladesh"
              value={formData.bank_name || ''}
              onChange={(val) => onChange('bank_name', val)}
            />

            <CustomInput
              label={t('bankAccountNo', 'Bank Account No.')}
              name="bank_account_no"
              placeholder="2050XXXXXXXXXXXXX"
              value={formData.bank_account_no || ''}
              onChange={(val) => onChange('bank_account_no', val)}
            />

            <div data-field-id="mobile_banking_no">
              <CustomInput
                id="staff-field-mobile_banking_no"
                label={t('mobileBanking', 'Mobile Banking (bKash/Nagad)')}
                name="mobile_banking_no"
                placeholder="01XXXXXXXXX"
                value={formData.mobile_banking_no || ''}
                onChange={(val) => onChange('mobile_banking_no', val)}
                error={errors.mobile_banking_no}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
