import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGoogleLogin, type TokenResponse } from '@react-oauth/google';
import { useToast } from '../../../context/ToastContext';
import { useAuth } from '../../../context/AuthContext';
import { multiAccount, auth as authStore, resolveAccountKey } from '../../../utils/localStore';
import { extractRoleName } from '../../../utils/roleUtils';
import { fetchWithAuth } from '../../../utils/authService';
import {
  CheckIcon,
  TrashIcon,
  PlusIcon,
  UserCheckIcon,
  GoogleIcon,
  ShieldCheckIcon,
  SettingsIcon,
  ArrowLeftIcon,
  SpinnerIcon,
} from '../../../components/ui/Icons';
import { DrawerContainer, DrawerSection } from '../../../components/layout';
import EmptyState from '../../../components/ui/EmptyState';
import CustomButton from '../../../components/ui/CustomButton';
import { ConfirmModal } from '../../../components/ui/Modal';
import ActionMenu from '../../../components/ui/ActionMenu';
import { useTranslation } from '../../../i18n';
import type { UserProfile } from '../types';

interface AccountSwitcherDrawerProps {
  onClose: () => void;
}

export const AccountSwitcherDrawer: React.FC<AccountSwitcherDrawerProps> = ({ onClose }) => {
  const { showToast } = useToast();
  const { saveTokens, setUser: setAuthUser } = useAuth();
  const { t } = useTranslation('profile');
  const navigate = useNavigate();

  const [accounts, setAccounts] = useState<any[]>([]);
  const [activeUser, setActiveUser] = useState<UserProfile | null>(null);
  const [isManaging, setIsManaging] = useState<boolean>(false);
  const [switchingKey, setSwitchingKey] = useState<string | null>(null);
  const [accountToRemove, setAccountToRemove] = useState<any | null>(null);
  const [showClearOthersConfirm, setShowClearOthersConfirm] = useState<boolean>(false);

  const loadAccounts = useCallback(() => {
    const current = authStore.getUser();
    setActiveUser(current);

    let saved = multiAccount.getAccounts() || [];

    if (current && !current.is_demo_readonly) {
      const activeId = resolveAccountKey(current);
      const exists = saved.some((a: any) => resolveAccountKey(a.user) === activeId);

      if (!exists) {
        const currentToken = authStore.getAccessToken();
        const currentRefresh = authStore.getRefreshToken();
        saved = multiAccount.saveAccount({
          user: current,
          access: currentToken,
          refresh: currentRefresh,
          isSignedOut: false,
        });
      }
    }

    setAccounts(saved);
  }, []);

  useEffect(() => {
    loadAccounts();
    fetchWithAuth('/api/v1/auth/device-accounts/')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.accounts && Array.isArray(data.accounts)) {
          const updated = multiAccount.syncDeviceAccounts(data.accounts);
          setAccounts(updated);
        }
      })
      .catch(() => {});

    window.addEventListener('spr_saved_accounts_updated', loadAccounts);
    window.addEventListener('spr_auth_updated', loadAccounts);
    return () => {
      window.removeEventListener('spr_saved_accounts_updated', loadAccounts);
      window.removeEventListener('spr_auth_updated', loadAccounts);
    };
  }, [loadAccounts]);

  const activeId = resolveAccountKey(activeUser);

  const handleSwitch = async (account: any) => {
    if (isManaging) return;
    const accUser = account.user || {};
    const targetId = resolveAccountKey(accUser);

    if (targetId && targetId === activeId) {
      onClose();
      return;
    }

    // 1. Instant local token switch if valid cached token exists
    if (account.access && !account.isSignedOut) {
      const success = multiAccount.switchAccount(targetId);
      if (success) {
        showToast(
          t('accountSwitchedSuccess', `Switched account to ${accUser.name || targetId}`),
          'success'
        );
        window.dispatchEvent(new CustomEvent('spr_auth_updated'));
        onClose();
        window.location.reload();
        return;
      }
    }

    // 2. Passwordless trusted-device Quick-Switch within 7-day grace window
    if (accUser.id) {
      setSwitchingKey(targetId);
      try {
        const res = await fetchWithAuth('/api/v1/auth/device-switch/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ user_id: accUser.id }),
        });

        if (res.ok) {
          const data = await res.json();
          if (data?.access && data?.user) {
            if (typeof saveTokens === 'function') {
              saveTokens(data);
            } else {
              authStore.saveAccessToken(data.access);
              if (data.refresh) authStore.saveRefreshToken(data.refresh);
              authStore.saveUser(data.user);
              multiAccount.saveAccount({
                user: data.user,
                access: data.access,
                refresh: data.refresh,
                isSignedOut: false,
              });
            }
            if (data.user.institution_id) {
              try {
                localStorage.setItem('active_tenant_id', String(data.user.institution_id));
                localStorage.setItem('spr_active_tenant_id', String(data.user.institution_id));
              } catch {}
            }
            showToast(
              t('accountSwitchedSuccess', `Switched account to ${data.user.name || targetId}`),
              'success'
            );
            onClose();
            window.location.reload();
            return;
          }
        }
      } catch {
        // Fallback to login prompt below only if quick-switch grace expired / failed
      } finally {
        setSwitchingKey(null);
      }
    }

    // 3. Grace period expired or re-authentication required
    const loginHint = accUser.phone_number || accUser.email || '';
    const currentPath = typeof window !== 'undefined' ? window.location.pathname : '/';
    showToast(
      t('accountSessionEndedPrompt', 'Verification required. Sign in to resume this account.'),
      'info'
    );
    onClose();
    navigate(
      `/login?action=add_account&username=${encodeURIComponent(loginHint)}&returnTo=${encodeURIComponent(currentPath)}`
    );
  };

  const handleRequestRemove = (e: React.MouseEvent, account: any) => {
    e.stopPropagation();
    setAccountToRemove(account);
  };

  const handleConfirmRemove = () => {
    if (!accountToRemove) return;
    const targetId = resolveAccountKey(accountToRemove.user);
    const updated = multiAccount.removeAccount(targetId);
    setAccounts(updated);
    if (accountToRemove.user?.id) {
      fetchWithAuth('/api/v1/auth/device-accounts/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: accountToRemove.user.id }),
      }).catch(() => {});
    }
    setAccountToRemove(null);
    showToast(t('accountRemoved', 'Account removed from saved list.'), 'info');
  };

  const handleClearOtherAccounts = () => {
    const others = accounts.filter((a) => resolveAccountKey(a.user) !== activeId);
    others.forEach((a) => {
      const k = resolveAccountKey(a.user);
      if (k) multiAccount.removeAccount(k);
      if (a.user?.id) {
        fetchWithAuth('/api/v1/auth/device-accounts/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ user_id: a.user.id }),
        }).catch(() => {});
      }
    });
    loadAccounts();
    setShowClearOthersConfirm(false);
    setIsManaging(false);
    showToast(t('otherAccountsCleared', 'Other accounts removed from this device.'), 'info');
  };

  const handleAddAccount = () => {
    onClose();
    const currentPath = typeof window !== 'undefined' ? window.location.pathname : '/';
    navigate(`/login?action=add_account&returnTo=${encodeURIComponent(currentPath)}`);
  };

  const [linkingGoogle, setLinkingGoogle] = useState(false);
  const [unlinkingGoogle, setUnlinkingGoogle] = useState(false);
  const [showUnlinkGoogleConfirm, setShowUnlinkGoogleConfirm] = useState(false);
  const [unlinkPassword, setUnlinkPassword] = useState('');

  const isGoogleLinked = Boolean(
    activeUser?.has_google_linked || activeUser?.google_sub_id || activeUser?.auth_provider === 'google'
  );

  const connectedSocials = useMemo(() => {
    if (!isGoogleLinked) return [];
    return [
      {
        id: 'google',
        label: activeUser?.email || t('googleAccountTitle', 'Google Workspace / Gmail'),
        icon: GoogleIcon,
      },
    ];
  }, [isGoogleLinked, activeUser?.email, t]);

  const isGoogleConfigured = Boolean((import.meta as any).env?.VITE_GOOGLE_CLIENT_ID);

  const startGoogleOAuthLink = useGoogleLogin({
    onSuccess: async (tokenResponse: TokenResponse) => {
      setLinkingGoogle(true);
      try {
        const res = await fetchWithAuth('/api/v1/auth/google/link/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            access_token: tokenResponse.access_token,
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          showToast(t('googleAccountLinkedSuccess', 'Google account linked successfully!'), 'success');
          if (activeUser) {
            const updatedUser: UserProfile = {
              ...activeUser,
              has_google_linked: true,
              google_sub_id: data.google_sub_id || 'linked',
              email: data.email ?? activeUser.email,
              is_email_verified: data.is_email_verified ?? activeUser.is_email_verified,
              avatar_url: data.avatar_url || activeUser.avatar_url,
            };
            setActiveUser(updatedUser);
            setAuthUser(updatedUser);
            authStore.saveUser(updatedUser);
            authStore.saveUserProfile(updatedUser);
          }
          window.dispatchEvent(new CustomEvent('spr_auth_updated'));
        } else {
          showToast(data.error || data.detail || t('googleLinkFailed', 'Failed to link Google account.'), 'error');
        }
      } catch {
        showToast(t('serverOffline', 'Server connection error.'), 'error');
      } finally {
        setLinkingGoogle(false);
      }
    },
    onError: (err) => {
      setLinkingGoogle(false);
      if ((err as any)?.error === 'popup_closed_by_user') return;
      showToast(err?.error_description || t('googleLinkFailed', 'Failed to verify Google account.'), 'error');
    },
  });

  const handleLinkGoogle = () => {
    if (!isGoogleConfigured) {
      showToast(
        t('googleOAuthUnavailableNotice', 'Google OAuth Client ID is not configured in this environment.'),
        'warning'
      );
      return;
    }
    startGoogleOAuthLink();
  };

  const handleUnlinkGoogle = async () => {
    if (!unlinkPassword.trim()) {
      showToast(t('passwordRequiredToDisconnect', 'Password is required to disconnect Google account.'), 'warning');
      return;
    }

    setUnlinkingGoogle(true);
    try {
      const res = await fetchWithAuth('/api/v1/auth/google/unlink/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: unlinkPassword }),
      });

      const data = await res.json();
      if (res.ok) {
        showToast(t('googleDisconnectedSuccess', 'Google account disconnected cleanly!'), 'info');
        if (activeUser) {
          const updatedUser: UserProfile = {
            ...activeUser,
            has_google_linked: false,
            google_sub_id: undefined,
            auth_provider: 'email',
          };
          setActiveUser(updatedUser);
          authStore.saveUser(updatedUser);
        }
        window.dispatchEvent(new CustomEvent('spr_auth_updated'));
        setShowUnlinkGoogleConfirm(false);
        setUnlinkPassword('');
      } else {
        showToast(data.error || 'Cannot disconnect Google account.', 'error');
      }
    } catch {
      showToast(t('serverOffline', 'Server connection error.'), 'error');
    } finally {
      setUnlinkingGoogle(false);
    }
  };

  const otherAccountsCount = accounts.filter((a) => resolveAccountKey(a.user) !== activeId).length;

  return (
    <DrawerContainer
      padding="none"
      spacing="normal"
      footer={
        isManaging ? (
          <div className="flex items-center justify-between gap-2 w-full">
            <CustomButton
              variant="sub"
              size="sm"
              icon={ArrowLeftIcon}
              onClick={() => setIsManaging(false)}
            >
              {t('doneManagingAccounts', 'Done')}
            </CustomButton>
            {otherAccountsCount > 0 && (
              <CustomButton
                variant="danger"
                size="sm"
                icon={TrashIcon}
                onClick={() => setShowClearOthersConfirm(true)}
              >
                {t('clearOtherAccounts', 'Clear Other Accounts')}
              </CustomButton>
            )}
          </div>
        ) : undefined
      }
    >
      <div className="@container space-y-6 pt-2 pb-6 px-1 text-left rtl:text-right">
        {/* Section 1: Saved Accounts / Switch or Manage Mode */}
        <DrawerSection
          title={
            isManaging
              ? t('manageYourAccounts', 'Manage Your Accounts')
              : t('savedAccounts', 'Saved Accounts')
          }
          subtitle={
            isManaging
              ? t('manageAccountsSubtitle', 'Remove saved accounts or review device login access.')
              : t('drawerAccountsSubtitle', 'Switch seamlessly between accounts used on this device.')
          }
          icon={isManaging ? SettingsIcon : UserCheckIcon}
          className="pt-0 first:pt-0"
        >
          <div className="space-y-2.5">
            {accounts.map((acc, idx) => {
              const accUser = acc.user || {};
              const targetId = resolveAccountKey(accUser);
              const isCurrent = Boolean(activeId && targetId && activeId === targetId);
              const isBusy = switchingKey === targetId;

              const name =
                accUser.name ||
                (accUser.first_name
                  ? `${accUser.first_name} ${accUser.last_name || ''}`.trim()
                  : null) ||
                accUser.phone_number ||
                accUser.email ||
                accUser.username ||
                'User Account';

              const rawRole = extractRoleName(accUser);

              return (
                <div
                  key={targetId || idx}
                  onClick={() => handleSwitch(acc)}
                  className={`p-3.5 rounded-2xl flex items-center justify-between gap-3 transition-all border-0 ${
                    isManaging ? 'cursor-default' : 'cursor-pointer'
                  } ${
                    isCurrent
                      ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25'
                      : 'theme-bg-app hover:theme-bg-elevated/40'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-10 h-10 rounded-full theme-bg-surface flex items-center justify-center shrink-0 overflow-hidden border-0 shadow-2xs">
                      {accUser.avatar_url ? (
                        <img
                          src={accUser.avatar_url}
                          alt={name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-sm font-bold theme-text-primary">
                          {name.charAt(0).toUpperCase()}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <span className="text-sm font-bold theme-text-primary leading-snug block truncate">
                        {name}
                      </span>
                      <p className="text-xs theme-text-secondary mt-0.5 truncate">
                        {[accUser.phone_number || accUser.email, rawRole].filter(Boolean).join(' • ')}
                      </p>
                    </div>
                  </div>

                  {/* Clean Indicator vs Management Actions */}
                  <div className="flex items-center shrink-0">
                    {isBusy ? (
                      <SpinnerIcon className="w-4 h-4 theme-accent" />
                    ) : isManaging ? (
                      isCurrent ? (
                        <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-[var(--accent-main)]/15 theme-accent">
                          {t('badgeActiveNow', 'Active')}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => handleRequestRemove(e, acc)}
                          className="px-2.5 py-1.5 rounded-xl theme-bg-surface hover:theme-bg-danger-soft theme-text-secondary hover:theme-danger text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer border-0"
                          title={t('removeSavedAccount', 'Remove Account')}
                        >
                          <TrashIcon className="w-3.5 h-3.5" />
                          <span>{t('remove', 'Remove')}</span>
                        </button>
                      )
                    ) : isCurrent ? (
                      <div className="w-5 h-5 rounded-full theme-bg-accent flex items-center justify-center theme-accent-text shrink-0 shadow-xs">
                        <CheckIcon className="w-3 h-3" />
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bottom Switcher Actions: Add Another Account + Manage Your Accounts */}
          {!isManaging && (
            <div className="grid grid-cols-1 @[420px]:grid-cols-2 gap-2.5 pt-2.5">
              <button
                type="button"
                onClick={handleAddAccount}
                className="p-3.5 rounded-2xl theme-bg-app hover:theme-bg-elevated/40 transition-all flex items-center justify-center gap-2 text-xs font-semibold theme-text-primary hover:theme-accent cursor-pointer group active:scale-[0.99] select-none border-0"
              >
                <div className="w-6 h-6 rounded-lg bg-[var(--accent-main)]/15 theme-accent flex items-center justify-center transition-transform group-hover:scale-105 shrink-0">
                  <PlusIcon className="w-3.5 h-3.5" />
                </div>
                <span className="truncate">{t('addAnotherAccount', 'Add Another Account')}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsManaging(true)}
                className="p-3.5 rounded-2xl theme-bg-app hover:theme-bg-elevated/40 transition-all flex items-center justify-center gap-2 text-xs font-semibold theme-text-secondary hover:theme-text-primary cursor-pointer active:scale-[0.99] select-none border-0"
              >
                <SettingsIcon className="w-4 h-4 theme-accent shrink-0" />
                <span className="truncate">{t('manageYourAccounts', 'Manage Your Accounts')}</span>
              </button>
            </div>
          )}
        </DrawerSection>

        {/* Section 2: Minimal 1-Line Connected Social List or Clean Empty State */}
        {!isManaging && (
          <DrawerSection
            title={t('socialAccountsSection', 'Connected Social Accounts')}
            icon={ShieldCheckIcon}
          >
            {connectedSocials.length === 0 ? (
              <div className="rounded-2xl theme-bg-app p-4 border-0">
                <EmptyState
                  variant="minimal"
                  size="sm"
                  icon={GoogleIcon}
                  title={t('noConnectedSocialTitle', 'No connected social accounts')}
                  action={{
                    label: linkingGoogle
                      ? t('loading', 'Connecting...')
                      : t('connectGoogle', 'Connect Google'),
                    onClick: handleLinkGoogle,
                    variant: 'sub',
                    disabled: linkingGoogle,
                  }}
                />
              </div>
            ) : (
              <div className="space-y-2">
                {connectedSocials.map((social) => {
                  const SocialIcon = social.icon;
                  return (
                    <div
                      key={social.id}
                      className="px-3.5 py-3 rounded-2xl theme-bg-app border-0 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-8 h-8 rounded-xl theme-bg-surface flex items-center justify-center shrink-0 border-0 shadow-2xs">
                          <SocialIcon className="w-4 h-4" />
                        </div>
                        <span className="text-xs @[420px]:text-sm font-semibold theme-text-primary truncate">
                          {social.label}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className="w-4 h-4 rounded-full theme-bg-accent theme-accent-text inline-flex items-center justify-center shrink-0"
                          title={t('badgeConnected', 'Connected')}
                        >
                          <CheckIcon className="w-2.5 h-2.5" />
                        </span>
                        <ActionMenu
                          items={[
                            {
                              label: t('disconnectGoogle', 'Disconnect Google Account'),
                              icon: TrashIcon,
                              variant: 'danger',
                              onClick: () => setShowUnlinkGoogleConfirm(true),
                            },
                          ]}
                          size="sm"
                          align="right"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </DrawerSection>
        )}
      </div>

      {/* Disconnect Google Confirmation Modal */}
      <ConfirmModal
        isOpen={showUnlinkGoogleConfirm}
        onClose={() => {
          setShowUnlinkGoogleConfirm(false);
          setUnlinkPassword('');
        }}
        onConfirm={handleUnlinkGoogle}
        title={t('confirmDisconnectGoogleTitle', 'Disconnect Google Account?')}
        message={t(
          'confirmDisconnectGoogleDesc',
          'Are you sure you want to disconnect this Google account? Enter your account password to confirm.'
        )}
        confirmText={t('disconnectGoogle', 'Disconnect')}
        confirmVariant="danger"
        confirmLoading={unlinkingGoogle}
        confirmDisabled={!unlinkPassword.trim() || unlinkingGoogle}
      >
        <div className="mt-4 pt-3 space-y-2 text-left rtl:text-right">
          <label className="block text-xs font-semibold theme-text-secondary">
            {t('accountPasswordLabel', 'Account Password')} <span className="theme-danger">*</span>
          </label>
          <input
            type="password"
            value={unlinkPassword}
            onChange={(e) => setUnlinkPassword(e.target.value)}
            placeholder={t('enterPasswordToConfirm', 'Enter your account password to confirm')}
            className="w-full px-3.5 py-2.5 rounded-xl border-0 theme-bg-app theme-text-primary text-sm focus:outline-none"
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter' && unlinkPassword.trim()) {
                e.preventDefault();
                handleUnlinkGoogle();
              }
            }}
          />
        </div>
      </ConfirmModal>

      {/* Confirm Remove Saved Account Modal */}
      <ConfirmModal
        isOpen={Boolean(accountToRemove)}
        onClose={() => setAccountToRemove(null)}
        onConfirm={handleConfirmRemove}
        title={t('confirmRemoveAccountTitle', 'Remove Saved Account?')}
        message={
          accountToRemove ? (
            <span>
              {t(
                'confirmRemoveAccountDesc',
                'Are you sure you want to remove this account from your saved accounts on this device?'
              )}
              <strong className="block mt-2 theme-text-primary">
                {accountToRemove.user?.name ||
                  (accountToRemove.user?.first_name
                    ? `${accountToRemove.user.first_name} ${accountToRemove.user.last_name || ''}`.trim()
                    : null) ||
                  accountToRemove.user?.email ||
                  accountToRemove.user?.phone_number ||
                  accountToRemove.user?.username ||
                  'Saved Account'}
              </strong>
            </span>
          ) : undefined
        }
        confirmText={t('removeSavedAccountConfirm', 'Remove Account')}
        cancelText={t('cancel', 'Cancel')}
        confirmVariant="danger"
        confirmIcon={TrashIcon}
      />

      {/* Confirm Clear Other Accounts Modal */}
      <ConfirmModal
        isOpen={showClearOthersConfirm}
        onClose={() => setShowClearOthersConfirm(false)}
        onConfirm={handleClearOtherAccounts}
        title={t('clearOtherAccountsTitle', 'Clear Other Accounts?')}
        message={t(
          'clearOtherAccountsDesc',
          'Remove all non-active accounts from this device switcher? Your current active session stays signed in.'
        )}
        confirmText={t('clearOtherAccounts', 'Clear Other Accounts')}
        cancelText={t('cancel', 'Cancel')}
        confirmVariant="danger"
        confirmIcon={TrashIcon}
      />
    </DrawerContainer>
  );
};

export default AccountSwitcherDrawer;
