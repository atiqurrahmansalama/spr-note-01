import React from 'react';
import CustomButton from '@/components/ui/CustomButton';
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  EditIcon,
  TeacherIcon,
} from '@/components/ui/Icons';
import { getLocalizedValue } from '@/i18n/localizedEntity';
import { useStaffTranslation } from '../../locales';
import type { StaffOnboardingPayload, StaffValidationIssue } from '../../types';

interface StaffOnboardingStepReviewProps {
  formData: StaffOnboardingPayload;
  showPayroll: boolean;
  employeeIdDisplay?: string;
  validationIssues?: StaffValidationIssue[];
  submitAttempted?: boolean;
  onJumpToStep?: (step: number) => void;
  onFixIssue?: (issue: StaffValidationIssue) => void;
}

export const StaffOnboardingStepReview: React.FC<StaffOnboardingStepReviewProps> = ({
  formData,
  showPayroll,
  employeeIdDisplay,
  validationIssues = [],
  submitAttempted = false,
  onJumpToStep,
  onFixIssue,
}) => {
  const { t, formatNumber } = useStaffTranslation();

  const displayName =
    getLocalizedValue(formData.name_i18n, 'en') ||
    formData.name_en ||
    formData.name ||
    '--';

  const stepLabelByNum: Record<number, string> = {
    1: t('stepPersonal', 'Profile & Identity'),
    2: t('stepRole', 'Role & Hierarchy'),
    3: t('stepQualifications', 'Qualifications & Docs'),
    4: showPayroll
      ? t('stepPayroll', 'Address & Payroll')
      : t('stepAddressContact', 'Address & Contact'),
  };

  return (
    <div className="@container space-y-5 animate-fade-in border-0">
      {/* Main Candidate Profile Card */}
      <div className="p-5 @[560px]:p-6 rounded-3xl theme-bg-surface shadow-xs space-y-5 border-0">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-16 h-16 rounded-3xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0 overflow-hidden shadow-xs border-0">
              {formData.photo_url ? (
                <img
                  src={formData.photo_url}
                  alt={displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <TeacherIcon className="w-8 h-8" />
              )}
            </div>
            <div className="min-w-0 text-start">
              <h3 className="text-base font-bold theme-text-primary truncate">{displayName}</h3>
              {formData.bangla_name && (
                <p className="text-xs theme-text-secondary truncate">{formData.bangla_name}</p>
              )}
              <div className="flex items-center gap-2 mt-1 flex-wrap">
                {employeeIdDisplay && (
                  <span className="text-[11px] font-bold font-mono theme-accent">
                    {employeeIdDisplay}
                  </span>
                )}
                <span className="text-xs font-semibold theme-accent">
                  {formData.designation || '--'}
                </span>
                <span className="text-xs theme-text-muted">•</span>
                <span className="text-xs theme-text-secondary">{formData.staff_type}</span>
              </div>
            </div>
          </div>

          {onJumpToStep && (
            <CustomButton
              type="button"
              variant="ghost"
              size="xs"
              icon={EditIcon}
              onClick={() => onJumpToStep(1)}
            >
              {t('editProfileBtn', 'Edit Profile')}
            </CustomButton>
          )}
        </div>

        {/* Step-linked Summary Cards */}
        <div className="grid grid-cols-1 @[720px]:grid-cols-2 gap-4 border-0 text-xs">
          {/* Card 1: Contact & Identity */}
          <div className="p-4 rounded-2xl theme-bg-app space-y-2 border-0">
            <div className="flex items-center justify-between gap-2 pb-1">
              <h5 className="font-bold theme-accent uppercase tracking-wider text-[11px]">
                {t('reviewContactIdentity', 'Contact & Identity')}
              </h5>
              {onJumpToStep && (
                <CustomButton
                  type="button"
                  variant="ghost"
                  size="xs"
                  icon={EditIcon}
                  onClick={() => onJumpToStep(1)}
                >
                  {t('common.edit', 'Edit')}
                </CustomButton>
              )}
            </div>
            <ReviewRow label={t('phoneNumber', 'Phone')} value={formData.phone_number || '--'} mono />
            <ReviewRow
              label={t('emailAddress', 'Email')}
              value={formData.email || t('common.notProvided', 'Not provided')}
            />
            <ReviewRow label={t('nidNumber', 'NID')} value={formData.nid_no || '--'} mono />
            <ReviewRow label={t('gender', 'Gender')} value={formData.gender || '--'} />
          </div>

          {/* Card 2: Role & Employment */}
          <div className="p-4 rounded-2xl theme-bg-app space-y-2 border-0">
            <div className="flex items-center justify-between gap-2 pb-1">
              <h5 className="font-bold theme-accent uppercase tracking-wider text-[11px]">
                {t('reviewRoleEmployment', 'Role & Employment')}
              </h5>
              {onJumpToStep && (
                <CustomButton
                  type="button"
                  variant="ghost"
                  size="xs"
                  icon={EditIcon}
                  onClick={() => onJumpToStep(2)}
                >
                  {t('common.edit', 'Edit')}
                </CustomButton>
              )}
            </div>
            <ReviewRow
              label={t('designation', 'Designation')}
              value={formData.designation || '--'}
              accent
            />
            <ReviewRow label={t('staffType', 'Category')} value={formData.staff_type || '--'} />
            <ReviewRow
              label={t('employmentStatus', 'Status')}
              value={formData.employment_status || '--'}
            />
            <ReviewRow
              label={t('joiningDate', 'Joining Date')}
              value={formData.joining_date || '--'}
              mono
            />
          </div>

          {/* Card 3: Academic & Credentials */}
          <div className="p-4 rounded-2xl theme-bg-app space-y-2 border-0">
            <div className="flex items-center justify-between gap-2 pb-1">
              <h5 className="font-bold theme-accent uppercase tracking-wider text-[11px]">
                {t('reviewQualifications', 'Academic Background')}
              </h5>
              {onJumpToStep && (
                <CustomButton
                  type="button"
                  variant="ghost"
                  size="xs"
                  icon={EditIcon}
                  onClick={() => onJumpToStep(3)}
                >
                  {t('common.edit', 'Edit')}
                </CustomButton>
              )}
            </div>
            <ReviewRow
              label={t('highestDegree', 'Highest Degree')}
              value={formData.highest_degree || '--'}
            />
            <ReviewRow
              label={t('specializationLabel', 'Specialization')}
              value={formData.specialization || '--'}
            />
            <ReviewRow
              label={t('cvUploadLabel', 'CV / Bio-Data')}
              value={
                formData.cv_name ||
                (formData.cv_url ? t('attached', 'Attached') : t('none', 'None'))
              }
            />
          </div>

          {/* Card 4: Address & Payroll */}
          <div className="p-4 rounded-2xl theme-bg-app space-y-2 border-0">
            <div className="flex items-center justify-between gap-2 pb-1">
              <h5 className="font-bold theme-accent uppercase tracking-wider text-[11px]">
                {showPayroll
                  ? t('reviewAddressPayroll', 'Address & Payroll')
                  : t('reviewAddress', 'Address & Contact')}
              </h5>
              {onJumpToStep && (
                <CustomButton
                  type="button"
                  variant="ghost"
                  size="xs"
                  icon={EditIcon}
                  onClick={() => onJumpToStep(4)}
                >
                  {t('common.edit', 'Edit')}
                </CustomButton>
              )}
            </div>
            <ReviewRow
              label={t('presentAddress', 'Address')}
              value={
                formData.address ||
                [formData.upazila_thana, formData.district].filter(Boolean).join(', ') ||
                t('common.notProvided', 'Not provided')
              }
            />
            {showPayroll && (
              <>
                <ReviewRow
                  label={t('baseSalaryBdt', 'Base Salary')}
                  value={
                    formData.base_salary
                      ? `BDT ${formatNumber(formData.base_salary)}`
                      : '--'
                  }
                  accent
                  mono
                />
                <ReviewRow
                  label={t('mobileBanking', 'Mobile Banking')}
                  value={formData.mobile_banking_no || '--'}
                  mono
                />
              </>
            )}
          </div>
        </div>
      </div>

      {/* Incomplete / Invalid Information Summary or Ready State */}
      {validationIssues.length > 0 ? (
        <div
          className={`rounded-3xl p-5 border-0 space-y-4 ${
            submitAttempted
              ? 'bg-rose-500/12 dark:bg-rose-500/20'
              : 'bg-amber-500/10 dark:bg-amber-500/15'
          }`}
        >
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5">
              <AlertTriangleIcon
                className={`w-5 h-5 shrink-0 ${
                  submitAttempted ? 'theme-danger' : 'text-amber-600 dark:text-amber-400'
                }`}
              />
              <div className="text-start">
                <h4
                  className={`text-xs font-bold uppercase tracking-wider ${
                    submitAttempted ? 'theme-danger' : 'text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {t('validationSummaryTitle', 'Incomplete or Invalid Information')} (
                  {formatNumber(validationIssues.length)})
                </h4>
                <p className="text-[11px] theme-text-secondary">
                  {t(
                    'validationSummarySubtitle',
                    'Please review and fix each highlighted field below before completing submission.'
                  )}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 @[680px]:grid-cols-2 gap-2.5">
            {validationIssues.map((issue) => (
              <div
                key={`${issue.step}-${issue.fieldKey}`}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl theme-bg-surface/90 border-0"
              >
                <div className="min-w-0 space-y-0.5 text-start">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-lg theme-bg-app theme-text-secondary">
                      {t('stepBadge', 'Step')} {formatNumber(issue.step)} ·{' '}
                      {stepLabelByNum[issue.step] || ''}
                    </span>
                    <span className="text-xs font-bold theme-text-primary truncate">
                      {issue.label}
                    </span>
                  </div>
                  <p className="text-[11px] theme-danger leading-snug">{issue.message}</p>
                </div>

                <CustomButton
                  type="button"
                  variant="secondary"
                  size="xs"
                  onClick={() =>
                    onFixIssue ? onFixIssue(issue) : onJumpToStep?.(issue.step)
                  }
                  className="shrink-0"
                >
                  {t('fixIssue', 'Fix')}
                </CustomButton>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="rounded-3xl px-5 py-4 bg-emerald-500/10 dark:bg-emerald-500/15 border-0 flex items-center gap-3">
          <CheckCircleIcon className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <div className="min-w-0 text-start">
            <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
              {t('readyToSubmitTitle', 'All Required Information Verified')}
            </p>
            <p className="text-[11px] theme-text-secondary">
              {t(
                'readyToSubmitSubtitle',
                'You may review the summary above and confirm submission.'
              )}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

interface ReviewRowProps {
  label: string;
  value: string;
  accent?: boolean;
  mono?: boolean;
}

function ReviewRow({ label, value, accent = false, mono = false }: ReviewRowProps) {
  return (
    <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl theme-bg-surface/80 border-0">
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
