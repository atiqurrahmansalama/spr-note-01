import React from 'react';
import MultiDocumentManager from '@/components/ui/MultiDocumentManager';
import CustomButton from '@/components/ui/CustomButton';
import { AlertTriangleIcon, CheckCircleIcon, EditIcon } from '@/components/ui/Icons';
import { getLocalizedValue } from '@/i18n/localizedEntity';
import { useStudentAdmissionTranslation } from '../../locales';
import { extractPrimaryText, hydrateI18nField } from '../constants';
import type {
  AdmissionIdentityDocType,
  AdmissionValidationIssue,
  FullAdmissionFormData,
  StudentDocumentItem,
} from '../types';

export interface Step4VaultReviewProps {
  sharedData: FullAdmissionFormData;
  branchOptions: Array<{ label: string; value: string | number }>;
  identityDocType: AdmissionIdentityDocType;
  studentDocuments: StudentDocumentItem[];
  onDocumentsChange: (docs: StudentDocumentItem[]) => void;
  sameAddress: boolean;
  photoPreview?: string | null;
  registrationNumberDisplay?: string;
  validationIssues?: AdmissionValidationIssue[];
  submitAttempted?: boolean;
  onJumpToStep: (step: number) => void;
  onFixIssue?: (issue: AdmissionValidationIssue) => void;
}

export default function Step4VaultReview({
  sharedData,
  branchOptions,
  identityDocType,
  studentDocuments,
  onDocumentsChange,
  sameAddress,
  photoPreview,
  registrationNumberDisplay = '',
  validationIssues = [],
  submitAttempted = false,
  onJumpToStep,
  onFixIssue,
}: Step4VaultReviewProps) {
  const { t, language, formatNumber } = useStudentAdmissionTranslation();

  const nameI18n = hydrateI18nField(
    sharedData.name_i18n && Object.keys(sharedData.name_i18n).length > 0
      ? sharedData.name_i18n
      : sharedData.name,
    typeof sharedData.name === 'string' ? sharedData.name : '',
    sharedData.bangla_name
  );
  const displayStudentName =
    getLocalizedValue(nameI18n, language) || extractPrimaryText(nameI18n) || '--';

  const prevSchoolName =
    getLocalizedValue(sharedData.previous_school_name_i18n, language) ||
    sharedData.previous_school_name;
  const primaryGuardianName =
    getLocalizedValue(sharedData.primary_guardian_name_i18n, language) ||
    sharedData.primary_guardian_name;
  const fatherName =
    getLocalizedValue(sharedData.father_name_i18n, language) || sharedData.father_name;
  const motherName =
    getLocalizedValue(sharedData.mother_name_i18n, language) || sharedData.mother_name;
  const presentStreet =
    getLocalizedValue(sharedData.street_address_i18n, language) || sharedData.street_address;
  const permStreet =
    getLocalizedValue(sharedData.perm_street_i18n, language) || sharedData.perm_street;

  const branchName =
    branchOptions.find((b) => String(b.value) === String(sharedData.branch_id))?.label || '--';

  const residentialLabel =
    sharedData.target_status === 'RESIDENTIAL'
      ? t('step1.residential', 'Residential / Boarding')
      : sharedData.target_status === 'DAY_CARE'
      ? t('step1.dayCare', 'Day Care')
      : t('step1.nonResidential', 'Non-Residential / Day Scholar');

  const identityVal =
    identityDocType === 'BRN' ? sharedData.birth_certificate_no : sharedData.nid_no;

  const presentLocationSummary = [
    presentStreet,
    sharedData.thana_or_upazila,
    sharedData.district,
    sharedData.division,
  ]
    .filter(Boolean)
    .join(', ');

  const permanentLocationSummary = sameAddress
    ? t('step4.sameAsPresent', 'Same as present address')
    : [permStreet, sharedData.perm_thana, sharedData.perm_district, sharedData.perm_division]
        .filter(Boolean)
        .join(', ');

  return (
    <div className="@container space-y-6 animate-fade-in">
      {/* Document Manager */}
      <div data-field-id="documents_vault" className="theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs border-0">
        <MultiDocumentManager
          title={t('step4.documentsTitle', 'Student Documents & Credentials')}
          subTitle={t(
            'step4.documentsSubtitle',
            'Attach official documents, birth certificate, transfer certificate, or marksheets'
          )}
          addButtonLabel={t('step4.addDocument', '+ Add Document')}
          itemLabelPrefix={t('step4.documentPrefix', 'DOCUMENT')}
          documents={studentDocuments}
          onChange={(docs: StudentDocumentItem[]) => onDocumentsChange(docs)}
        />
      </div>

      {/* Review & Confirmation Summary */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <CheckCircleIcon className="w-4 h-4 theme-accent shrink-0" />
          <h4 className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
            {t('step4.reviewTitle', 'Review & Confirmation')}
          </h4>
        </div>

        <div className="grid grid-cols-1 @[720px]:grid-cols-2 gap-5 text-xs font-medium">
          {/* Card 1: Step 1 Identity & Campus */}
          <div className="theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs border-0 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-1">
              <div className="flex items-center gap-2.5 min-w-0">
                {photoPreview && (
                  <img
                    src={photoPreview}
                    alt={displayStudentName}
                    className="w-9 h-9 rounded-xl object-cover shrink-0"
                  />
                )}
                <h5 className="font-bold theme-accent uppercase tracking-wider text-[11px] truncate">
                  {t('steps.profilePhoto', 'Identity & Campus')}
                </h5>
              </div>
              <CustomButton
                type="button"
                variant="ghost"
                size="xs"
                icon={EditIcon}
                onClick={() => onJumpToStep(1)}
              >
                {t('common.edit', 'Edit')}
              </CustomButton>
            </div>

            <div className="space-y-2">
              <ReviewRow
                label={t('step4.applicantType', 'Applicant Type')}
                value={
                  sharedData.student_type === 'EXISTING'
                    ? t('step4.existingApplicant', 'Existing / Re-Admission')
                    : t('step4.newApplicant', 'New Student')
                }
              />
              <ReviewRow
                label={t('step4.studentName', 'Student Name')}
                value={displayStudentName}
              />
              <ReviewRow
                label={t('step4.studentEmail', 'Student Email')}
                value={sharedData.email || t('common.notProvided', 'Not provided')}
                mono
              />
              {branchOptions.length > 1 && (
                <ReviewRow label={t('step4.campusBranch', 'Campus Branch')} value={branchName} />
              )}
              <ReviewRow
                label={t('step4.residentialStatus', 'Residential Status')}
                value={residentialLabel}
                accent
              />
              <ReviewRow
                label={`${t('step4.identityDoc', 'Identity Document')} (${identityDocType})`}
                value={identityVal || t('common.notProvided', 'Not provided')}
                mono
              />
            </div>
          </div>

          {/* Card 2: Step 2 Academic Placement */}
          <div className="theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs border-0 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-1">
              <h5 className="font-bold theme-accent uppercase tracking-wider text-[11px]">
                {t('step2.enrollmentSection', 'Target Academic Placement')}
              </h5>
              <CustomButton
                type="button"
                variant="ghost"
                size="xs"
                icon={EditIcon}
                onClick={() => onJumpToStep(2)}
              >
                {t('common.edit', 'Edit')}
              </CustomButton>
            </div>

            <div className="space-y-2">
              <ReviewRow
                label={t('step4.registrationNumber', 'Registration Number')}
                value={
                  registrationNumberDisplay ||
                  sharedData.student_id_card_number ||
                  sharedData.tracking_code ||
                  t('common.autoGenerated', 'Auto-generated')
                }
                mono
              />
              <ReviewRow
                label={t('step4.session', 'Academic Session')}
                value={sharedData.session_year || '--'}
              />
              <ReviewRow
                label={t('step2.admissionDate', 'Admission Date')}
                value={sharedData.admission_date || '--'}
                mono
              />
              <ReviewRow
                label={t('step4.classTrack', 'Class / Track')}
                value={
                  [sharedData.education_status, sharedData.section_name]
                    .filter(Boolean)
                    .join(' • ') || '--'
                }
                accent
              />
              {sharedData.student_type !== 'EXISTING' && prevSchoolName && (
                <ReviewRow
                  label={t('step4.previousAcademy', 'Previous Academy')}
                  value={`${prevSchoolName}${sharedData.previous_class ? ` (${sharedData.previous_class})` : ''}`}
                />
              )}
            </div>
          </div>

          {/* Card 3: Step 3 Guardian & Residential Details */}
          <div className="@[720px]:col-span-2 theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs border-0 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-1">
              <h5 className="font-bold theme-accent uppercase tracking-wider text-[11px]">
                {t('step4.guardianAddressCard', 'Guardian & Residential Details')}
              </h5>
              <CustomButton
                type="button"
                variant="ghost"
                size="xs"
                icon={EditIcon}
                onClick={() => onJumpToStep(3)}
              >
                {t('common.edit', 'Edit')}
              </CustomButton>
            </div>

            <div className="grid grid-cols-1 @[720px]:grid-cols-2 gap-2.5">
              <ReviewRow
                label={t('step4.primaryGuardian', 'Primary Guardian')}
                value={primaryGuardianName || fatherName || '--'}
              />
              <ReviewRow
                label={t('step4.guardianPhone', 'Guardian Phone')}
                value={sharedData.guardian_phone || '--'}
                mono
              />
              <ReviewRow
                label={t('step4.guardianEmail', 'Guardian Email')}
                value={sharedData.primary_guardian_email || t('common.notProvided', 'Not provided')}
                mono
              />
              <ReviewRow
                label={t('step4.relation', 'Relation')}
                value={sharedData.guardian_relation || '--'}
              />
              <ReviewRow
                label={t('step4.parents', 'Father / Mother')}
                value={[fatherName, motherName].filter(Boolean).join(' / ') || '--'}
              />
              <ReviewRow
                label={t('step4.presentLocation', 'Present Location')}
                value={presentLocationSummary || '--'}
              />
              <ReviewRow
                label={t('step4.permanentLocation', 'Permanent Location')}
                value={permanentLocationSummary || '--'}
              />
            </div>
          </div>

          {/* Card 4: Fee Plan & Billing Summary */}
          <div className="rounded-2xl theme-bg-app p-4 border-0 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2">
              <span className="text-xs font-bold theme-text-primary uppercase tracking-wider">
                {t('steps.feePlan', 'Fee Plan & Billing')}
              </span>
              <CustomButton
                type="button"
                variant="sub"
                size="xs"
                icon={EditIcon}
                onClick={() => onJumpToStep(4)}
              >
                {t('common.edit', 'Edit')}
              </CustomButton>
            </div>
            <div className="grid grid-cols-1 @[520px]:grid-cols-2 gap-2.5 text-xs">
              <ReviewRow
                label={t('step4Fee.enabledHeads', 'Selected Fee Heads')}
                value={formatNumber(
                  (sharedData.fee_plan_items || []).filter((i) => i.is_enabled).length
                )}
              />
              <ReviewRow
                label={t('step4Fee.netMonthly', 'Net Monthly Payable')}
                value={`৳ ${formatNumber(
                  (sharedData.fee_plan_items || []).reduce(
                    (acc, item) =>
                      item.is_enabled
                        ? acc +
                          Math.max(
                            0,
                            Number(item.agreed_amount || 0) - Number(item.discount_amount || 0)
                          )
                        : acc,
                    0
                  )
                )}`}
                mono
              />
            </div>
          </div>
        </div>
      </div>

      {/* Detailed Final-Step Validation Summary */}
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
                  {t('step4.validationTitle', 'Incomplete or Invalid Information')} (
                  {formatNumber(validationIssues.length)})
                </h4>
                <p className="text-[11px] theme-text-secondary">
                  {t(
                    'step4.validationSubtitle',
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
                      {t('step4.stepBadge', 'Step')} {formatNumber(issue.step)} · {issue.stepLabel}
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
                  {t('step4.fixIssue', 'Fix')}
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
              {t('step4.readyTitle', 'All Required Information Verified')}
            </p>
            <p className="text-[11px] theme-text-secondary">
              {t('step4.readySubtitle', 'You may review the summary above and confirm submission.')}
            </p>
          </div>
        </div>
      )}
    </div>
  );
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
