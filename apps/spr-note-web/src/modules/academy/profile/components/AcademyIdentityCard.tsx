import React from 'react';
import {
  CameraIcon,
  CheckCircleIcon,
  CloseIcon,
  EditIcon,
  SaveIcon,
} from '@/components/ui/Icons';
import CustomButton from '@/components/ui/CustomButton';
import { useTranslation } from '@/i18n';
import type { AcademyProfileFormData } from '../types';

export interface AcademyIdentityCardProps {
  formData: AcademyProfileFormData;
  typeLabel: string;
  isEditing: boolean;
  isSaving: boolean;
  onTriggerLogoUpload: () => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSave: () => void;
}

export const AcademyIdentityCard: React.FC<AcademyIdentityCardProps> = ({
  formData,
  typeLabel,
  isEditing,
  isSaving,
  onTriggerLogoUpload,
  onStartEdit,
  onCancelEdit,
  onSave,
}) => {
  const { t, formatDate } = useTranslation('academyProfile');

  const establishedDisplay = formData.created_at
    ? formatDate(formData.created_at, { year: 'numeric', month: 'short' })
    : null;

  return (
    <div className="@container theme-bg-surface rounded-3xl p-5 @[640px]:p-6 shadow-xs border-0">
      <div className="flex flex-col @[640px]:flex-row @[640px]:items-center justify-between gap-4">
        {/* Identity Strip */}
        <div className="flex items-center gap-4 min-w-0">
          <div className="relative group shrink-0">
            <div className="w-16 h-16 @[640px]:w-20 @[640px]:h-20 rounded-2xl theme-bg-app border-0 flex items-center justify-center font-black text-2xl theme-accent overflow-hidden shadow-xs">
              {formData.logo_url ? (
                <img
                  src={formData.logo_url}
                  alt={formData.name || t('defaultNamePlaceholder', 'Academy Name')}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>
                  {formData.name ? formData.name.charAt(0).toUpperCase() : 'A'}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={onTriggerLogoUpload}
              title={t('uploadLogoTooltip', 'Upload Academy Logo')}
              className="absolute -bottom-1 -end-1 p-1.5 rounded-xl theme-bg-accent theme-accent-text shadow-sm hover:scale-105 transition cursor-pointer border-0"
            >
              <CameraIcon className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--accent-main)]/12 text-[var(--accent-main)]">
                {typeLabel}
              </span>
              {formData.is_verified && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                  <CheckCircleIcon className="w-3 h-3" />
                  <span>{t('verifiedBadge', 'Verified')}</span>
                </span>
              )}
              {establishedDisplay && (
                <span className="text-[11px] font-medium theme-text-secondary">
                  {t('establishedPrefix', 'Est.')} {establishedDisplay}
                </span>
              )}
            </div>

            <h2 className="text-lg @[640px]:text-xl font-black tracking-tight theme-text-primary truncate">
              {formData.name || t('defaultNamePlaceholder', 'Academy Name')}
            </h2>

            {formData.bangla_name && (
              <p className="text-xs @[640px]:text-sm theme-text-secondary truncate">
                {formData.bangla_name}
              </p>
            )}
          </div>
        </div>

        {/* Inline Action Controls */}
        <div className="flex items-center gap-2 shrink-0 self-start @[640px]:self-center">
          {isEditing ? (
            <>
              <CustomButton
                variant="sub"
                size="sm"
                icon={CloseIcon}
                disabled={isSaving}
                onClick={onCancelEdit}
              >
                {t('cancel', 'Cancel')}
              </CustomButton>
              <CustomButton
                variant="primary"
                size="sm"
                icon={SaveIcon}
                loading={isSaving}
                loadingText={t('saving', 'Saving...')}
                onClick={onSave}
              >
                {t('saveChanges', 'Save Changes')}
              </CustomButton>
            </>
          ) : (
            <CustomButton
              variant="primary"
              size="sm"
              icon={EditIcon}
              onClick={onStartEdit}
            >
              {t('editProfile', 'Edit Profile')}
            </CustomButton>
          )}
        </div>
      </div>
    </div>
  );
};

export default AcademyIdentityCard;
