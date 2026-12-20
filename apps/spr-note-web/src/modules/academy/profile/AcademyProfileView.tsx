import React from 'react';
import { PageContainer } from '@/components/layout';
import { ProfileHubSkeleton } from '@/components/ui/ModuleSkeletons';
import { CheckCircleIcon } from '@/components/ui/Icons';
import { useAuth } from '@/context/AuthContext';
import { useDrawerRegistration, useRightSidebar } from '@/context/RightSidebarContext';
import { useTenant } from '@/context/TenantContext';
import { useTranslation } from '@/i18n';
import { isUserSuperAdmin } from '@/utils/roleUtils';
import InstitutionEditForm from '@/modules/academy/campus-structure/academies/InstitutionEditForm';
import {
  AcademyContactLocationSection,
  AcademyCredentialsSection,
  AcademyIdentityCard,
} from './components';
import { useAcademyProfile } from './hooks';
import type { AcademyProfileViewProps } from './types';
import './locales';

export const AcademyProfileView: React.FC<AcademyProfileViewProps> = ({
  isEmbedded = false,
}) => {
  const { t, formatDate } = useTranslation('academyProfile');
  const { openDrawer, closeDrawer } = useRightSidebar();
  const { user } = useAuth();
  const { isMultiTenantAdmin } = useTenant();
  const isSuperAdmin = isUserSuperAdmin(user, isMultiTenantAdmin);

  const {
    isLoading,
    rawInstitution,
    formData,
    loadData,
    refreshInstitutions,
    typeLabel,
  } = useAcademyProfile();

  useDrawerRegistration(
    'academy-profile-edit',
    () => ({
      title: t('editProfile', 'Edit Academy Profile'),
      subtitle: formData.name || t('defaultNamePlaceholder', 'Academy Name'),
      category: 'Institution & Campus',
      width: 'md',
      content: (
        <InstitutionEditForm
          key={`academy-profile-edit-${rawInstitution?.id || formData.id || 'current'}`}
          institution={rawInstitution || (formData as any)}
          showStructureQuotas={isSuperAdmin}
          onSuccess={() => {
            closeDrawer();
            loadData();
            refreshInstitutions?.();
          }}
          onCancel={() => closeDrawer()}
        />
      ),
    }),
    [rawInstitution, formData, isSuperAdmin, closeDrawer, loadData, refreshInstitutions, t]
  );

  if (isLoading) {
    return (
      <PageContainer isEmbedded={isEmbedded} className="pb-12">
        <ProfileHubSkeleton />
      </PageContainer>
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
      <div className="space-y-5">
        {/* Clean Identity Hero (Opens Edit Onboard Academy drawer) */}
        <AcademyIdentityCard
          formData={formData}
          onStartEdit={() => openDrawer('academy-profile-edit')}
        />

        {/* Main 2-Column Workspace Grid */}
        <div className="grid grid-cols-1 @[900px]:grid-cols-2 gap-5 items-stretch">
          <AcademyCredentialsSection
            formData={formData}
            typeLabel={typeLabel}
          />

          <AcademyContactLocationSection formData={formData} />
        </div>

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
