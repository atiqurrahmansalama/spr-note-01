import React from 'react';
import { BuildingOfficeIcon } from '@/components/ui/Icons';
import { useTranslation } from '@/i18n';
import type { AcademyProfileFormData } from '../types';

export interface AcademyCredentialsSectionProps {
  formData: AcademyProfileFormData;
  typeLabel: string;
}

const ReadTile: React.FC<{
  label: string;
  value: string;
  mono?: boolean;
  accent?: boolean;
}> = ({ label, value, mono = false, accent = false }) => (
  <div className="theme-bg-app rounded-2xl px-4 py-3 border-0 space-y-1">
    <div className="text-[11px] font-bold uppercase tracking-wider theme-text-secondary">
      {label}
    </div>
    <div
      className={`text-sm font-semibold break-words ${
        accent ? 'theme-accent' : 'theme-text-primary'
      } ${mono ? 'font-mono' : ''}`}
    >
      {value || '--'}
    </div>
  </div>
);

export const AcademyCredentialsSection: React.FC<AcademyCredentialsSectionProps> = ({
  formData,
  typeLabel,
}) => {
  const { t, formatDate, localizeEntity } = useTranslation('academyProfile');

  const establishedStr = formData.created_at
    ? formatDate(formData.created_at, { day: '2-digit', month: 'short', year: 'numeric' })
    : '--';
  const officialName = localizeEntity(formData, ['name', 'name_i18n'], formData.name);

  return (
    <section className="@container theme-bg-surface rounded-3xl p-5 @[640px]:p-6 shadow-xs border-0 space-y-5 flex flex-col justify-between">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-2xl theme-bg-app flex items-center justify-center shrink-0">
          <BuildingOfficeIcon className="w-5 h-5 theme-accent" />
        </div>
        <div className="min-w-0">
          <h3 className="text-base font-bold theme-text-primary tracking-tight">
            {t('credentialsTitle', 'Academy Identity & Credentials')}
          </h3>
        </div>
      </div>

      <div className="space-y-3">
        <ReadTile
          label={t('officialNameLabel', 'Institution Official Name')}
          value={officialName}
        />
        {formData.bangla_name && (
          <ReadTile
            label={t('nativeNameLabel', 'Native / Regional Name')}
            value={formData.bangla_name}
          />
        )}
        <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3">
          <ReadTile
            label={t('categoryLabel', 'Institution Category / Type')}
            value={typeLabel}
          />
          <ReadTile
            label={t('eiinLabel', 'EIIN / Govt. Reg Number')}
            value={formData.eiin_or_reg_no}
            mono
          />
          <ReadTile
            label={t('slugLabel', 'Web Slug / Portal URL')}
            value={formData.slug ? `/a/${formData.slug}` : '--'}
            mono
            accent={Boolean(formData.slug)}
          />
          <ReadTile
            label={t('establishedDateLabel', 'Established / Reg Date')}
            value={establishedStr}
          />
        </div>
      </div>
    </section>
  );
};

export default AcademyCredentialsSection;
