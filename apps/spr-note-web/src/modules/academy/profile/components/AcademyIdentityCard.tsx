import React, { useMemo } from 'react';
import { EditIcon } from '@/components/ui/Icons';
import CustomButton from '@/components/ui/CustomButton';
import { useTranslation, SUPPORTED_LANGUAGES } from '@/i18n';
import type { AcademyProfileFormData } from '../types';

export interface AcademyIdentityCardProps {
  formData: AcademyProfileFormData;
  onStartEdit: () => void;
}

export const AcademyIdentityCard: React.FC<AcademyIdentityCardProps> = ({
  formData,
  onStartEdit,
}) => {
  const { t, localizeEntity } = useTranslation('academyProfile');
  const displayName =
    localizeEntity(formData, ['name', 'name_i18n'], formData.name) ||
    t('defaultNamePlaceholder', 'Academy Name');

  // Collect all populated language variants of the institution name
  const localizedNames = useMemo(() => {
    const i18n = formData.name_i18n || {};
    const list: Array<{ code: string; value: string; dir: 'ltr' | 'rtl' }> = [];
    for (const lang of SUPPORTED_LANGUAGES) {
      const candidate =
        (typeof i18n[lang.code] === 'string' && i18n[lang.code].trim()) ||
        (lang.code === 'en' && formData.name?.trim()) ||
        (lang.code === 'bn' && formData.bangla_name?.trim()) ||
        '';
      if (candidate) {
        list.push({ code: lang.code, value: candidate, dir: lang.dir });
      }
    }
    return list;
  }, [formData.name, formData.name_i18n, formData.bangla_name]);

  const secondaryNames = localizedNames.filter((item) => item.value !== displayName);

  return (
    <div className="@container theme-bg-surface rounded-3xl p-5 @[640px]:p-6 shadow-xs border-0">
      <div className="flex flex-col @[520px]:flex-row @[520px]:items-center justify-between gap-4">
        {/* Clean Identity Strip */}
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-16 h-16 @[640px]:w-20 @[640px]:h-20 rounded-2xl theme-bg-app border-0 flex items-center justify-center font-black text-2xl theme-accent overflow-hidden shadow-xs shrink-0">
            {formData.logo_url ? (
              <img
                src={formData.logo_url}
                alt={displayName}
                className="w-full h-full object-cover"
              />
            ) : (
              <span>{displayName.charAt(0).toUpperCase()}</span>
            )}
          </div>

          <div className="min-w-0 space-y-1">
            <h2 className="text-lg @[640px]:text-xl font-black tracking-tight theme-text-primary break-words">
              {displayName}
            </h2>
            {secondaryNames.length > 0 && (
              <div className="flex flex-col gap-0.5">
                {secondaryNames.map((entry) => (
                  <p
                    key={entry.code}
                    dir={entry.dir}
                    style={{ fontFamily: `var(--font-${entry.code}, inherit)` }}
                    className="text-xs @[640px]:text-sm font-medium theme-text-secondary break-words text-start"
                  >
                    {entry.value}
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Drawer Edit Action */}
        <div className="flex items-center gap-2 shrink-0 self-start @[520px]:self-center">
          <CustomButton
            variant="primary"
            size="sm"
            icon={EditIcon}
            onClick={onStartEdit}
          >
            {t('editProfile', 'Edit Profile')}
          </CustomButton>
        </div>
      </div>
    </div>
  );
};

export default AcademyIdentityCard;
