import React from 'react';
import CustomButton from '@/components/ui/CustomButton';
import { AlertTriangleIcon, CheckCircleIcon, EditIcon } from '@/components/ui/Icons';
import { getLocalizedValue } from '@/i18n/localizedEntity';
import type { LanguageCode } from '@/i18n/types';
import type {
  InstitutionCategoryOption,
  InstitutionOnboardingFormData,
} from '../types';

export interface OnboardingValidationIssue {
  id: string;
  step: number;
  stepLabel: string;
  fieldKey: string;
  fieldLabel: string;
  message: string;
}

export interface OnboardingReviewStepProps {
  formData: InstitutionOnboardingFormData;
  categoryOptions: InstitutionCategoryOption[];
  registrationNumberDisplay?: string;
  validationIssues?: OnboardingValidationIssue[];
  submitAttempted?: boolean;
  showAdminSection?: boolean;
  language: LanguageCode;
  formatNumber: (val: number | string) => string;
  t: (key: string, defaultText: string, params?: Record<string, any>) => string;
  onJumpToStep: (step: number) => void;
  onFixIssue?: (issue: OnboardingValidationIssue) => void;
}

interface ReviewRowProps {
  label: string;
  value: string;
  accent?: boolean;
  mono?: boolean;
}

function ReviewRow({ label, value, accent = false, mono = false }: ReviewRowProps) {
  return (
    <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl theme-bg-app border-0">
      <span className="theme-text-secondary shrink-0">{label}</span>
      <span
        className={`font-bold text-end truncate ${
          accent ? 'theme-accent' : 'theme-text-primary'
        } ${mono ? 'font-mono' : ''}`}
        title={value}
      >
        {value}
      </span>
    </div>
  );
}

/**
 * Shared Final Review & Validation Step matching Student Admission's review experience.
 * Displays full structured summary cards and interactive validation issues with 1-click Fix jump.
 */
export default function OnboardingReviewStep({
  formData,
  categoryOptions,
  registrationNumberDisplay = '',
  validationIssues = [],
  submitAttempted = false,
  showAdminSection = true,
  language,
  formatNumber,
  t,
  onJumpToStep,
  onFixIssue,
}: OnboardingReviewStepProps) {
  const academyName =
    getLocalizedValue(formData.name_i18n, language) || formData.name || '--';
  const categoryLabel =
    categoryOptions.find((c) => String(c.value) === String(formData.institution_type))?.label ||
    formData.institution_type ||
    '--';
  const streetAddress =
    getLocalizedValue(formData.street_address_i18n, language) || formData.street_address || '';
  const locationSummary = [
    streetAddress,
    formData.upazila_thana,
    formData.district,
    formData.division,
    formData.post_code ? `Post: ${formData.post_code}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  const adminName =
    getLocalizedValue(formData.admin_name_i18n, language) || formData.admin_name || '--';

  return (
    <div className="@container space-y-5 animate-fade-in">
      <div className="flex items-center gap-2">
        <CheckCircleIcon className="w-4 h-4 theme-accent shrink-0" />
        <h4 className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
          {t('review.title', 'Review & Confirmation')}
        </h4>
      </div>

      <div className="grid grid-cols-1 @[720px]:grid-cols-2 gap-4 text-xs font-medium">
        {/* Card 1: Identity & Contact */}
        <div className="theme-bg-app/60 rounded-2xl p-4 @[560px]:p-5 border-0 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-1">
            <h5 className="font-bold theme-accent uppercase tracking-wider text-[11px] truncate">
              {t('steps.identityTitle', 'Identity & Contact')}
            </h5>
            <CustomButton
              type="button"
              variant="ghost"
              size="xs"
              icon={EditIcon}
              onClick={() => onJumpToStep(1)}
            >
              {t('actions.edit', 'Edit')}
            </CustomButton>
          </div>

          <div className="space-y-2">
            {registrationNumberDisplay && (
              <ReviewRow
                label={t('review.registrationNumber', 'Registration Number')}
                value={registrationNumberDisplay}
                mono
                accent
              />
            )}
            <ReviewRow
              label={t('fields.academyName', 'Academy Name')}
              value={academyName}
            />
            <ReviewRow
              label={t('fields.academyType', 'Academy Type')}
              value={categoryLabel}
            />
            <ReviewRow
              label={t('fields.regNo', 'Govt. Reg. / EIIN No.')}
              value={formData.eiin_or_reg_no || t('review.notProvided', 'Not provided')}
              mono
            />
            <ReviewRow
              label={t('fields.officialPhone', 'Official Phone')}
              value={formData.phone || '--'}
              mono
            />
            <ReviewRow
              label={t('fields.officialEmail', 'Official Email')}
              value={formData.email || t('review.notProvided', 'Not provided')}
            />
          </div>
        </div>

        {/* Card 2: Brand & Location */}
        <div className="theme-bg-app/60 rounded-2xl p-4 @[560px]:p-5 border-0 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-1">
            <div className="flex items-center gap-2.5 min-w-0">
              {formData.logo_data && (
                <img
                  src={formData.logo_data}
                  alt={academyName}
                  className="w-8 h-8 rounded-lg object-cover shrink-0"
                />
              )}
              <h5 className="font-bold theme-accent uppercase tracking-wider text-[11px] truncate">
                {t('steps.locationTitle', 'Brand & Location')}
              </h5>
            </div>
            <CustomButton
              type="button"
              variant="ghost"
              size="xs"
              icon={EditIcon}
              onClick={() => onJumpToStep(2)}
            >
              {t('actions.edit', 'Edit')}
            </CustomButton>
          </div>

          <div className="space-y-2">
            <ReviewRow
              label={t('fields.tenantSlug', 'Unique Portal Slug')}
              value={formData.slug ? `/app/${formData.slug}` : '--'}
              mono
              accent={Boolean(formData.slug)}
            />
            <ReviewRow
              label={t('fields.logoLabel', 'Academy Logo')}
              value={
                formData.logo_data
                  ? formData.logo_name || t('review.uploaded', 'Uploaded')
                  : t('review.notProvided', 'Not provided')
              }
            />
            <ReviewRow
              label={t('review.divisionDistrict', 'Division / District')}
              value={
                [formData.division, formData.district].filter(Boolean).join(', ') || '--'
              }
            />
            <ReviewRow
              label={t('review.fullAddress', 'Campus Address')}
              value={locationSummary || '--'}
            />
          </div>
        </div>

        {/* Card 3: Admin & Access (New Academy Onboarding only) */}
        {showAdminSection && (
          <div className="@[720px]:col-span-2 theme-bg-app/60 rounded-2xl p-4 @[560px]:p-5 border-0 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-1">
              <h5 className="font-bold theme-accent uppercase tracking-wider text-[11px] truncate">
                {t('steps.adminTitle', 'Admin & Access')}
              </h5>
              <CustomButton
                type="button"
                variant="ghost"
                size="xs"
                icon={EditIcon}
                onClick={() => onJumpToStep(3)}
              >
                {t('actions.edit', 'Edit')}
              </CustomButton>
            </div>

            <div className="grid grid-cols-1 @[720px]:grid-cols-2 gap-2.5">
              <ReviewRow
                label={t('fields.adminName', 'Admin Full Name')}
                value={adminName}
              />
              <ReviewRow
                label={t('fields.adminPhone', 'Admin Phone')}
                value={formData.admin_phone || '--'}
                mono
              />
              <ReviewRow
                label={t('fields.adminEmail', 'Admin Email')}
                value={formData.admin_email || t('review.notProvided', 'Not provided')}
              />
              <ReviewRow
                label={t('fields.adminPassword', 'Admin Login Password')}
                value={
                  formData.admin_password
                    ? t('review.passwordConfigured', 'Configured ({{count}} chars)', {
                        count: formatNumber(formData.admin_password.length),
                      })
                    : t('review.notProvided', 'Not provided')
                }
              />
            </div>
          </div>
        )}
      </div>

      {/* Detailed Final-Step Validation Summary matching Admission */}
      {validationIssues.length > 0 ? (
        <div
          className={`rounded-3xl p-5 @[560px]:p-6 border-0 space-y-3.5 transition-all ${
            submitAttempted
              ? 'bg-rose-500/12 dark:bg-rose-500/20 shadow-xs'
              : 'bg-amber-500/10 dark:bg-amber-500/15'
          }`}
          role="alert"
        >
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertTriangleIcon
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  submitAttempted
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              />
              <div className="space-y-0.5">
                <h4
                  className={`text-xs @[560px]:text-sm font-bold ${
                    submitAttempted
                      ? 'text-rose-700 dark:text-rose-300'
                      : 'text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {t('review.validationTitle', 'Incomplete or Invalid Information')} (
                  {formatNumber(validationIssues.length)})
                </h4>
                <p className="text-[11px] theme-text-secondary">
                  {t(
                    'review.validationSubtitle',
                    'Please review and fix each highlighted field below before completing submission.'
                  )}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 @[680px]:grid-cols-2 gap-2.5">
            {validationIssues.map((issue) => (
              <div
                key={issue.id}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl theme-bg-surface/90 border-0"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-lg theme-bg-app theme-text-secondary">
                      {t('review.stepBadge', 'Step')} {formatNumber(issue.step)} · {issue.stepLabel}
                    </span>
                    <span className="text-xs font-bold theme-text-primary truncate">
                      {issue.fieldLabel}
                    </span>
                  </div>
                  <p className="text-[11px] theme-danger leading-snug">{issue.message}</p>
                </div>

                <CustomButton
                  type="button"
                  variant="secondary"
                  size="xs"
                  onClick={() => (onFixIssue ? onFixIssue(issue) : onJumpToStep(issue.step))}
                  className="shrink-0"
                >
                  {t('review.fixIssue', 'Fix')}
                </CustomButton>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="rounded-3xl px-5 py-4 bg-emerald-500/10 dark:bg-emerald-500/15 border-0 flex items-center gap-3">
          <CheckCircleIcon className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
              {t('review.readyTitle', 'All Required Information Verified')}
            </p>
            <p className="text-[11px] theme-text-secondary">
              {t('review.readySubtitle', 'You may review the summary above and confirm submission.')}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
