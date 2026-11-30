import React from 'react';
import { CopyIcon, ExternalLinkIcon, GlobeIcon } from '@/components/ui/Icons';
import CustomButton from '@/components/ui/CustomButton';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/i18n';
import {
  getPublicAdmissionUrl,
  getPublicPortalUrl,
  getPublicStaffApplyUrl,
} from '@/utils/tenantUrlUtils';
import type { AcademyProfileFormData } from '../types';

export interface AcademyPublicPortalsCardProps {
  formData: AcademyProfileFormData;
}

export const AcademyPublicPortalsCard: React.FC<AcademyPublicPortalsCardProps> = ({
  formData,
}) => {
  const { showToast } = useToast();
  const { t } = useTranslation('academyProfile');

  const portals = [
    {
      id: 'admission',
      title: t('onlineAdmissionLinkTitle', 'Online Admission Link'),
      scope: t('onlineAdmissionScopeBadge', 'Public'),
      url: getPublicAdmissionUrl(formData),
      copiedMessage: t('admissionLinkCopied', 'Public admission link copied!'),
    },
    {
      id: 'staff-apply',
      title: t('staffApplicationLinkTitle', 'Staff Application Link'),
      scope: t('staffApplicationScopeBadge', 'Staff / Faculty'),
      url: getPublicStaffApplyUrl(formData),
      copiedMessage: t('staffLinkCopied', 'Staff application link copied!'),
    },
    {
      id: 'public-portal',
      title: t('academyPortalLinkTitle', 'Academy Public Portal'),
      scope: t('academyPortalScopeBadge', 'Landing'),
      url: getPublicPortalUrl(formData),
      copiedMessage: t('portalLinkCopied', 'Academy portal link copied!'),
    },
  ];

  return (
    <section className="@container theme-bg-surface rounded-3xl p-5 @[640px]:p-6 shadow-xs border-0 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl theme-bg-app flex items-center justify-center shrink-0">
            <GlobeIcon className="w-5 h-5 theme-accent" />
          </div>
          <div>
            <h3 className="text-base font-bold theme-text-primary tracking-tight">
              {t('publicPortalsTitle', 'Public Academy Links & Portals')}
            </h3>
            <p className="text-xs theme-text-secondary mt-0.5">
              {t(
                'publicPortalsSubtitle',
                'Tenant-isolated public links for online admission, staff onboarding, and academy portal'
              )}
            </p>
          </div>
        </div>
        <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-[var(--accent-main)]/12 text-[var(--accent-main)]">
          {t('canonicalUrlBadge', 'Canonical URL Engine')}
        </span>
      </div>

      <div className="grid grid-cols-1 @[720px]:grid-cols-3 gap-4">
        {portals.map((portal) => (
          <div
            key={portal.id}
            className="p-4 rounded-2xl theme-bg-app border-0 flex flex-col justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold theme-text-primary">{portal.title}</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold theme-bg-surface theme-text-secondary">
                  {portal.scope}
                </span>
              </div>
              <p className="text-[11px] font-mono theme-accent break-all select-all">
                {portal.url}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <CustomButton
                variant="surface"
                size="xs"
                icon={CopyIcon}
                fullWidth
                onClick={() => {
                  navigator.clipboard.writeText(portal.url);
                  showToast(portal.copiedMessage, 'success');
                }}
              >
                {t('copyLink', 'Copy Link')}
              </CustomButton>
              <a
                href={portal.url}
                target="_blank"
                rel="noreferrer"
                title={t('openInNewTab', 'Open in new tab')}
                className="p-2 rounded-xl theme-bg-surface hover:theme-bg-elevated/50 theme-text-secondary hover:theme-text-primary flex items-center justify-center transition shadow-xs border-0 shrink-0"
              >
                <ExternalLinkIcon className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};

export default AcademyPublicPortalsCard;
