import React from 'react';
import { LocationIcon } from '@/components/ui/Icons';
import { useTranslation } from '@/i18n';
import type { AcademyProfileFormData } from '../types';

export interface AcademyContactLocationSectionProps {
  formData: AcademyProfileFormData;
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
}) => {
  const { t, localizeEntity } = useTranslation('academyProfile');
  const displayAddress = localizeEntity(
    formData,
    ['street_address', 'address', 'address_i18n'],
    formData.address || formData.street_address
  );

  return (
    <section className="@container theme-bg-surface rounded-3xl p-5 @[640px]:p-6 shadow-xs border-0 space-y-5 flex flex-col justify-between">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-2xl theme-bg-app flex items-center justify-center shrink-0">
          <LocationIcon className="w-5 h-5 theme-accent" />
        </div>
        <div className="min-w-0">
          <h3 className="text-base font-bold theme-text-primary tracking-tight">
            {t('contactLocationTitle', 'Contact & Campus Location')}
          </h3>
        </div>
      </div>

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
          value={displayAddress}
        />
      </div>
    </section>
  );
};

export default AcademyContactLocationSection;
