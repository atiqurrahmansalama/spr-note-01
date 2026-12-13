import React, { useState } from 'react';
import { PageContainer } from '@/components/layout';
import EmptyState from '@/components/ui/EmptyState';
import { ShieldCheckIcon } from '@/components/ui/Icons';
import { useFeatureControl } from '@/context/FeatureControlContext';
import { useTenant } from '@/context/TenantContext';
import { useTranslation } from '@/i18n';
import InstitutionOnboardingForm from '../../academy/campus-structure/academies/InstitutionOnboardingForm';
import './locales';

/**
 * OnboardingHubView
 * =================
 * Clean, Admission-style view for Academy Onboarding & Institutional Provisioning.
 */
export interface OnboardingHubViewProps {
  embedded?: boolean;
}

export const OnboardingHubView: React.FC<OnboardingHubViewProps> = ({ embedded = false }) => {
  const { t } = useTranslation('onboarding');
  const { isSectionEnabled } = useFeatureControl();
  const { refreshInstitutions } = useTenant();

  const [academyResetKey, setAcademyResetKey] = useState<number>(0);

  const canOnboardAcademy = isSectionEnabled('app_onboarding');

  const body = canOnboardAcademy ? (
    <div className="@container max-w-5xl mx-auto w-full text-left rtl:text-right">
      <InstitutionOnboardingForm
        key={`onboarding-academy-${academyResetKey}`}
        isEmbedded={false}
        onSuccess={() => {
          refreshInstitutions();
        }}
        onCancel={() => setAcademyResetKey((prev) => prev + 1)}
      />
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
  );

  if (embedded) {
    return <div className="@container pb-12">{body}</div>;
  }

  return <PageContainer className="@container pb-12">{body}</PageContainer>;
};

export default OnboardingHubView;
