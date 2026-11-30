import React from 'react';
import { BuildingOfficeIcon } from '@/components/ui/Icons';
import CustomInput from '@/components/ui/CustomInput';
import CustomSelect from '@/components/ui/CustomSelect';
import { useTranslation } from '@/i18n';
import type { AcademyProfileFormData } from '../types';

export interface AcademyCredentialsSectionProps {
  formData: AcademyProfileFormData;
  isEditing: boolean;
  typeLabel: string;
  categoryOptions: Array<{ label: string; value: string }>;
  onFieldChange: <K extends keyof AcademyProfileFormData>(
    field: K,
    value: AcademyProfileFormData[K]
  ) => void;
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
  isEditing,
  typeLabel,
  categoryOptions,
  onFieldChange,
}) => {
  const { t, formatDate } = useTranslation('academyProfile');

  const establishedStr = formData.created_at
    ? formatDate(formData.created_at, { day: '2-digit', month: 'short', year: 'numeric' })
    : '--';

  return (
    <section className="@container theme-bg-surface rounded-3xl p-5 @[640px]:p-6 shadow-xs border-0 space-y-5 flex flex-col justify-between">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-2xl theme-bg-app flex items-center justify-center shrink-0">
          <BuildingOfficeIcon className="w-5 h-5 theme-accent" />
        </div>
        <div className="min-w-0">
          <h3 className="text-base font-bold theme-text-primary tracking-tight">
            {t('credentialsTitle', 'Academy Identity & Credentials')}
          </h3>
          <p className="text-xs theme-text-secondary mt-0.5">
            {t(
              'credentialsSubtitle',
              'Official institution registration, bilingual titles, and workspace identity'
            )}
          </p>
        </div>
      </div>

      <div className="space-y-4">
        {isEditing ? (
          <>
            <CustomInput
              label={t('officialNameLabel', 'Institution Official Name')}
              required
              value={formData.name}
              onChange={(val: string) => onFieldChange('name', val)}
              placeholder={t('officialNamePlaceholder', 'e.g. Darul Uloom Islamic Academy')}
            />
            <CustomInput
              label={t('nativeNameLabel', 'Native / Regional Name')}
              optional
              value={formData.bangla_name}
              onChange={(val: string) => onFieldChange('bangla_name', val)}
              placeholder={t('nativeNamePlaceholder', 'e.g. Local or native script title')}
            />
            <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
              <CustomSelect
                label={t('categoryLabel', 'Institution Category / Type')}
                value={formData.institution_type}
                onChange={(val: string) => onFieldChange('institution_type', val)}
                options={categoryOptions}
              />
              <CustomInput
                label={t('eiinLabel', 'EIIN / Govt. Reg Number')}
                optional
                value={formData.eiin_or_reg_no}
                onChange={(val: string) => onFieldChange('eiin_or_reg_no', val)}
                placeholder={t('eiinPlaceholder', 'e.g. 132456')}
              />
              <CustomInput
                label={t('slugLabel', 'Web Slug / Portal URL')}
                prefix="a/"
                value={formData.slug}
                onChange={(val: string) =>
                  onFieldChange(
                    'slug',
                    String(val || '')
                      .toLowerCase()
                      .replace(/[^a-z0-9-]/g, '')
                  )
                }
                placeholder={t('slugPlaceholder', 'e.g. darul-quran')}
              />
              <ReadTile
                label={t('establishedDateLabel', 'Established / Reg Date')}
                value={establishedStr}
              />
            </div>
          </>
        ) : (
          <div className="space-y-3">
            <ReadTile
              label={t('officialNameLabel', 'Institution Official Name')}
              value={formData.name}
            />
            <ReadTile
              label={t('nativeNameLabel', 'Native / Regional Name')}
              value={formData.bangla_name}
            />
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
        )}
      </div>
    </section>
  );
};

export default AcademyCredentialsSection;
