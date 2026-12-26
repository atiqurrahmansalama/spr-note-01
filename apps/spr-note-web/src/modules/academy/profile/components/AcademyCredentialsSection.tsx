import React, { useMemo } from 'react';
import { BuildingOfficeIcon } from '@/components/ui/Icons';
import { useTranslation, SUPPORTED_LANGUAGES } from '@/i18n';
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
  const { t, formatDate } = useTranslation('academyProfile');

  // Strictly display actual Established Date (never registration/created_at date)
  const establishedStr = formData.established_date
    ? formatDate(formData.established_date, { day: '2-digit', month: 'short', year: 'numeric' })
    : '--';

  // Display all populated languages of the institution name
  const nameEntries = useMemo(() => {
    const i18n = formData.name_i18n || {};
    const list: Array<{ code: string; label: string; value: string; dir: 'ltr' | 'rtl' }> = [];
    for (const lang of SUPPORTED_LANGUAGES) {
      const candidate =
        (typeof i18n[lang.code] === 'string' && i18n[lang.code].trim()) ||
        (lang.code === 'en' && formData.name?.trim()) ||
        (lang.code === 'bn' && formData.bangla_name?.trim()) ||
        '';
      if (candidate) {
        list.push({
          code: lang.code,
          label: lang.nativeName,
          value: candidate,
          dir: lang.dir,
        });
      }
    }
    return list;
  }, [formData.name, formData.name_i18n, formData.bangla_name]);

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
        {/* All Populated Languages for Institution Name */}
        <div className="theme-bg-app rounded-2xl px-4 py-3 border-0 space-y-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wider theme-text-secondary">
            {t('officialNameLabel', 'Institution Official Name')}
          </div>
          {nameEntries.length > 0 ? (
            <div className="space-y-2">
              {nameEntries.map((entry) => (
                <div
                  key={entry.code}
                  className="flex items-baseline justify-between gap-3"
                >
                  <span
                    dir={entry.dir}
                    style={{ fontFamily: `var(--font-${entry.code}, inherit)` }}
                    className="text-sm font-semibold theme-text-primary break-words min-w-0 flex-1 text-start"
                  >
                    {entry.value}
                  </span>
                  <span className="text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 rounded-md theme-bg-surface theme-text-secondary shrink-0 border-0">
                    {entry.code.toUpperCase()}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-sm font-semibold theme-text-primary">--</div>
          )}
        </div>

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
            label={t('establishedDateLabel', 'Established Date')}
            value={establishedStr}
          />
        </div>
      </div>
    </section>
  );
};

export default AcademyCredentialsSection;
