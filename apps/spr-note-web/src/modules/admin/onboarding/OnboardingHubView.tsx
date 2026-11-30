import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageContainer } from '@/components/layout';
import EmptyState from '@/components/ui/EmptyState';
import TabSwitcher from '@/components/ui/TabSwitcher';
import { BuildingOfficeIcon, ShieldCheckIcon, UsersIcon } from '@/components/ui/Icons';
import { useFeatureControl } from '@/context/FeatureControlContext';
import { useTenant } from '@/context/TenantContext';
import { useTranslation } from '@/i18n';
import UserDrawerForm from '../user-management/components/UserDrawerForm';
import InstitutionOnboardingForm from '../../academy/campus-structure/academies/InstitutionOnboardingForm';
import type { OnboardingTabKey } from './types';
import './locales';

/**
 * OnboardingHubView
 * =================
 * Dedicated App Management view for Academy Onboarding & User Account Provisioning:
 *  1) Add User tab
 *  2) Onboard Academy tab
 * Uses standard PageContainer & TabSwitcher, governed dynamically by Feature & Module Control.
 */
export const OnboardingHubView: React.FC = () => {
  const { t } = useTranslation('onboarding');
  const { isSectionEnabled } = useFeatureControl();
  const { refreshInstitutions } = useTenant();
  const [searchParams, setSearchParams] = useSearchParams();

  const [userResetKey, setUserResetKey] = useState<number>(0);
  const [academyResetKey, setAcademyResetKey] = useState<number>(0);

  const canAddUser = isSectionEnabled('onboarding_tab_add_user');
  const canOnboardAcademy = isSectionEnabled('onboarding_tab_onboard_academy');

  const visibleTabs = useMemo(() => {
    const items: Array<{
      id: OnboardingTabKey;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
    }> = [];

    if (canAddUser) {
      items.push({
        id: 'add_user',
        label: t('addUserTab', 'Add User'),
        icon: UsersIcon,
      });
    }

    if (canOnboardAcademy) {
      items.push({
        id: 'onboard_academy',
        label: t('onboardAcademyTab', 'Onboard Academy'),
        icon: BuildingOfficeIcon,
      });
    }

    return items;
  }, [canAddUser, canOnboardAcademy, t]);

  const rawTab = (searchParams.get('tab') || '') as OnboardingTabKey;
  const activeTab = useMemo<OnboardingTabKey | null>(() => {
    if (visibleTabs.length === 0) return null;
    if (visibleTabs.some((tab) => tab.id === rawTab)) return rawTab;
    return visibleTabs[0].id;
  }, [visibleTabs, rawTab]);

  useEffect(() => {
    if (activeTab && rawTab !== activeTab) {
      setSearchParams({ tab: activeTab }, { replace: true });
    }
  }, [activeTab, rawTab, setSearchParams]);

  const handleTabChange = (nextTabId: string) => {
    setSearchParams({ tab: nextTabId });
  };

  return (
    <PageContainer className="pb-12">
      {visibleTabs.length > 0 && activeTab ? (
        <>
          <TabSwitcher
            tabs={visibleTabs}
            activeTab={activeTab}
            onChange={handleTabChange}
          />

          <div className="@container theme-bg-surface rounded-3xl p-5 @[640px]:p-6 shadow-xs border-0 space-y-5">
            {activeTab === 'add_user' && canAddUser && (
              <div className="max-w-2xl mx-auto space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-2xl theme-bg-app flex items-center justify-center shrink-0">
                    <UsersIcon className="w-5 h-5 theme-accent" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold theme-text-primary tracking-tight">
                      {t('addUserHeading', 'Create User Account')}
                    </h2>
                    <p className="text-xs theme-text-secondary mt-0.5">
                      {t(
                        'addUserSubheading',
                        'Assign role credentials, contact info, and active status for a new platform user'
                      )}
                    </p>
                  </div>
                </div>

                <UserDrawerForm
                  key={`onboarding-add-user-${userResetKey}`}
                  mode="add"
                  onSaved={() => {
                    setUserResetKey((prev) => prev + 1);
                    if (typeof window !== 'undefined') {
                      window.dispatchEvent(new CustomEvent('spr_users_updated'));
                    }
                  }}
                  onCancel={() => setUserResetKey((prev) => prev + 1)}
                />
              </div>
            )}

            {activeTab === 'onboard_academy' && canOnboardAcademy && (
              <div className="space-y-4">
                <div className="max-w-2xl mx-auto flex items-start gap-3">
                  <div className="w-10 h-10 rounded-2xl theme-bg-app flex items-center justify-center shrink-0">
                    <BuildingOfficeIcon className="w-5 h-5 theme-accent" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold theme-text-primary tracking-tight">
                      {t('onboardAcademyHeading', 'Onboard New Academy')}
                    </h2>
                    <p className="text-xs theme-text-secondary mt-0.5">
                      {t(
                        'onboardAcademySubheading',
                        'Configure a new institution, campus limits, portal slug, and primary administrator'
                      )}
                    </p>
                  </div>
                </div>

                <InstitutionOnboardingForm
                  key={`onboarding-academy-${academyResetKey}`}
                  isEmbedded={true}
                  onSuccess={() => {
                    refreshInstitutions();
                  }}
                  onCancel={() => setAcademyResetKey((prev) => prev + 1)}
                />
              </div>
            )}
          </div>
        </>
      ) : (
        <EmptyState
          variant="flat"
          size="lg"
          icon={ShieldCheckIcon}
          iconVariant="accent"
          title={t('noTabsTitle', 'Onboarding Tabs Disabled')}
          description={t(
            'noTabsDescription',
            'Both Add User and Onboard Academy tabs are currently disabled in Feature & Module Control.'
          )}
          className="theme-bg-surface rounded-3xl shadow-xs border-0"
        />
      )}
    </PageContainer>
  );
};

export default OnboardingHubView;
