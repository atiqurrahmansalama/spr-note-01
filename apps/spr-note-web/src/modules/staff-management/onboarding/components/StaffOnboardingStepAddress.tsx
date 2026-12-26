import React, { useMemo } from 'react';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomCheckbox from '@/components/ui/CustomCheckbox';
import AddressPickerInput from '@/components/ui/AddressPickerInput';
import { LocationIcon, PhoneIcon } from '@/components/ui/Icons';
import { hasAnyLanguageContent, type LocalizedFieldInput } from '@/i18n/localizedEntity';
import { useStaffTranslation } from '../../locales';
import type { StaffOnboardingPayload } from '../../types';

interface StaffOnboardingStepAddressProps {
  formData: StaffOnboardingPayload;
  sameAsPresent: boolean;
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

export const StaffOnboardingStepAddress: React.FC<StaffOnboardingStepAddressProps> = ({
  formData,
  sameAsPresent,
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
              placeholder={t('emergencyContactNamePlaceholder', 'Full name of contact person')}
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
              searchable={false}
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
    </div>
  );
};
