import React, { useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageContainer } from '@/components/layout';
import PageHeader from '@/components/ui/PageHeader';
import TabSwitcher from '@/components/ui/TabSwitcher';
import EmptyState from '@/components/ui/EmptyState';
import {
  AdmissionIcon,
  BuildingOfficeIcon,
  SectionControlIcon,
  ShieldCheckIcon,
} from '@/components/ui/Icons';
import { useAuth } from '@/context/AuthContext';
import { useTenant } from '@/context/TenantContext';
import { useFeatureControl } from '@/context/FeatureControlContext';
import { isUserSuperAdmin } from '@/utils/roleUtils';
import { useTranslation } from '@/i18n';
import OnboardingHubView from '@/modules/admin/onboarding';
import SectionControlView from '@/modules/admin/section-control';
import { AcademyCategoriesPanel } from '@/modules/academy/campus-structure/AcademyStructureTaxonomyPanels';
import './locales';

export type TenantsFeaturesTab = 'onboarding' | 'features' | 'categories';

export interface TenantsFeaturesHubViewProps {
  defaultTab?: TenantsFeaturesTab;
}

/**
 * TenantsFeaturesHubView
 * ======================
 * App Management Hub 2: Consolidated console for Academy Onboarding,
 * Feature & Module Control (Super Admin), and Academy Categories (Super Admin).
 */
export const TenantsFeaturesHubView: React.FC<TenantsFeaturesHubViewProps> = ({
  defaultTab = 'onboarding',
}) => {
  const { t } = useTranslation('appManagementHub');
  const { user } = useAuth();
  const { isMultiTenantAdmin } = useTenant();
  const { isSectionEnabled } = useFeatureControl();
  const [searchParams, setSearchParams] = useSearchParams();

  const isSuperAdmin = isUserSuperAdmin(user, isMultiTenantAdmin);
  const canOnboard = isSectionEnabled('app_onboarding');
  const canControlFeatures = isSuperAdmin && isSectionEnabled('app_section_control');
  const canManageCategories = isSuperAdmin;

  const tabs = useMemo(
    () => [
      ...(canOnboard
        ? [
            {
              id: 'onboarding',
              label: t('tenantsFeatures.tabOnboarding', 'Academy Onboarding'),
              icon: AdmissionIcon,
            },
          ]
        : []),
      ...(canControlFeatures
        ? [
            {
              id: 'features',
              label: t('tenantsFeatures.tabFeatures', 'Feature & Module Control'),
              icon: SectionControlIcon,
            },
          ]
        : []),
      ...(canManageCategories
        ? [
            {
              id: 'categories',
              label: t('tenantsFeatures.tabCategories', 'Academy Categories'),
              icon: BuildingOfficeIcon,
            },
          ]
        : []),
    ],
    [canOnboard, canControlFeatures, canManageCategories, t]
  );

  const paramTab = searchParams.get('tab') as TenantsFeaturesTab | null;
  const activeTab = useMemo(() => {
    if (paramTab && tabs.some((tab) => tab.id === paramTab)) return paramTab;
    if (tabs.some((tab) => tab.id === defaultTab)) return defaultTab;
    return (tabs[0]?.id as TenantsFeaturesTab) || 'onboarding';
  }, [paramTab, defaultTab, tabs]);

  useEffect(() => {
    if (paramTab && !tabs.some((tab) => tab.id === paramTab) && tabs[0]?.id) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('tab', tabs[0].id);
          return next;
        },
        { replace: true }
      );
    }
  }, [paramTab, tabs, setSearchParams]);

  const handleTabChange = (tabId: string) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('tab', tabId);
        return next;
      },
      { replace: true }
    );
  };

  return (
    <PageContainer maxWidth="7xl" className="space-y-4">
      <PageHeader
        icon={BuildingOfficeIcon}
        title={t('tenantsFeatures.title', 'Tenants & Features')}
        subtitle={t(
          'tenantsFeatures.subtitle',
          'Provision academies, configure feature gates and quotas, and manage institutional categories'
        )}
      />

      {tabs.length === 0 ? (
        <EmptyState
          variant="flat"
          size="lg"
          icon={ShieldCheckIcon}
          iconVariant="accent"
          title={t('noAccessTitle', 'Access Restricted')}
          description={t(
            'noAccessDesc',
            'No enabled modules are available for your account in this workspace.'
          )}
          className="theme-bg-surface rounded-3xl shadow-xs border-0"
        />
      ) : (
        <>
          <TabSwitcher tabs={tabs} activeTab={activeTab} onChange={handleTabChange} />

          {activeTab === 'onboarding' && <OnboardingHubView embedded={true} />}
          {activeTab === 'features' && <SectionControlView embedded={true} />}
          {activeTab === 'categories' && <AcademyCategoriesPanel />}
        </>
      )}
    </PageContainer>
  );
};

export default TenantsFeaturesHubView;
