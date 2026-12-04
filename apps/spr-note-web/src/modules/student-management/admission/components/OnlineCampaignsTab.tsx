import React from 'react';
import CustomButton from '@/components/ui/CustomButton';
import EmptyState from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { CopyIcon, PlusIcon, QrCodeIcon, TrashIcon } from '@/components/ui/Icons';
import { useStudentAdmissionTranslation } from '../locales';

export interface OnlineCampaignsTabProps {
  loadingTokens: boolean;
  tokens: any[];
  onOpenCreateDrawer: () => void;
  onSelectTokenForQR: (tokenItem: any) => void;
  onCopyLink: (tokenItem: any) => void;
  onToggleActive: (tokenItem: any) => void;
  onDeleteToken: (tokenItem: any) => void;
}

export default function OnlineCampaignsTab({
  loadingTokens,
  tokens,
  onOpenCreateDrawer,
  onSelectTokenForQR,
  onCopyLink,
  onToggleActive,
  onDeleteToken,
}: OnlineCampaignsTabProps) {
  const { t, formatNumber } = useStudentAdmissionTranslation();

  if (loadingTokens) {
    return (
      <div className="p-12 rounded-3xl theme-bg-surface border-0 shadow-xs flex flex-col items-center justify-center gap-3 text-center">
        <div className="w-8 h-8 rounded-full border-2 border-t-transparent theme-accent animate-spin" />
        <p className="text-xs theme-text-secondary font-medium">
          {t('host.loadingCampaigns', 'Loading admission campaigns...')}
        </p>
      </div>
    );
  }

  if (!tokens || tokens.length === 0) {
    return (
      <EmptyState
        icon={QrCodeIcon}
        iconVariant="accent"
        title={t('host.noCampaignsTitle', 'No Admission QR Links Generated')}
        description={t(
          'host.noCampaignsDesc',
          'Create shareable online admission links and downloadable QR codes for applicants and guardians.'
        )}
        action={{
          label: t('host.generateFirstQrBtn', 'Generate First Admission QR Link'),
          icon: PlusIcon,
          onClick: onOpenCreateDrawer,
          variant: 'primary',
        }}
        variant="card"
        className="border-0 rounded-3xl"
      />
    );
  }

  return (
    <div className="@container animate-fade-in">
      <div className="grid grid-cols-1 @[560px]:grid-cols-2 @[880px]:grid-cols-3 gap-5">
        {tokens.map((tokenItem) => (
          <div
            key={tokenItem.id}
            className="p-5 sm:p-6 rounded-3xl theme-bg-surface border-0 shadow-xs flex flex-col justify-between space-y-4 hover:shadow-md transition"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-[var(--accent-main)]/15 theme-accent border-0">
                  {tokenItem.session_year}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border-0 ${
                    tokenItem.is_active
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {tokenItem.is_active
                    ? t('host.activeBadge', 'Active')
                    : t('host.pausedBadge', 'Paused')}
                </span>
              </div>

              <h4 className="text-sm font-black theme-text-primary tracking-tight">
                {tokenItem.title}
              </h4>
              <p className="text-xs theme-text-secondary mt-0.5">
                {t('admissionType.classLabel', 'Class')}:{' '}
                {tokenItem.target_class_name || t('host.openAllClasses', 'Open to All Classes')}
              </p>
            </div>

            <div className="p-3.5 rounded-2xl theme-bg-app border-0 grid grid-cols-2 gap-2 text-center">
              <div>
                <p className="text-[10px] theme-text-secondary uppercase font-bold">
                  {t('host.applicationsLabel', 'Applications')}
                </p>
                <p className="text-base font-black theme-accent">
                  {formatNumber(tokenItem.applied_count || 0)}
                </p>
              </div>
              <div>
                <p className="text-[10px] theme-text-secondary uppercase font-bold">
                  {t('host.capacityLabel', 'Capacity')}
                </p>
                <p className="text-base font-black theme-text-primary">
                  {tokenItem.max_applications > 0
                    ? formatNumber(tokenItem.max_applications)
                    : t('host.unlimitedLabel', 'Unlimited')}
                </p>
              </div>
            </div>

            <div className="p-2.5 rounded-xl theme-bg-app border-0 flex items-center justify-between text-xs font-mono theme-text-secondary">
              <span className="truncate mr-2">{tokenItem.token}</span>
              <IconButton
                icon={CopyIcon}
                size="xs"
                variant="ghost"
                onClick={() => onCopyLink(tokenItem)}
                title={t('successModal.copy', 'Copy')}
                ariaLabel="Copy Link"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <CustomButton
                type="button"
                size="xs"
                variant="primary"
                icon={QrCodeIcon}
                onClick={() => onSelectTokenForQR(tokenItem)}
              >
                {t('host.viewQrCard', 'View QR Card')}
              </CustomButton>

              <div className="flex items-center gap-1.5">
                <CustomButton
                  type="button"
                  size="xs"
                  variant="sub"
                  onClick={() => onToggleActive(tokenItem)}
                  className="flex-1"
                >
                  {tokenItem.is_active ? t('host.pause', 'Pause') : t('host.resume', 'Resume')}
                </CustomButton>
                <IconButton
                  icon={TrashIcon}
                  size="sm"
                  variant="danger-soft"
                  onClick={() => onDeleteToken(tokenItem)}
                  title="Delete Campaign"
                  ariaLabel="Delete Campaign"
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
