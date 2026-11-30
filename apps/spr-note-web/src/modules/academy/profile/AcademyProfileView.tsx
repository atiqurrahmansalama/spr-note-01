import React from 'react';
import { PageContainer } from '@/components/layout';
import RouteLoadingFallback from '@/components/ui/RouteLoadingFallback';
import { CheckCircleIcon } from '@/components/ui/Icons';
import { useTranslation } from '@/i18n';
import {
  AcademyContactLocationSection,
  AcademyCredentialsSection,
  AcademyIdentityCard,
  AcademyPublicPortalsCard,
} from './components';
import { useAcademyProfile } from './hooks';
import type { AcademyProfileViewProps } from './types';
import './locales';

export const AcademyProfileView: React.FC<AcademyProfileViewProps> = ({
  isEmbedded = false,
}) => {
  const { t, formatDate } = useTranslation('academyProfile');

  const {
    fileInputRef,
    isLoading,
    isEditing,
    setIsEditing,
    isSaving,
    formData,
    typeLabel,
    categoryOptions,
    availableDistricts,
    availableThanas,
    handleFieldChange,
    handleDivisionChange,
    handleDistrictChange,
    handleLogoUpload,
    handleCancelEdit,
    handleSave,
  } = useAcademyProfile();

  if (isLoading) {
    return (
      <RouteLoadingFallback
        title={t('loadingProfile', 'Loading Academy Profile...')}
      />
    );
  }

  const lastUpdatedText = formData.updated_at
    ? formatDate(formData.updated_at, {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '--';

  return (
    <PageContainer isEmbedded={isEmbedded} className="pb-12">
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleLogoUpload}
        accept="image/*"
        className="hidden"
      />

      <div className="space-y-5">
        {/* Compact Identity Hero & Edit Actions (Zero Big Header, Zero KPI Cards) */}
        <AcademyIdentityCard
          formData={formData}
          typeLabel={typeLabel}
          isEditing={isEditing}
          isSaving={isSaving}
          onTriggerLogoUpload={() => fileInputRef.current?.click()}
          onStartEdit={() => setIsEditing(true)}
          onCancelEdit={handleCancelEdit}
          onSave={() => handleSave()}
        />

        {/* Main 2-Column Workspace Grid */}
        <div className="grid grid-cols-1 @[900px]:grid-cols-2 gap-5 items-stretch">
          <AcademyCredentialsSection
            formData={formData}
            isEditing={isEditing}
            typeLabel={typeLabel}
            categoryOptions={categoryOptions}
            onFieldChange={handleFieldChange}
          />

          <AcademyContactLocationSection
            formData={formData}
            isEditing={isEditing}
            availableDistricts={availableDistricts}
            availableThanas={availableThanas}
            onFieldChange={handleFieldChange}
            onDivisionChange={handleDivisionChange}
            onDistrictChange={handleDistrictChange}
          />
        </div>

        {/* Public Institutional Links & Portals */}
        <AcademyPublicPortalsCard formData={formData} />

        {/* Subtle Context Footer */}
        <div className="flex flex-col @[520px]:flex-row items-center justify-between gap-2 px-1 pt-1 text-xs theme-text-secondary">
          <span className="font-mono text-[11px]">
            {t('lastUpdatedLabel', 'Last Updated')}: {lastUpdatedText}
          </span>
          <span className="inline-flex items-center gap-1.5 theme-accent font-semibold text-[11px]">
            <CheckCircleIcon className="w-3.5 h-3.5" />
            <span>{t('activeTenantContext', 'Active Tenant Database Context')}</span>
          </span>
        </div>
      </div>
    </PageContainer>
  );
};

export default AcademyProfileView;
