import React from 'react';
import {
  CheckIcon,
  AlertCircleIcon,
} from '../../../components/ui/Icons';
import { useTranslation } from '../../../i18n';
import { useTenant } from '../../../context/TenantContext';
import { extractRoleCode, extractRoleName } from '../../../utils/roleUtils';
import type { UserProfile } from '../types';

interface ProfileHeroCardProps {
  user: UserProfile | null;
  onVerifyEmail?: () => void;
}

export const ProfileHeroCard: React.FC<ProfileHeroCardProps> = ({
  user,
  onVerifyEmail,
}) => {
  const { t, localizeEntity, language } = useTranslation('profile');
  const { currentInstitution, activeTenantId, isMultiTenantAdmin } = useTenant();

  if (!user) return null;

  const localizedUserName = localizeEntity(
    user,
    ['name_i18n', 'full_name_i18n', 'first_name_i18n'],
    ''
  );
  const localizedStaffName = user.staff_profile
    ? localizeEntity(user.staff_profile, ['name_i18n', 'full_name_i18n'], '')
    : '';
  const combinedFirstLast =
    user.first_name || user.last_name
      ? `${user.first_name || ''} ${user.last_name || ''}`.trim()
      : '';
  const fullName =
    localizedUserName ||
    localizedStaffName ||
    combinedFirstLast ||
    user.name ||
    user.phone_number ||
    user.username ||
    t('userFallback', 'User Profile');

  const avatarInitial = fullName.charAt(0).toUpperCase();

  // Resolve localized role/designation dynamically (Students & Guardians always resolve their portal role directly)
  const roleCode = extractRoleCode(user);
  const isNonStaffPortalRole = roleCode === 'STUDENT' || roleCode === 'GUARDIAN';
  const rawRole = isNonStaffPortalRole
    ? extractRoleName(user)
    : user.staff_profile?.designation || extractRoleName(user);
  const localizedDesignation =
    !isNonStaffPortalRole && user.staff_profile
      ? localizeEntity(user.staff_profile, ['designation_i18n'], '')
      : '';

  const formattedFallbackRole = rawRole
    .replace(/_/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');

  const roleKey = String(rawRole || roleCode || '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
  const roleName =
    localizedDesignation ||
    (roleKey ? t(`role_${roleKey}`, formattedFallbackRole) : '') ||
    (roleCode ? t(`role_${roleCode}`, formattedFallbackRole) : formattedFallbackRole);

  const isGlobalScope = activeTenantId === 'ALL' && isMultiTenantAdmin;
  const resolveInstitutionName = (inst: any): string => {
    if (!inst || typeof inst !== 'object') return '';
    const localized = localizeEntity(
      inst,
      ['name_i18n', 'name', 'name_en'],
      language === 'bn' ? inst.bangla_name || inst.name_bn || '' : ''
    );
    if (localized) return localized;
    return (
      (language === 'bn' ? inst.bangla_name || inst.name_bn : '') ||
      inst.name_en ||
      inst.name ||
      ''
    );
  };
  const academyName = isGlobalScope
    ? t('allInstitutionsScope', 'All Academies (Global Scope)')
    : resolveInstitutionName(currentInstitution) ||
      resolveInstitutionName(user.institution_details) ||
      user.institution_name ||
      user.campus ||
      user.branch ||
      '';

  return (
    <div className="theme-bg-surface border-0 ring-0 rounded-3xl p-6 sm:p-7 text-center shadow-xs relative overflow-hidden select-none">
      {/* Background Accent Soft Glow */}
      <div className="absolute -top-16 left-1/2 -translate-x-1/2 w-64 h-32 theme-bg-accent-soft opacity-60 rounded-full blur-3xl pointer-events-none" />

      {/* Avatar Centering Container */}
      <div className="w-full flex justify-center items-center">
        <div className="w-20 h-20 sm:w-22 sm:h-22 rounded-full border-0 ring-0 shadow-xs overflow-hidden theme-bg-app flex items-center justify-center theme-text-primary">
          {user.avatar_url ? (
            <img src={user.avatar_url} alt={fullName} className="w-full h-full object-cover" />
          ) : (
            <span className="text-2xl sm:text-3xl font-bold theme-text-primary">{avatarInitial}</span>
          )}
        </div>
      </div>

      {/* User Info Stack */}
      <div className="mt-4 sm:mt-5 space-y-1.5">
        <h1 className="text-lg sm:text-xl font-bold theme-text-primary tracking-tight truncate">{fullName}</h1>

        {user.email && (
          <div className="flex items-center justify-center gap-1.5 flex-wrap">
            <span className="text-xs sm:text-[13px] theme-text-secondary truncate max-w-full">{user.email}</span>
            {user.is_email_verified ? (
              <span
                className="w-4 h-4 rounded-full theme-bg-accent text-white inline-flex items-center justify-center shadow-xs shrink-0"
                title={t('statusVerified', 'Verified')}
                aria-label={t('statusVerified', 'Verified')}
              >
                <CheckIcon className="w-2.5 h-2.5 stroke-[2.5]" />
              </span>
            ) : (
              <button
                type="button"
                onClick={onVerifyEmail}
                className="text-[10px] px-2.5 py-0.5 rounded-full font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border-0 hover:bg-amber-500/25 transition cursor-pointer inline-flex items-center gap-1 active:scale-95"
                title={t('verifyNow', 'Verify Now')}
              >
                <AlertCircleIcon className="w-2.5 h-2.5" />
                <span>{t('unverifiedAction', 'Unverified • Verify Now')}</span>
              </button>
            )}
          </div>
        )}

        {user.phone_number && !user.email && (
          <p className="text-xs sm:text-[13px] theme-text-secondary">{user.phone_number}</p>
        )}

        {/* Dynamic Role & Active Academy Badges */}
        <div className="pt-2.5 flex items-center justify-center gap-2 flex-wrap">
          {/* Role Badge */}
          <span className="theme-bg-accent-soft theme-accent border-0 text-xs px-3.5 py-1 rounded-full font-semibold inline-flex items-center gap-1.5 shadow-2xs">
            <span>{roleName}</span>
          </span>

          {/* Active Academy (Plain text without background, border, or icon) */}
          {academyName && (
            <span
              className="text-xs font-medium theme-text-secondary truncate max-w-[200px] sm:max-w-[260px]"
              title={`${t('activeAcademy', 'Active Academy')}: ${academyName}`}
            >
              {academyName}
            </span>
          )}
        </div>
      </div>

    </div>
  );
};

export default ProfileHeroCard;
