import React, { useMemo } from 'react';
import CustomButton from '@/components/ui/CustomButton';
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  EditIcon,
  TeacherIcon,
} from '@/components/ui/Icons';
import { getLocalizedValue } from '@/i18n/localizedEntity';
import { useStaffTranslation } from '../../locales';
import { StaffOnboardingStepDocs } from './StaffOnboardingStepDocs';
import type { StaffOnboardingPayload, StaffValidationIssue } from '../../types';

interface StaffOnboardingStepReviewProps {
  formData: StaffOnboardingPayload;
  departmentsList?: any[];
  sameAsPresent?: boolean;
  showPayroll: boolean;
  isPublic?: boolean;
  employeeIdDisplay?: string;
  validationIssues?: StaffValidationIssue[];
  submitAttempted?: boolean;
  onChange: (field: keyof StaffOnboardingPayload, val: any) => void;
  onJumpToStep?: (step: number) => void;
  onFixIssue?: (issue: StaffValidationIssue) => void;
}

export const StaffOnboardingStepReview: React.FC<StaffOnboardingStepReviewProps> = ({
  formData,
  departmentsList = [],
  sameAsPresent = true,
  showPayroll,
  isPublic = false,
  employeeIdDisplay,
  validationIssues = [],
  submitAttempted = false,
  onChange,
  onJumpToStep,
  onFixIssue,
}) => {
  const { t, formatNumber } = useStaffTranslation();

  const displayName =
    getLocalizedValue(formData.name_i18n, 'en') ||
    formData.name_en ||
    formData.name ||
    '--';

  const departmentName = useMemo(() => {
    if (!formData.department) return '--';
    const match = departmentsList.find((d) => String(d.id) === String(formData.department));
    return match?.name || String(formData.department);
  }, [departmentsList, formData.department]);

  const presentAddressSummary =
    formData.address ||
    [formData.upazila_thana, formData.district, formData.division].filter(Boolean).join(', ') ||
    t('common.notProvided', 'Not provided');

  const permanentAddressSummary = sameAsPresent
    ? t('sameAsPresentShort', 'Same as present address')
    : formData.permanent_address ||
      [formData.permanent_upazila_thana, formData.permanent_district, formData.permanent_division]
        .filter(Boolean)
        .join(', ') ||
      t('common.notProvided', 'Not provided');

  const stepLabelByNum: Record<number, string> = showPayroll
    ? {
        1: t('stepPersonal', 'Identity & Bio'),
        2: t('stepRoleQualifications', 'Role & Qualifications'),
        3: t('stepAddressOnly', 'Address & Emergency'),
        4: t('stepPayrollOnly', 'Payroll & Compensation'),
        5: t('stepVaultReview', 'Vault & Review'),
      }
    : {
        1: t('stepPersonal', 'Identity & Bio'),
        2: t('stepRoleQualifications', 'Role & Qualifications'),
        3: t('stepAddressOnly', 'Address & Emergency'),
        4: t('stepVaultReview', 'Vault & Review'),
      };

  return (
    <div className="@container space-y-6 animate-fade-in border-0">
      {/* 1. Documents & Credentials Vault (Mandatory CV + Additional Documents in one clean container) */}
      <StaffOnboardingStepDocs formData={formData} onChange={onChange} />

      {/* 2. Review & Confirmation Section */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <CheckCircleIcon className="w-4 h-4 theme-accent shrink-0" />
          <h4 className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
            {t('reviewConfirmationTitle', 'Review & Confirmation')}
          </h4>
        </div>

        {/* Hero Summary Banner */}
        <div className="p-5 @[560px]:p-6 rounded-3xl theme-bg-surface shadow-xs border-0 flex items-center justify-between gap-4 flex-wrap">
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
                {employeeIdDisplay && !isPublic && (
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

        {/* Step-Linked Summary Cards */}
        <div className="grid grid-cols-1 @[720px]:grid-cols-2 gap-5 text-xs font-medium border-0">
          {/* Card 1: Step 1 Identity & Biographics */}
          <div className="theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs border-0 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-1">
              <h5 className="font-bold theme-accent uppercase tracking-wider text-[11px]">
                {t('reviewContactIdentity', 'Identity & Biographics')}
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
            <div className="space-y-2">
              <ReviewRow label={t('fullName', 'Full Name')} value={displayName} />
              <ReviewRow
                label={t('phoneNumber', 'Phone')}
                value={formData.phone_number || '--'}
                mono
              />
              <ReviewRow
                label={t('emailAddress', 'Email')}
                value={formData.email || t('common.notProvided', 'Not provided')}
              />
              <ReviewRow
                label={t('gender', 'Gender')}
                value={[formData.gender, formData.blood_group, formData.marital_status]
                  .filter(Boolean)
                  .join(' · ') || '--'}
              />
              <ReviewRow
                label={t('nidNumber', 'NID')}
                value={formData.nid_no || '--'}
                mono
              />
              <ReviewRow
                label={t('nationalityLabel', 'Nationality')}
                value={formData.nationality || '--'}
              />
            </div>
          </div>

          {/* Card 2: Step 2 Role & Qualifications */}
          <div className="theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs border-0 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-1">
              <h5 className="font-bold theme-accent uppercase tracking-wider text-[11px]">
                {t('reviewRoleQualifications', 'Role & Qualifications')}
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
            <div className="space-y-2">
              <ReviewRow
                label={t('designation', 'Designation')}
                value={formData.designation || '--'}
                accent
              />
              <ReviewRow
                label={t('department', 'Department')}
                value={departmentName}
              />
              <ReviewRow
                label={t('employmentStatus', 'Employment Status')}
                value={formData.employment_status || '--'}
              />
              <ReviewRow
                label={t('joiningDate', 'Joining Date')}
                value={formData.joining_date || '--'}
                mono
              />
              <ReviewRow
                label={t('highestDegree', 'Highest Degree')}
                value={formData.highest_degree || '--'}
              />
              <ReviewRow
                label={t('specializationLabel', 'Specialization')}
                value={formData.specialization || '--'}
              />
            </div>
          </div>

          {/* Card 3: Step 3 Address & Emergency */}
          <div className={`${showPayroll ? '' : '@[720px]:col-span-2'} theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs border-0 space-y-3`}>
            <div className="flex items-center justify-between gap-2 pb-1">
              <h5 className="font-bold theme-accent uppercase tracking-wider text-[11px]">
                {t('reviewAddress', 'Address & Emergency')}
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

            <div className="grid grid-cols-1 gap-3">
              <ReviewRow
                label={t('emergencyContactPerson', 'Emergency Person')}
                value={
                  [
                    getLocalizedValue(formData.emergency_contact_name_i18n, 'en') ||
                      formData.emergency_contact_name,
                    formData.emergency_contact_relation
                      ? `(${formData.emergency_contact_relation})`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' ') || '--'
                }
              />
              <ReviewRow
                label={t('emergencyContact', 'Emergency Phone')}
                value={formData.emergency_contact || '--'}
                mono
              />
              <ReviewRow label={t('presentAddress', 'Present Address')} value={presentAddressSummary} />
              <ReviewRow label={t('permanentAddress', 'Permanent Address')} value={permanentAddressSummary} />
            </div>
          </div>

          {/* Card 4: Step 4 Payroll & Compensation */}
          {showPayroll && (
            <div className="theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs border-0 space-y-3">
              <div className="flex items-center justify-between gap-2 pb-1">
                <h5 className="font-bold theme-accent uppercase tracking-wider text-[11px]">
                  {t('stepPayrollOnly', 'Payroll & Compensation')}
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

              <div className="grid grid-cols-1 gap-3">
                <ReviewRow
                  label={t('expectedSalaryReview', 'Expected Salary')}
                  value={
                    formData.expected_salary
                      ? `BDT ${formatNumber(formData.expected_salary)} (${
                          formData.expected_salary_type || 'MONTHLY_FIXED'
                        })`
                      : '--'
                  }
                  mono
                />
                {!isPublic && (
                  <ReviewRow
                    label={t('approvedSalaryReview', 'Official Salary')}
                    value={
                      formData.base_salary
                        ? `BDT ${formatNumber(formData.base_salary)} (${
                            formData.salary_type || 'MONTHLY_FIXED'
                          })`
                        : '--'
                    }
                    accent
                    mono
                  />
                )}
                {!isPublic && Array.isArray(formData.salary_structure_items) && (
                  <ReviewRow
                    label={t('payHeadsReviewLabel', 'Active Pay Heads')}
                    value={formatNumber(
                      formData.salary_structure_items.filter((i) => i.is_active).length
                    )}
                    mono
                  />
                )}
                <ReviewRow
                  label={t('bankAccountsSection', 'Bank Accounts')}
                  value={
                    (formData.bank_accounts || [])
                      .filter((b) => b.bank_name || b.account_no)
                      .map((b) => [b.bank_name, b.account_no].filter(Boolean).join(': '))
                      .join(' | ') ||
                    ([formData.bank_name, formData.bank_account_no].filter(Boolean).join(': ') ||
                      '--')
                  }
                  mono
                />
                <ReviewRow
                  label={t('mobileAccountsSection', 'Mobile Accounts')}
                  value={
                    (formData.mobile_banking_accounts || [])
                      .filter((m) => m.number || m.note)
                      .map((m) => (m.note ? `${m.number} (${m.note})` : m.number))
                      .join(' | ') ||
                    formData.mobile_banking_no ||
                    '--'
                  }
                  mono
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3. Incomplete / Invalid Information Summary or Ready State */}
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
