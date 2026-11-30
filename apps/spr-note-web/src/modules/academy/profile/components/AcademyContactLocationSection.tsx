import React from 'react';
import { LocationIcon } from '@/components/ui/Icons';
import CustomInput from '@/components/ui/CustomInput';
import CustomSelect from '@/components/ui/CustomSelect';
import { useTranslation } from '@/i18n';
import { BANGLADESH_DIVISIONS } from '@/utils/bangladeshGeoData';
import type { AcademyProfileFormData } from '../types';

export interface AcademyContactLocationSectionProps {
  formData: AcademyProfileFormData;
  isEditing: boolean;
  availableDistricts: string[];
  availableThanas: string[];
  onFieldChange: <K extends keyof AcademyProfileFormData>(
    field: K,
    value: AcademyProfileFormData[K]
  ) => void;
  onDivisionChange: (division: string) => void;
  onDistrictChange: (district: string) => void;
}

const ReadTile: React.FC<{ label: string; value: string; mono?: boolean }> = ({
  label,
  value,
  mono = false,
}) => (
  <div className="theme-bg-app rounded-2xl px-4 py-3 border-0 space-y-1 min-w-0">
    <div className="text-[11px] font-bold uppercase tracking-wider theme-text-secondary">
      {label}
    </div>
    <div className={`text-sm font-semibold theme-text-primary break-words ${mono ? 'font-mono' : ''}`}>
      {value || '--'}
    </div>
  </div>
);

export const AcademyContactLocationSection: React.FC<AcademyContactLocationSectionProps> = ({
  formData,
  isEditing,
  availableDistricts,
  availableThanas,
  onFieldChange,
  onDivisionChange,
  onDistrictChange,
}) => {
  const { t } = useTranslation('academyProfile');

  return (
    <section className="@container theme-bg-surface rounded-3xl p-5 @[640px]:p-6 shadow-xs border-0 space-y-5 flex flex-col justify-between">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-2xl theme-bg-app flex items-center justify-center shrink-0">
          <LocationIcon className="w-5 h-5 theme-accent" />
        </div>
        <div className="min-w-0">
          <h3 className="text-base font-bold theme-text-primary tracking-tight">
            {t('contactLocationTitle', 'Contact & Campus Location')}
          </h3>
          <p className="text-xs theme-text-secondary mt-0.5">
            {t(
              'contactLocationSubtitle',
              'Official communication channels and physical campus coordinates'
            )}
          </p>
        </div>
      </div>

      {isEditing ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
            <CustomInput
              type="phone"
              label={t('primaryPhoneLabel', 'Primary Phone')}
              required
              value={formData.phone}
              onChange={(val: string) => onFieldChange('phone', val)}
              placeholder={t('primaryPhonePlaceholder', 'e.g. 01712345678')}
            />
            <CustomInput
              type="email"
              label={t('officialEmailLabel', 'Official Email')}
              required
              value={formData.email}
              onChange={(val: string) => onFieldChange('email', val)}
              placeholder={t('officialEmailPlaceholder', 'e.g. info@academy.edu')}
            />
          </div>

          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
            <CustomSelect
              label={t('divisionLabel', 'Division')}
              value={formData.division}
              onChange={onDivisionChange}
              options={BANGLADESH_DIVISIONS}
              placeholder={t('selectDivisionPlaceholder', 'Select Division')}
            />
            <CustomSelect
              label={t('districtLabel', 'District')}
              value={formData.district}
              onChange={onDistrictChange}
              options={availableDistricts}
              placeholder={t('selectDistrictPlaceholder', 'Select District')}
              searchable
            />
            {availableThanas.length > 0 ? (
              <CustomSelect
                label={t('thanaLabel', 'Upazila / Thana')}
                value={formData.upazila_thana}
                onChange={(val: string) => onFieldChange('upazila_thana', val)}
                options={availableThanas}
                placeholder={t('selectThanaPlaceholder', 'Select Thana')}
                searchable
              />
            ) : (
              <CustomInput
                label={t('thanaLabel', 'Upazila / Thana')}
                value={formData.upazila_thana}
                onChange={(val: string) => onFieldChange('upazila_thana', val)}
                placeholder={t('thanaInputPlaceholder', 'e.g. Mirpur')}
              />
            )}
            <CustomInput
              label={t('postalCodeLabel', 'Postal Code')}
              value={formData.postal_code}
              onChange={(val: string) => onFieldChange('postal_code', val)}
              placeholder={t('postalCodePlaceholder', 'e.g. 1216')}
            />
          </div>

          <CustomInput
            label={t('streetAddressLabel', 'Campus Street Address & Location')}
            value={formData.address}
            onChange={(val: string) => onFieldChange('address', val)}
            placeholder={t('streetAddressPlaceholder', 'e.g. House #12, Road #4, Sector #7, Uttara')}
          />
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3">
            <ReadTile
              label={t('primaryPhoneLabel', 'Primary Phone')}
              value={formData.phone}
              mono
            />
            <ReadTile
              label={t('officialEmailLabel', 'Official Email')}
              value={formData.email}
            />
            <ReadTile label={t('divisionLabel', 'Division')} value={formData.division} />
            <ReadTile label={t('districtLabel', 'District')} value={formData.district} />
            <ReadTile label={t('thanaLabel', 'Upazila / Thana')} value={formData.upazila_thana} />
            <ReadTile
              label={t('postalCodeLabel', 'Postal Code')}
              value={formData.postal_code}
              mono
            />
          </div>
          <ReadTile
            label={t('streetAddressLabel', 'Campus Street Address & Location')}
            value={formData.address}
          />
        </div>
      )}
    </section>
  );
};

export default AcademyContactLocationSection;
