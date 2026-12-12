import React, { useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageContainer } from '@/components/layout';
import PageHeader from '@/components/ui/PageHeader';
import TabSwitcher from '@/components/ui/TabSwitcher';
import CustomButton from '@/components/ui/CustomButton';
import EmptyState from '@/components/ui/EmptyState';
import { KeyIcon, PlusIcon, QrCodeIcon, ShieldCheckIcon, UsersIcon } from '@/components/ui/Icons';
import { useFeatureControl } from '@/context/FeatureControlContext';
import { useRightSidebar } from '@/context/RightSidebarContext';
import { useTranslation } from '@/i18n';
import { UserManagementView } from '@/modules/admin/user-management';
import { RoleManagementView } from '@/modules/admin/role-management';
import './locales';

export type AccessUsersTab = 'users' | 'invites' | 'roles';

export interface AccessUsersHubViewProps {
  defaultTab?: AccessUsersTab;
}

/**
 * AccessUsersHubView
 * ==================
 * App Management Hub 1: Unified console for Users Directory, Role Invites, and Roles & Permissions.
 */
export const AccessUsersHubView: React.FC<AccessUsersHubViewProps> = ({
  defaultTab = 'users',
}) => {
  const { t } = useTranslation('appManagementHub');
  const { isSectionEnabled } = useFeatureControl();
  const { openDrawer } = useRightSidebar();
  const [searchParams, setSearchParams] = useSearchParams();

  const canManageUsers = isSectionEnabled('app_user_management');
  const canManageRoles = isSectionEnabled('app_role_management');

  const tabs = useMemo(
    () => [
      ...(canManageUsers
        ? [
            {
              id: 'users',
              label: t('accessUsers.tabUsers', 'Users Directory'),
              icon: UsersIcon,
            },
            {
              id: 'invites',
              label: t('accessUsers.tabInvites', 'Role Invites'),
              icon: QrCodeIcon,
            },
          ]
        : []),
      ...(canManageRoles
        ? [
            {
              id: 'roles',
              label: t('accessUsers.tabRoles', 'Roles & Permissions'),
              icon: KeyIcon,
            },
          ]
        : []),
    ],
    [canManageUsers, canManageRoles, t]
  );

  const paramTab = searchParams.get('tab') as AccessUsersTab | null;
  const resolvedDefault = useMemo(() => {
    if (paramTab && tabs.some((tab) => tab.id === paramTab)) return paramTab;
    if (tabs.some((tab) => tab.id === defaultTab)) return defaultTab;
    return (tabs[0]?.id as AccessUsersTab) || 'users';
  }, [paramTab, defaultTab, tabs]);

  const activeTab = resolvedDefault;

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

  const rightAction = useMemo(() => {
    if (activeTab === 'users') {
      return (
        <CustomButton
          type="button"
          variant="primary"
          size="sm"
          icon={PlusIcon}
          onClick={() => openDrawer('user', { mode: 'add' })}
        >
          {t('accessUsers.addUser', 'Add User')}
        </CustomButton>
      );
    }
    if (activeTab === 'invites') {
      return (
        <CustomButton
          type="button"
          variant="primary"
          size="sm"
          icon={PlusIcon}
          onClick={() => openDrawer('invite')}
        >
          {t('accessUsers.generateInvite', 'Generate Invite')}
        </CustomButton>
      );
    }
    if (activeTab === 'roles') {
      return (
        <CustomButton
          type="button"
          variant="primary"
          size="sm"
          icon={PlusIcon}
          onClick={() => openDrawer('role', { mode: 'add' })}
        >
          {t('accessUsers.createRole', 'Create Role')}
        </CustomButton>
      );
    }
    return null;
  }, [activeTab, openDrawer, t]);

  return (
    <PageContainer maxWidth="7xl" className="space-y-4">
      <PageHeader
        icon={UsersIcon}
        title={t('accessUsers.title', 'Access & Users')}
        subtitle={t(
          'accessUsers.subtitle',
          'Manage platform user accounts, invitation tokens, and institutional permission roles'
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
          <TabSwitcher
            tabs={tabs}
            activeTab={activeTab}
            onChange={handleTabChange}
            rightContent={rightAction}
          />

          {activeTab === 'users' && <UserManagementView embedded={true} forcedTab="users" />}
          {activeTab === 'invites' && <UserManagementView embedded={true} forcedTab="invites" />}
          {activeTab === 'roles' && <RoleManagementView embedded={true} />}
        </>
      )}
    </PageContainer>
  );
};

export default AccessUsersHubView;
