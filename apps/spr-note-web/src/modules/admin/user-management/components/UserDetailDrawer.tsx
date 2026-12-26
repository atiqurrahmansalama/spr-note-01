import React from 'react';
import { useUserTranslation } from '../hooks/useUserTranslation';
import {
  UserIcon,
  ShieldCheckIcon,
  KeyIcon,
  EditIcon,
  LogOutIcon,
} from '../../../../components/ui/Icons';
import CustomButton from '../../../../components/ui/CustomButton';
import { DrawerContainer, DrawerSection } from '../../../../components/layout';
import { UserRecord, UserRole } from '../types';
import { isUserOnline } from '../utils/presence';
import { resolveUserAuthProvider, getAuthProviderLabel } from '../utils/authProvider';

export interface UserDetailDrawerProps {
  user: UserRecord | null;
  roles: UserRole[];
  onEdit: (user: UserRecord) => void;
  onResetPassword: (user: UserRecord) => void;
  onViewSessions: (user: UserRecord) => void;
  onRevokeSessions: (user: UserRecord) => void;
  onManagePermissions?: (user: UserRecord) => void;
  onClose: () => void;
}

/**
 * Modern borderless, soft-surface User Profile & Security Drawer.
 */
export const UserDetailDrawer: React.FC<UserDetailDrawerProps> = ({
  user,
  roles,
  onEdit,
  onResetPassword,
  onViewSessions,
  onRevokeSessions,
  onManagePermissions,
}) => {
  const { t, formatDate } = useUserTranslation();

  if (!user) return null;

  const roleObj = user.role || roles.find((r) => r.code === user.user_type);
  const roleName = roleObj?.name || user.user_type || t('role', 'User');
  const displayName =
    `${user.first_name || ''} ${user.last_name || ''}`.trim() ||
    user.name ||
    user.email ||
    user.phone_number ||
    t('role', 'User');
  const initial = (
    user.first_name?.[0] ||
    user.name?.[0] ||
    user.email?.[0] ||
    'U'
  ).toUpperCase();
  const isOnline = isUserOnline(user);
  const isDeactivated = user.is_active === false || Boolean(user.is_deactivated);

  return (
    <DrawerContainer padding="none" spacing="normal">
      <div className="@container space-y-6 pt-2 text-start">
        {/* Identity Hero Card */}
        <div className="p-4 rounded-3xl theme-bg-app border-0 shadow-xs flex items-center gap-4">
          <div className="relative shrink-0">
            {user.avatar_url ? (
              <img
                src={user.avatar_url}
                alt={displayName}
                className="w-14 h-14 rounded-2xl object-cover border-0 shadow-xs"
              />
            ) : (
              <div className="w-14 h-14 rounded-2xl theme-bg-accent-soft border-0 theme-accent font-bold text-lg flex items-center justify-center shadow-xs">
                {initial}
              </div>
            )}
            {isOnline && (
              <span
                className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 ring-2 ring-[var(--bg-surface)]"
                title={t('onlineNow', 'Online Now')}
              />
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <h3 className="text-base font-bold theme-text-primary whitespace-normal break-words leading-snug">
              {displayName}
            </h3>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold theme-bg-accent-soft theme-accent border-0">
                {roleName}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${
                  isDeactivated ? 'text-rose-500' : 'text-emerald-500'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isDeactivated ? 'bg-rose-500' : 'bg-emerald-500'
                  }`}
                />
                <span>
                  {isDeactivated
                    ? t('statusInactive', 'Inactive')
                    : t('statusActive', 'Active')}
                </span>
              </span>
            </div>
          </div>
        </div>

        {/* Account Details */}
        <DrawerSection
          title={t('drawers.personalInfoSection', 'Contact & Identity')}
          icon={UserIcon}
          variant="streamlined"
        >
          <div className="grid grid-cols-1 @[440px]:grid-cols-2 gap-2.5 text-xs">
            <div className="p-3 rounded-2xl theme-bg-app border-0 space-y-0.5">
              <span className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary block">
                {t('fields.email', 'Email Address')}
              </span>
              <span className="font-mono theme-text-primary block break-all">
                {user.email || '—'}
              </span>
            </div>

            <div className="p-3 rounded-2xl theme-bg-app border-0 space-y-0.5">
              <span className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary block">
                {t('fields.phoneNumber', 'Phone Number')}
              </span>
              <span className="font-mono theme-accent block truncate">
                {user.phone_number || '—'}
              </span>
            </div>

            <div className="p-3 rounded-2xl theme-bg-app border-0 space-y-0.5">
              <span className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary block">
                {t('authProvider', 'Auth Provider')}
              </span>
              <span className="theme-text-primary font-medium block">
                {getAuthProviderLabel(resolveUserAuthProvider(user), t)}
              </span>
            </div>

            <div className="p-3 rounded-2xl theme-bg-app border-0 space-y-0.5">
              <span className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary block">
                {t('joinedDate', 'Joined Date')}
              </span>
              <span className="font-mono theme-text-primary block">
                {user.date_joined
                  ? formatDate(user.date_joined)
                  : user.formatted_created_at || '—'}
              </span>
            </div>

            <div className="p-3 rounded-2xl theme-bg-app border-0 space-y-0.5 @[440px]:col-span-2">
              <span className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary block">
                {t('accountScope', 'Academy')}
              </span>
              <span className="theme-text-primary font-medium block truncate">
                {user.institution_name || t('unassignedGeneral', 'General / No Academy')}
              </span>
            </div>
          </div>
        </DrawerSection>

        {/* Quick Actions */}
        <DrawerSection
          title={t('drawers.featureControlSection', 'Security & Access')}
          icon={ShieldCheckIcon}
          variant="streamlined"
        >
          <div className="grid grid-cols-2 gap-2.5">
            <CustomButton
              type="button"
              variant="sub"
              size="sm"
              icon={EditIcon}
              onClick={() => onEdit(user)}
              className="justify-center"
            >
              {t('editProfile', 'Edit Profile')}
            </CustomButton>

            <CustomButton
              type="button"
              variant="sub"
              size="sm"
              icon={KeyIcon}
              onClick={() => onResetPassword(user)}
              className="justify-center"
            >
              {t('resetPassword', 'Reset Password')}
            </CustomButton>

            <CustomButton
              type="button"
              variant="sub"
              size="sm"
              icon={ShieldCheckIcon}
              onClick={() => onViewSessions(user)}
              className="justify-center"
            >
              {t('viewSessions', 'Active Sessions')}
            </CustomButton>

            <CustomButton
              type="button"
              variant="sub"
              size="sm"
              icon={LogOutIcon}
              onClick={() => onRevokeSessions(user)}
              className="justify-center"
            >
              {t('revokeSessions', 'Revoke Sessions')}
            </CustomButton>
          </div>

          {onManagePermissions && (
            <CustomButton
              type="button"
              variant="primary"
              size="md"
              icon={ShieldCheckIcon}
              onClick={() => onManagePermissions(user)}
              className="w-full justify-center mt-1"
            >
              {t('permissionAndControl', 'Permission & Control')}
            </CustomButton>
          )}
        </DrawerSection>
      </div>
    </DrawerContainer>
  );
};

export default UserDetailDrawer;
