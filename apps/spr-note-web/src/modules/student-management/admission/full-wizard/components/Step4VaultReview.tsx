import React from 'react';
import MultiDocumentManager from '@/components/ui/MultiDocumentManager';
import CustomButton from '@/components/ui/CustomButton';
import { CheckCircleIcon, EditIcon } from '@/components/ui/Icons';
import { getLocalizedValue } from '@/i18n/localizedEntity';
import { useStudentAdmissionTranslation } from '../../locales';
import { extractPrimaryText, hydrateI18nField } from '../constants';
import type {
  AdmissionIdentityDocType,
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
  onJumpToStep: (step: number) => void;
}

export default function Step4VaultReview({
  sharedData,
  branchOptions,
  identityDocType,
  studentDocuments,
  onDocumentsChange,
  sameAddress,
  onJumpToStep,
}: Step4VaultReviewProps) {
  const { t, language } = useStudentAdmissionTranslation();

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
      <div className="theme-bg-surface rounded-3xl p-5 sm:p-6 shadow-xs border-0">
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

        <div className="grid grid-cols-1 @[680px]:grid-cols-2 gap-5 text-xs font-medium">
          {/* Card 1: Student & Academic Track */}
          <div className="theme-bg-surface rounded-3xl p-5 sm:p-6 shadow-xs border-0 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-1">
              <h5 className="font-bold theme-accent uppercase tracking-wider text-[11px]">
                {t('step4.studentClassCard', 'Student & Academic Track')}
              </h5>
              <div className="flex items-center gap-1.5">
                <CustomButton
                  type="button"
                  variant="ghost"
                  size="xs"
                  icon={EditIcon}
                  onClick={() => onJumpToStep(1)}
                >
                  {t('common.edit', 'Edit')} 1
                </CustomButton>
                <CustomButton
                  type="button"
                  variant="ghost"
                  size="xs"
                  icon={EditIcon}
                  onClick={() => onJumpToStep(2)}
                >
                  {t('common.edit', 'Edit')} 2
                </CustomButton>
              </div>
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
              {branchOptions.length > 1 && (
                <ReviewRow label={t('step4.campusBranch', 'Campus Branch')} value={branchName} />
              )}
              <ReviewRow
                label={t('step4.residentialStatus', 'Residential Status')}
                value={residentialLabel}
                accent
              />
              <ReviewRow
                label={t('step4.studentName', 'Student Name')}
                value={displayStudentName}
              />
              <ReviewRow
                label={t('step4.session', 'Academic Session')}
                value={sharedData.session_year || '--'}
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
              <ReviewRow
                label={`${t('step4.identityDoc', 'Identity Document')} (${identityDocType})`}
                value={identityVal || t('common.notProvided', 'Not provided')}
                mono
              />
            </div>
          </div>

          {/* Card 2: Guardian & Residential Details */}
          <div className="theme-bg-surface rounded-3xl p-5 sm:p-6 shadow-xs border-0 space-y-3">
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
                {t('common.edit', 'Edit')} 3
              </CustomButton>
            </div>

            <div className="space-y-2">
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
        </div>
      </div>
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
    <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl theme-bg-app border-0">
      <span className="theme-text-secondary shrink-0">{label}</span>
      <span
        className={`font-bold text-right truncate ${
          accent ? 'theme-accent' : 'theme-text-primary'
        } ${mono ? 'font-mono' : ''}`}
        title={value}
      >
        {value}
      </span>
    </div>
  );
}
