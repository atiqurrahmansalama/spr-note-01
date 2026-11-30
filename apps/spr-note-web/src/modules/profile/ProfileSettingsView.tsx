import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useFeatureControl } from '../../context/FeatureControlContext';
import { useTenant } from '../../context/TenantContext';
import { useTranslation } from '../../i18n';
import { useRightSidebar, useDrawerRegistration } from '../../context/RightSidebarContext';
import {
  PasskeyIcon,
  SmartphoneIcon,
  ShieldCheckIcon,
  DownloadIcon,
  LogOutIcon,
  LockIcon,
  UserCheckIcon,
  UserIcon,
  MailIcon,
  BuildingOfficeIcon,
} from '../../components/ui/Icons';
import { ConfirmModal } from '../../components/ui/Modal';
import RouteLoadingFallback from '../../components/ui/RouteLoadingFallback';
import SettingsMenuList, { type SettingsMenuGroup } from '../../components/common/SettingsMenuList';

import { useProfileSettings } from './hooks/useProfileSettings';
import {
  ProfileHeroCard,
  ProfileSecurityScoreCard,
} from './components';

import {
  EditProfileDrawer,
  ChangePasswordDrawer,
  ActiveSessionsDrawer,
  SecurityLogsDrawer,
  AccountSwitcherDrawer,
  QRSyncDrawer,
  Setup2FADrawer,
  PasskeysDrawer,
  ChangeEmailDrawer,
  SwitchAcademyDrawer,
} from './drawers';

import './locales';

export const ProfileSettingsView: React.FC = () => {
  const navigate = useNavigate();
  const { t, formatNumber } = useTranslation('profile');
  const { isSectionEnabled } = useFeatureControl();
  const { currentInstitution, activeTenantId, hasMultipleInstitutions } = useTenant();
  const { openDrawer, closeDrawer, isRightSidebarOpen, rightSidebarConfig } = useRightSidebar();
  const activeDrawerKey = isRightSidebarOpen ? rightSidebarConfig?.drawerKey : null;

  const {
    user,
    setUser,
    loading,
    is2FAEnabled,
    setIs2FAEnabled,
    passkeysCount,
    setPasskeysCount,
    savedAccountsCount,
    securityMetric,
    handleExportData,
    requestSignOut,
    confirmDialog,
    closeConfirmDialog,
  } = useProfileSettings();

  // ── Register Right Sidebar Drawers ── //

  useDrawerRegistration(
    'profile-edit',
    () => ({
      title: t('drawerEditProfileTitle', 'Edit Profile Information'),
      category: t('title', 'Profile & Account Settings'),
      size: 'md',
      content: (
        <EditProfileDrawer
          key={`drawer-profile-edit-${user?.id || 'me'}`}
          user={user}
          onProfileUpdated={(updated) => setUser(updated)}
          onClose={closeDrawer}
        />
      ),
    }),
    [user, setUser, closeDrawer, t]
  );

  const isPasswordUsable = user?.has_password !== false && user?.has_usable_password !== false;

  useDrawerRegistration(
    'profile-password',
    () => ({
      title: isPasswordUsable
        ? t('drawerPasswordTitle', 'Update Account Password')
        : t('drawerSetPasswordTitle', 'Set Account Password'),
      category: t('title', 'Profile & Account Settings'),
      size: 'sm',
      content: (
        <ChangePasswordDrawer
          key={`drawer-profile-password-${isPasswordUsable ? 'change' : 'set'}`}
          hasPassword={isPasswordUsable}
          hasGoogleLinked={Boolean(user?.has_google_linked || user?.google_sub_id)}
          onPasswordSet={() => {
            setUser((prev: any) => ({ ...prev, has_password: true, has_usable_password: true }));
          }}
          onClose={closeDrawer}
        />
      ),
    }),
    [user, setUser, isPasswordUsable, closeDrawer, t]
  );

  useDrawerRegistration(
    'profile-sessions',
    () => ({
      title: t('drawerSessionsTitle', 'Active Sessions & Devices'),
      category: t('title', 'Profile & Account Settings'),
      size: 'lg',
      content: (
        <ActiveSessionsDrawer
          key="drawer-profile-sessions"
          initialTab="sessions"
          onClose={closeDrawer}
        />
      ),
    }),
    [closeDrawer, t]
  );

  useDrawerRegistration(
    'profile-logs',
    () => ({
      title: t('securityDevicesHubTitle', 'Security Activity & Devices'),
      category: t('title', 'Profile & Account Settings'),
      size: 'lg',
      content: (
        <ActiveSessionsDrawer
          key="drawer-profile-logs"
          initialTab="logs"
          onClose={closeDrawer}
        />
      ),
    }),
    [closeDrawer, t]
  );

  useDrawerRegistration(
    'profile-accounts',
    () => ({
      title: t('drawerAccountsTitle', 'Account Switcher'),
      category: t('title', 'Profile & Account Settings'),
      size: 'sm',
      content: (
        <AccountSwitcherDrawer
          key="drawer-profile-accounts"
          onClose={closeDrawer}
        />
      ),
    }),
    [closeDrawer, t]
  );

  useDrawerRegistration(
    'profile-qr',
    () => ({
      title: t('drawerQrTitle', 'Cross-Device QR Sign-In'),
      category: t('title', 'Profile & Account Settings'),
      size: 'sm',
      content: (
        <QRSyncDrawer
          key="drawer-profile-qr"
          onClose={closeDrawer}
        />
      ),
    }),
    [closeDrawer, t]
  );

  useDrawerRegistration(
    'profile-2fa',
    () => ({
      title: t('drawer2FaTitle', 'Two-Factor Authentication Setup'),
      category: t('title', 'Profile & Account Settings'),
      size: 'md',
      content: (
        <Setup2FADrawer
          key={`drawer-profile-2fa-${is2FAEnabled}`}
          is2FAEnabled={is2FAEnabled}
          onStatusChanged={(enabled) => setIs2FAEnabled(enabled)}
          onClose={closeDrawer}
        />
      ),
    }),
    [is2FAEnabled, setIs2FAEnabled, closeDrawer, t]
  );

  useDrawerRegistration(
    'profile-passkeys',
    () => ({
      title: t('drawerPasskeysTitle', 'Manage Passkeys & Biometrics'),
      category: t('title', 'Profile & Account Settings'),
      size: 'md',
      content: (
        <PasskeysDrawer
          key="drawer-profile-passkeys"
          onPasskeysUpdated={(count) => setPasskeysCount(count)}
          onClose={closeDrawer}
        />
      ),
    }),
    [setPasskeysCount, closeDrawer, t]
  );

  useDrawerRegistration(
    'profile-change-email',
    () => ({
      title: user?.email && !user?.is_email_verified
        ? t('verifyEmailTitle', 'Verify Email Address')
        : t('changeEmailTitle', 'Change Email Address'),
      category: t('title', 'Profile & Account Settings'),
      size: 'md',
      content: (
        <ChangeEmailDrawer
          key={`drawer-profile-email-${user?.email}-${user?.is_email_verified}`}
          initialMode={user?.email && !user?.is_email_verified ? 'verify' : 'change'}
          onClose={closeDrawer}
        />
      ),
    }),
    [user?.email, user?.is_email_verified, closeDrawer, t]
  );

  useDrawerRegistration(
    'profile-academy-switch',
    () => ({
      title: t('drawerSwitchAcademyTitle', 'Switch Academic Workspace'),
      category: t('title', 'Profile & Account Settings'),
      size: 'md',
      content: (
        <SwitchAcademyDrawer
          key={`drawer-profile-academy-switch-${activeTenantId}`}
          onClose={closeDrawer}
        />
      ),
    }),
    [activeTenantId, closeDrawer, t]
  );

  const profileMenuGroups = useMemo<SettingsMenuGroup[]>(() => {
    const accessSecurityItems = [
      {
        id: 'profile-my-academic',
        icon: UserIcon,
        title: t('myProfileTitle', 'My Profile'),
        subtitle: t('myAcademicProfileSubtitle', 'View your complete academic, roster, attendance, and institution records'),
        onClick: () => navigate('/my-profile'),
      },
      ...(hasMultipleInstitutions
        ? [
            {
              id: 'profile-academy-switch',
              icon: BuildingOfficeIcon,
              title: t('switchAcademyTitle', 'Switch Academic Institution'),
              subtitle: currentInstitution?.name
                ? `${currentInstitution.name} • ${t('switchAcademySubtitle', 'Change your active academic workspace')}`
                : t('switchAcademySubtitle', 'Change your active academic workspace'),
              onClick: () => openDrawer('profile-academy-switch'),
            },
          ]
        : []),
      {
        id: 'profile-accounts',
        icon: UserCheckIcon,
        title: t('accountSwitcherTitle', 'Switch or Add Account'),
        subtitle: t('accountSwitcherSubtitle', 'Manage saved accounts and active session switches'),
        onClick: () => openDrawer('profile-accounts'),
      },
      {
        id: 'profile-qr',
        icon: SmartphoneIcon,
        title: t('qrSyncTitle', 'Scan QR to Login Elsewhere'),
        subtitle: t('qrSyncSubtitle', 'Instantly authorize login on another workstation or mobile device'),
        onClick: () => openDrawer('profile-qr'),
      },
      {
        id: 'profile-change-email',
        icon: MailIcon,
        title: t('changeEmailTitle', 'Change Email Address'),
        subtitle: user?.email
          ? `${user.email} • ${user.is_email_verified ? t('statusVerified', 'Verified') : t('statusUnverified', 'Unverified')}`
          : t('changeEmailSubtitle', 'Update and securely verify your account email address'),
        badge: user?.email && !user?.is_email_verified ? t('statusUnverified', 'Unverified') : undefined,
        badgeVariant: (user?.email && !user?.is_email_verified ? 'warning' : undefined) as any,
        onClick: () => openDrawer('profile-change-email'),
      },
    ];

    const securityManagementItems = isSectionEnabled('settings_security')
      ? [
          {
            id: 'profile-password',
            icon: LockIcon,
            title: isPasswordUsable
              ? t('changePasswordTitle', 'Change Password')
              : t('saveSetPasswordLabel', 'Set Password'),
            subtitle: isPasswordUsable
              ? t('changePasswordSubtitle', 'Update your account login password credentials')
              : t('drawerSetPasswordSubtitle', 'Choose a strong password to enable password sign-in alongside Google.'),
            badge: !isPasswordUsable ? t('notSetBadge', 'Not Set') : undefined,
            badgeVariant: (!isPasswordUsable ? 'warning' : undefined) as any,
            onClick: () => openDrawer('profile-password'),
          },
          {
            id: 'profile-2fa',
            icon: ShieldCheckIcon,
            title: t('twoFactorTitle', 'Two-Factor Authentication (2FA)'),
            subtitle: t('twoFactorSubtitle', 'Safeguard sign-ins with TOTP Authenticator apps'),
            onClick: () => openDrawer('profile-2fa'),
          },
          {
            id: 'profile-passkeys',
            icon: PasskeyIcon,
            title: t('passkeysTitle', 'Passkeys & Biometrics'),
            subtitle: t('passkeysSubtitle', 'Passwordless authentication using Touch ID, Face ID, or Windows Hello'),
            onClick: () => openDrawer('profile-passkeys'),
          },
          {
            id: 'profile-sessions',
            icon: SmartphoneIcon,
            title: t('activeDevicesAndLogsTitle', 'Active Devices & Security Logs'),
            subtitle: t('activeDevicesAndLogsSubtitle', 'Review connected sessions, authorized devices, and security audit logs'),
            isActive: activeDrawerKey === 'profile-sessions' || activeDrawerKey === 'profile-logs',
            onClick: () => openDrawer('profile-sessions'),
          },
          ...(isSectionEnabled('settings_backup')
            ? [
                {
                  id: 'profile-export-data',
                  icon: DownloadIcon,
                  title: t('exportDataTitle', 'Export Personal Account Data'),
                  subtitle: t('exportDataSubtitle', 'Download a full JSON archive of your personal profile and preferences'),
                  onClick: handleExportData,
                },
              ]
            : []),
        ]
      : [];

    const dangerZoneItems = [
      {
        id: 'profile-signout',
        icon: LogOutIcon,
        title: t('signOutTitle', 'Sign Out of Account'),
        subtitle: t('signOutSubtitle', 'Safely terminate current session on this device'),
        isDanger: true,
        onClick: requestSignOut,
      },
    ];

    return [
      {
        id: 'access-security',
        title: t('groupAccessSecurity', 'Account Access & Security'),
        items: accessSecurityItems,
      },
      ...(securityManagementItems.length > 0
        ? [
            {
              id: 'security-management',
              title: t('groupSecurityManagement', 'Security & Device Management'),
              items: securityManagementItems,
            },
          ]
        : []),
      {
        id: 'danger-zone',
        title: t('groupDangerZone', 'Danger Zone & System Actions'),
        items: dangerZoneItems,
      },
    ];
  }, [
    hasMultipleInstitutions,
    currentInstitution?.name,
    user?.email,
    user?.is_email_verified,
    isPasswordUsable,
    isSectionEnabled,
    activeDrawerKey,
    openDrawer,
    navigate,
    handleExportData,
    requestSignOut,
    t,
  ]);

  if (loading) {
    return (
      <RouteLoadingFallback
        title={t('loadingProfileTitle', 'Loading Profile Settings...')}
        subtitle={t('loadingProfileSubtitle', 'Please wait while account settings are being loaded')}
      />
    );
  }

  return (
    <div className="@container w-full max-w-6xl mx-auto px-4 sm:px-6 pt-2 sm:pt-4 font-sans theme-text-primary animate-fade-in select-none h-full flex flex-col min-h-0 overflow-hidden">
      {/* Main Responsive Layout: Automatically stacks to 1 column with side-by-side hero/scorecard when drawer is open (< 960px) */}
      <div className="grid grid-cols-1 @[960px]:grid-cols-12 gap-6 @[960px]:gap-8 items-stretch flex-1 min-h-0 overflow-y-auto @[960px]:overflow-hidden no-scrollbar">
        {/* Left Column: Hero Card & Security Scorecard (Independent Scroll on Desktop @[960px]) */}
        <div className="@[960px]:col-span-5 @[1140px]:col-span-4 space-y-6 @[960px]:h-full @[960px]:overflow-y-auto no-scrollbar pb-6 shrink-0">
          <div className="grid grid-cols-1 @[540px]:grid-cols-2 @[960px]:grid-cols-1 gap-4 @[960px]:gap-6">
            <ProfileHeroCard
              user={user}
              onEditProfile={() => openDrawer('profile-edit')}
              onChangeAvatar={() => openDrawer('profile-edit')}
              onVerifyEmail={() => openDrawer('profile-change-email')}
            />

            <ProfileSecurityScoreCard
              metric={securityMetric}
              onOpenCheckDrawer={(drawerKey) => openDrawer(drawerKey)}
            />
          </div>
        </div>

        {/* Right Column: Shared Settings Menu List (Identical design to Institution Settings) */}
        <div className="@[960px]:col-span-7 @[1140px]:col-span-8 @[960px]:h-full @[960px]:overflow-y-auto no-scrollbar pb-12 flex-1">
          <SettingsMenuList
            groups={profileMenuGroups}
            activeItemId={activeDrawerKey}
            showSubtitles={false}
          />
        </div>
      </div>

      {/* Central Reusable Confirmation Modal: Kept strictly for critical confirmation actions */}
      <ConfirmModal
        isOpen={confirmDialog.isOpen}
        onClose={closeConfirmDialog}
        onConfirm={confirmDialog.onConfirm}
        title={confirmDialog.title}
        message={confirmDialog.description}
        confirmText={confirmDialog.confirmText}
        confirmVariant={confirmDialog.confirmVariant}
      />
    </div>
  );
};

export default ProfileSettingsView;
