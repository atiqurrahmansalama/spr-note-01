import React from 'react';
import {
  CheckCircleIcon,
  CopyIcon,
  GlobeIcon,
  LockClosedIcon,
  PrintIcon,
  RefreshIcon,
} from '@/components/ui/Icons';
import CustomButton from '@/components/ui/CustomButton';
import { DrawerContainer } from '@/components/layout';
import { getPublicPortalUrl, getTenantLoginUrl } from '@/utils/tenantUrlUtils';
import type { InstitutionOnboardingFormData, InstitutionOnboardingResult } from '../types';

export interface OnboardingHandoverSlipProps {
  completedResult: InstitutionOnboardingResult;
  formData: InstitutionOnboardingFormData;
  isEmbedded?: boolean;
  onStartAnother: () => void;
  onCancel?: () => void;
  showToast: (message: string, variant?: 'success' | 'error' | 'warning' | 'info') => void;
  t: (key: string, defaultText: string, params?: Record<string, any>) => string;
}

export default function OnboardingHandoverSlip({
  completedResult,
  formData,
  isEmbedded = false,
  onStartAnother,
  onCancel,
  showToast,
  t,
}: OnboardingHandoverSlipProps) {
  const inst = completedResult.institution || {};
  const admin = completedResult.admin_user || {};
  const academyId = inst.id ? String(inst.id) : '';
  const academySlug = inst.slug || formData.slug;
  const loginUrl = getTenantLoginUrl(inst);
  const portalUrl = getPublicPortalUrl(inst);

  const handoverLinks = [
    {
      id: 'login',
      title: 'Admin Login Link',
      description: 'Share securely with the root academy administrator',
      icon: LockClosedIcon,
      url: loginUrl,
      copiedMsg: 'Admin login link copied!',
    },
    {
      id: 'portal',
      title: 'Public Academy Portal Link',
      description: 'Official public web portal for guardians and visitors',
      icon: GlobeIcon,
      url: portalUrl,
      copiedMsg: 'Public portal link copied!',
    },
  ];

  const copyHandoverKit = () => {
    const kit = [
      '=== OFFICIAL ACADEMY HANDOVER SLIP ===',
      `Academy: ${inst.name || formData.name}`,
      ...(academyId ? [`Academy ID: ${academyId}`] : []),
      `Portal Slug: ${academySlug}`,
      `Official Phone: ${formData.phone || '—'}`,
      `Admin Name: ${admin.name || formData.admin_name}`,
      `Admin Phone: ${admin.phone_number || formData.admin_phone}`,
      ...(admin.email || formData.admin_email
        ? [`Admin Email: ${admin.email || formData.admin_email}`]
        : []),
      `Admin Login Link: ${loginUrl}`,
      `Public Portal Link: ${portalUrl}`,
    ].join('\n');
    navigator.clipboard.writeText(kit);
    showToast(t('completed.kitCopied', 'Complete admin handover slip copied!'), 'success');
  };

  const printHandoverSlip = () => {
    const w = window.open('', '_blank', 'width=720,height=680');
    if (!w) {
      copyHandoverKit();
      return;
    }
    const logoMarkup = formData.logo_data
      ? `<img src="${formData.logo_data}" alt="Logo" style="width:52px;height:52px;object-fit:contain;border-radius:12px;" />`
      : '';
    w.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>Academy Handover Slip - ${inst.name || formData.name}</title>
          <style>
            body { font-family: system-ui, -apple-system, sans-serif; padding: 32px; color: #111827; }
            .slip { max-width: 620px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 18px; padding: 28px; }
            .header { display: flex; align-items: center; gap: 14px; border-bottom: 1px dashed #d1d5db; padding-bottom: 18px; margin-bottom: 18px; }
            .badge { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: #059669; }
            h1 { font-size: 20px; margin: 4px 0 0; }
            .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 18px; }
            .cell { background: #f9fafb; padding: 12px 14px; border-radius: 12px; }
            .label { font-size: 10px; text-transform: uppercase; letter-spacing: .05em; color: #6b7280; font-weight: 700; }
            .val { font-size: 13px; font-weight: 700; margin-top: 4px; word-break: break-word; }
            .mono { font-family: monospace; font-size: 12px; }
            .link-box { background: #f3f4f6; padding: 12px 14px; border-radius: 12px; margin-bottom: 10px; }
            .url { font-family: monospace; font-size: 11px; color: #2563eb; margin-top: 4px; word-break: break-all; }
            .foot { font-size: 11px; color: #6b7280; margin-top: 18px; text-align: center; }
          </style>
        </head>
        <body>
          <div class="slip">
            <div class="header">
              ${logoMarkup}
              <div>
                <div class="badge">Official Onboarding Handover Slip</div>
                <h1>${inst.name || formData.name}</h1>
              </div>
            </div>
            <div class="grid">
              ${academyId ? `<div class="cell" style="grid-column:span 2"><div class="label">Academy ID</div><div class="val mono">${academyId}</div></div>` : ''}
              <div class="cell"><div class="label">Portal Slug</div><div class="val mono">${academySlug}</div></div>
              <div class="cell"><div class="label">Official Phone</div><div class="val">${formData.phone || '—'}</div></div>
              <div class="cell"><div class="label">Root Administrator</div><div class="val">${admin.name || formData.admin_name}</div></div>
              <div class="cell"><div class="label">Admin Login Phone</div><div class="val mono">${admin.phone_number || formData.admin_phone}</div></div>
              ${admin.email || formData.admin_email ? `<div class="cell" style="grid-column:span 2"><div class="label">Admin Email</div><div class="val">${admin.email || formData.admin_email}</div></div>` : ''}
            </div>
            <div class="link-box">
              <div class="label">Admin Login Link</div>
              <div class="url">${loginUrl}</div>
            </div>
            <div class="link-box">
              <div class="label">Public Academy Portal Link</div>
              <div class="url">${portalUrl}</div>
            </div>
            <div class="foot">Generated on ${new Date().toLocaleDateString()} • Keep credentials confidential</div>
          </div>
          <script>window.onload = function(){ window.print(); };</script>
        </body>
      </html>
    `);
    w.document.close();
  };

  return (
    <DrawerContainer padding={isEmbedded ? 'none' : 'normal'} spacing="normal">
      <div className="@container max-w-2xl mx-auto w-full space-y-5 py-2 text-left rtl:text-right">
        <div className="p-5 @[540px]:p-6 rounded-3xl theme-bg-app border-0 ring-0 space-y-5 shadow-xs">
          <div className="flex flex-col @[520px]:flex-row @[520px]:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              {formData.logo_data ? (
                <div className="w-13 h-13 rounded-2xl theme-bg-surface flex items-center justify-center shrink-0 overflow-hidden p-1.5 shadow-2xs border-0">
                  <img
                    src={formData.logo_data}
                    alt={inst.name || formData.name}
                    className="w-full h-full object-contain"
                  />
                </div>
              ) : (
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 border-0">
                  <CheckCircleIcon className="w-6 h-6" />
                </div>
              )}
              <div className="min-w-0 space-y-1">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-0">
                  <CheckCircleIcon className="w-3 h-3" />
                  {t('completed.badge', 'Official Handover Slip')}
                </span>
                <h3 className="text-lg font-black theme-text-primary truncate">
                  {inst.name || formData.name}
                </h3>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <CustomButton
                variant="surface"
                size="sm"
                icon={PrintIcon}
                onClick={printHandoverSlip}
              >
                Print Slip
              </CustomButton>
              <CustomButton
                variant="primary"
                size="sm"
                icon={CopyIcon}
                onClick={copyHandoverKit}
              >
                {t('actions.copyKit', 'Copy Slip')}
              </CustomButton>
            </div>
          </div>

          <div className="space-y-3">
            {academyId && (
              <div className="p-3.5 rounded-2xl theme-bg-surface border-0 flex items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider theme-text-muted block">
                    Academy ID
                  </span>
                  <span className="text-xs @[480px]:text-sm font-mono font-extrabold theme-text-primary block truncate select-all">
                    {academyId}
                  </span>
                </div>
                <CustomButton
                  variant="sub"
                  size="xs"
                  icon={CopyIcon}
                  onClick={() => {
                    navigator.clipboard.writeText(academyId);
                    showToast('Academy ID copied!', 'success');
                  }}
                >
                  Copy ID
                </CustomButton>
              </div>
            )}

            <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-2xl theme-bg-surface border-0 space-y-0.5">
                <span className="text-[10px] font-bold uppercase tracking-wider theme-text-muted block">
                  Portal Slug
                </span>
                <span className="text-xs font-extrabold font-mono theme-accent block truncate">
                  {academySlug}
                </span>
              </div>

              <div className="p-3.5 rounded-2xl theme-bg-surface border-0 space-y-0.5">
                <span className="text-[10px] font-bold uppercase tracking-wider theme-text-muted block">
                  {t('fields.officialPhone', 'Official Phone')}
                </span>
                <span className="text-xs font-extrabold font-mono theme-text-primary block">
                  {formData.phone || '—'}
                </span>
              </div>

              <div className="p-3.5 rounded-2xl theme-bg-surface border-0 space-y-0.5">
                <span className="text-[10px] font-bold uppercase tracking-wider theme-text-muted block">
                  {t('fields.adminName', 'Root Administrator')}
                </span>
                <span className="text-xs font-extrabold theme-text-primary block truncate">
                  {admin.name || formData.admin_name}
                </span>
              </div>

              <div className="p-3.5 rounded-2xl theme-bg-surface border-0 space-y-0.5">
                <span className="text-[10px] font-bold uppercase tracking-wider theme-text-muted block">
                  {t('fields.adminPhone', 'Admin Login Phone')}
                </span>
                <span className="text-xs font-extrabold font-mono theme-text-primary block">
                  {admin.phone_number || formData.admin_phone}
                </span>
              </div>

              {(admin.email || formData.admin_email) && (
                <div className="p-3.5 rounded-2xl theme-bg-surface border-0 space-y-0.5 @[480px]:col-span-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider theme-text-muted block">
                    {t('fields.adminEmail', 'Admin Email')}
                  </span>
                  <span className="text-xs font-bold theme-text-primary block truncate">
                    {admin.email || formData.admin_email}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 @[560px]:grid-cols-2 gap-3">
            {handoverLinks.map((lnk) => {
              const LinkIcon = lnk.icon;
              return (
                <div
                  key={lnk.id}
                  className={`p-4 rounded-2xl border-0 ring-0 flex items-center justify-between gap-3 ${
                    lnk.id === 'login'
                      ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/20'
                      : 'theme-bg-surface'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border-0 ${
                        lnk.id === 'login'
                          ? 'theme-bg-accent theme-accent-text'
                          : 'theme-bg-app theme-accent'
                      }`}
                    >
                      <LinkIcon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold theme-text-primary truncate">
                        {lnk.title}
                      </div>
                      <div className="text-[11px] theme-text-secondary truncate mt-0.5">
                        {lnk.description}
                      </div>
                    </div>
                  </div>

                  <CustomButton
                    variant={lnk.id === 'login' ? 'primary' : 'sub'}
                    size="xs"
                    icon={CopyIcon}
                    className="shrink-0"
                    onClick={() => {
                      navigator.clipboard.writeText(lnk.url);
                      showToast(lnk.copiedMsg, 'success');
                    }}
                  >
                    {t('actions.copyLink', 'Copy Link')}
                  </CustomButton>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <CustomButton
            variant="sub"
            size="sm"
            icon={RefreshIcon}
            onClick={onStartAnother}
          >
            {t('actions.onboardAnother', 'Onboard Another Academy')}
          </CustomButton>
          {onCancel && !isEmbedded && (
            <CustomButton variant="primary" size="sm" onClick={onCancel}>
              {t('actions.done', 'Done')}
            </CustomButton>
          )}
        </div>
      </div>
    </DrawerContainer>
  );
}
