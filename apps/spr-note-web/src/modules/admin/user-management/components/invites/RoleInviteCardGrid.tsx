import React from 'react';
import DataCardGrid from '../../../../../components/ui/DataCardGrid';
import ActionMenu, { ActionMenuItem } from '../../../../../components/ui/ActionMenu';
import CustomCheckbox from '../../../../../components/ui/CustomCheckbox';
import {
  QrCodeIcon,
  CopyIcon,
  BanIcon,
  TrashIcon,
} from '../../../../../components/ui/Icons';
import { RoleInviteRecord } from '../../types';
import { useUserTranslation } from '../../hooks/useUserTranslation';

export interface RoleInviteCardGridProps {
  invites: RoleInviteRecord[];
  loading?: boolean;
  selectedIds?: string[];
  onSelectRow?: (id: string) => void;
  onViewQR: (invite: RoleInviteRecord) => void;
  onCopyLink: (token: string) => void;
  onRevoke: (id: string) => void;
  onDelete: (invite: RoleInviteRecord) => void;
  onResetFilters?: () => void;
  onOpenCreateDrawer?: () => void;
}

export const RoleInviteCardGrid: React.FC<RoleInviteCardGridProps> = ({
  invites,
  loading = false,
  selectedIds = [],
  onSelectRow,
  onViewQR,
  onCopyLink,
  onRevoke,
  onDelete,
  onResetFilters,
  onOpenCreateDrawer,
}) => {
  const { t, formatNumber, formatDate } = useUserTranslation();

  const getActionMenuItems = (invite: RoleInviteRecord): ActionMenuItem[] => {
    const isExpired = Boolean(invite.expires_at && new Date(invite.expires_at) < new Date());
    const isRevoked = !invite.is_active;

    const items: ActionMenuItem[] = [
      {
        label: t('invites.viewQR', 'View & Print QR'),
        icon: QrCodeIcon,
        onClick: () => onViewQR(invite),
      },
      {
        label: t('invites.copyLink', 'Copy Direct Link'),
        icon: CopyIcon,
        onClick: () => onCopyLink(invite.token),
      },
    ];

    if (!isRevoked && !isExpired) {
      items.push({
        label: t('invites.revokeInvite', 'Revoke Token'),
        icon: BanIcon,
        danger: true,
        onClick: () => onRevoke(invite.id),
      });
    }

    items.push({ divider: true });
    items.push({
      label: t('invites.deleteInvite', 'Delete Invite'),
      icon: TrashIcon,
      danger: true,
      onClick: () => onDelete(invite),
    });

    return items;
  };

  const renderCard = (invite: RoleInviteRecord) => {
    const isExpired = Boolean(invite.expires_at && new Date(invite.expires_at) < new Date());
    const isRevoked = !invite.is_active;
    const isActive = invite.is_active && !isExpired;
    const isSelected = selectedIds.includes(invite.id);

    return (
      <div
        className={`theme-bg-surface border-0 rounded-2xl p-4 @[480px]:p-5 shadow-xs transition-all space-y-4 hover:shadow-md text-left ${
          isSelected ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25' : ''
        }`}
      >
        {/* Top: Title & Action Menu */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <button
              type="button"
              onClick={() => onViewQR(invite)}
              className="font-bold theme-text-primary text-base truncate hover:theme-accent transition-colors block text-left cursor-pointer"
            >
              {invite.title}
            </button>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold theme-text-secondary">
                {invite.target_role_name}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {onSelectRow && (
              <CustomCheckbox checked={isSelected} onChange={() => onSelectRow(invite.id)} />
            )}
            <ActionMenu items={getActionMenuItems(invite)} align="right" />
          </div>
        </div>

        {/* Middle Stats */}
        <div className="grid grid-cols-2 gap-2 pt-2 text-xs font-mono">
          <div className="theme-bg-app p-2.5 rounded-xl border-0 space-y-0.5">
            <span className="text-[10px] theme-text-secondary block">
              {t('invites.usages', 'Usages')}
            </span>
            <span className="font-bold theme-text-primary block">
              {formatNumber(invite.used_count || 0)} / {invite.max_uses === 0 ? '∞' : formatNumber(invite.max_uses)}
            </span>
          </div>

          <div className="theme-bg-app p-2.5 rounded-xl border-0 space-y-0.5">
            <span className="text-[10px] theme-text-secondary block">
              {t('invites.expires', 'Expires')}
            </span>
            <span className="font-semibold theme-text-primary block truncate">
              {invite.expires_at ? formatDate(invite.expires_at) : t('invites.never', 'Never')}
            </span>
          </div>
        </div>

        {/* Bottom Actions & Status */}
        <div className="flex items-center justify-between pt-2 text-xs">
          <div>
            {isActive ? (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-emerald-500/10 text-emerald-500 dark:text-emerald-400 border-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>{t('invites.active', 'Active')}</span>
              </span>
            ) : isRevoked ? (
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-rose-500/10 text-rose-500 dark:text-rose-400 border-0">
                {t('invites.revoked', 'Revoked')}
              </span>
            ) : (
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-amber-500/10 text-amber-500 dark:text-amber-400 border-0">
                {t('invites.expired', 'Expired')}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onCopyLink(invite.token)}
              className="p-1.5 rounded-lg theme-bg-app hover:theme-bg-elevated theme-text-secondary hover:theme-text-primary border-0 transition-colors cursor-pointer"
              title={t('invites.copyLink', 'Copy Direct Link')}
            >
              <CopyIcon className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onViewQR(invite)}
              className="px-2.5 py-1 rounded-lg theme-bg-accent-soft theme-accent border-0 font-medium text-xs flex items-center gap-1 cursor-pointer hover:opacity-90"
            >
              <QrCodeIcon className="w-3.5 h-3.5" />
              <span>{t('invites.viewQR', 'QR')}</span>
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <DataCardGrid
      data={invites}
      renderCard={renderCard}
      isLoading={loading}
      loadingMessage="Loading user invites..."
      emptyIcon={QrCodeIcon}
      emptyTitle={t('invites.emptyTitle', 'No Invites Found')}
      emptySubMessage={t(
        'invites.emptyDefault',
        'Generate your first user invite token or QR code to onboard users seamlessly.'
      )}
    />
  );
};

export default RoleInviteCardGrid;
