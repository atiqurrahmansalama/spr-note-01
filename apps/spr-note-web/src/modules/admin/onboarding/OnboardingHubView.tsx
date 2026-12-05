import React, { useState } from 'react';
import { PageContainer } from '@/components/layout';
import EmptyState from '@/components/ui/EmptyState';
import { BuildingOfficeIcon, ShieldCheckIcon } from '@/components/ui/Icons';
import { useFeatureControl } from '@/context/FeatureControlContext';
import { useTenant } from '@/context/TenantContext';
import { useTranslation } from '@/i18n';
import InstitutionOnboardingForm from '../../academy/campus-structure/academies/InstitutionOnboardingForm';
import './locales';

/**
 * OnboardingHubView
 * =================
 * Dedicated borderless App Management view for Academy Onboarding & Institutional Provisioning.
 * Adheres to @container responsiveness and multi-language institutional setup.
 */
export const OnboardingHubView: React.FC = () => {
  const { t } = useTranslation('onboarding');
  const { isSectionEnabled } = useFeatureControl();
  const { refreshInstitutions } = useTenant();

  const [academyResetKey, setAcademyResetKey] = useState<number>(0);

  const canOnboardAcademy = isSectionEnabled('app_onboarding');

  return (
    <PageContainer className="pb-12">
      {canOnboardAcademy ? (
        <div className="@container max-w-3xl mx-auto w-full space-y-5 text-left rtl:text-right">
          {/* Header Banner Card */}
          <div className="theme-bg-surface rounded-3xl p-5 @[580px]:p-6 shadow-xs border-0 flex items-start gap-4">
            <div className="w-11 h-11 rounded-2xl bg-[var(--accent-main)]/15 theme-accent flex items-center justify-center shrink-0 border-0">
              <BuildingOfficeIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base @[580px]:text-lg font-extrabold theme-text-primary tracking-tight">
                {t('onboardAcademyHeading', 'Onboard New Academy')}
              </h2>
              <p className="text-xs theme-text-secondary mt-1 leading-relaxed">
                {t(
                  'onboardAcademySubheading',
                  'Provision a new institution, configure campus address and branding, and assign its root administrator'
                )}
              </p>
            </div>
          </div>

          {/* Wizard Card */}
          <div className="theme-bg-surface rounded-3xl p-5 @[580px]:p-6 shadow-xs border-0">
            <InstitutionOnboardingForm
              key={`onboarding-academy-${academyResetKey}`}
              isEmbedded={true}
              onSuccess={() => {
                refreshInstitutions();
              }}
              onCancel={() => setAcademyResetKey((prev) => prev + 1)}
            />
          </div>
        </div>
      ) : (
        <EmptyState
          variant="flat"
          size="lg"
          icon={ShieldCheckIcon}
          iconVariant="accent"
          title={t('noTabsTitle', 'Academy Onboarding Disabled')}
          description={t(
            'noTabsDescription',
            'Academy Onboarding is currently disabled in Feature & Module Control.'
          )}
          className="theme-bg-surface rounded-3xl shadow-xs border-0"
        />
      )}
    </PageContainer>
  );
};

export default OnboardingHubView;
