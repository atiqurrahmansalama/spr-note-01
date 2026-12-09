import React from 'react';
import { EditIcon } from '@/components/ui/Icons';
import CustomButton from '@/components/ui/CustomButton';
import { useTranslation } from '@/i18n';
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

  return (
    <div className="@container theme-bg-surface rounded-3xl p-5 @[640px]:p-6 shadow-xs border-0">
      <div className="flex flex-col @[520px]:flex-row @[520px]:items-center justify-between gap-4">
        {/* Clean Identity Strip (Zero photo camera button or status clutter) */}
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

          <div className="min-w-0">
            <h2 className="text-lg @[640px]:text-xl font-black tracking-tight theme-text-primary truncate">
              {displayName}
            </h2>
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
