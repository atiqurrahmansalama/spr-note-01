import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import CustomButton from '@/components/ui/CustomButton';
import { useAcademicData } from '@/hooks/useAcademicData';
import { getLocalizedValue, type LocalizedValue } from '@/i18n/localizedEntity';
import {
  AcademicCapIcon,
  ArrowRightIcon,
  BuildingOfficeIcon,
  CalendarIcon,
  CheckCircle2Icon,
  CheckIcon,
  CopyIcon,
  KeyIcon,
  MailIcon,
  PhoneIcon,
  PlusIcon,
  PrintIcon,
  RefreshIcon,
  ShieldCheckIcon,
  UserIcon,
  UsersIcon,
} from '@/components/ui/Icons';
import AdmissionSlipDocument from './AdmissionSlipDocument';
import { useStudentAdmissionTranslation } from './locales';

export interface AdmissionSuccessStudent {
  id?: string | number;
  uniq_id?: string;
  student_id_card_number?: string;
  id_number?: string;
  name?: string;
  name_en?: string;
  bangla_name?: string;
  name_bn?: string;
  name_i18n?: LocalizedValue;
  full_name?: string;
  photo?: string;
  avatar?: string;
  gender?: string;
  student_class?: string | number;
  student_class_name?: string;
  education_status?: string;
  class_name?: string;
  class_id?: string | number;
  section?: string | number;
  section_name?: string;
  student_section?: string | number;
  section_id?: string | number;
  group_name?: string;
  roll_number?: string | number;
  session_year?: string;
  admission_mode?: string;
  guardian_phone?: string;
  guardian_name?: string;
  department?: string | number;
  department_name?: string;
  department_id?: string | number;
  is_editing?: boolean;
  student_type?: string;
  present_address?: Record<string, any>;
  academic_detail?: {
    class_name?: string;
    student_class?: string | number;
    section_name?: string;
    student_section?: string | number;
    group_name?: string;
    roll_number?: string | number;
    session_year?: string;
    department?: string | number;
    department_name?: string;
    department_id?: string | number;
  };
  guardian_detail?: {
    primary_guardian_name?: string;
    primary_guardian_name_i18n?: LocalizedValue;
    primary_guardian_phone?: string;
    primary_guardian_email?: string;
  };
  email?: string;
  provisioned_accounts?: {
    student_account?: {
      user_id?: string | number;
      name?: string;
      login_id?: string;
      email?: string;
      phone_number?: string;
      initial_password?: string | null;
      role_code?: string;
      created?: boolean;
    };
    guardian_account?: {
      user_id?: string | number;
      name?: string;
      login_id?: string;
      email?: string;
      phone_number?: string;
      initial_password?: string | null;
      role_code?: string;
      created?: boolean;
    };
  };
  personal_detail?: {
    photo?: string;
  };
  details?: {
    guardian_phone?: string;
    guardian_name?: string;
  };
}

export interface AdmissionSuccessModalProps {
  student: AdmissionSuccessStudent;
  onReset: () => void;
  onClose?: (student?: any) => void;
  isEditing?: boolean;
}

export default function AdmissionSuccessModal({
  student,
  onReset,
  onClose,
  isEditing: propIsEditing,
}: AdmissionSuccessModalProps) {
  const navigate = useNavigate();
  const { departments = [], classes = [], sections = [] } = useAcademicData() || {};
  const { t, language, isRTL, formatNumber } = useStudentAdmissionTranslation();
  const [showPrintSlip, setShowPrintSlip] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [copiedCredentialKey, setCopiedCredentialKey] = useState<string | null>(null);

  if (!student) return null;

  const isEditing = Boolean(
    propIsEditing || student?.is_editing || student?.student_type === 'EXISTING'
  );

  const studentName =
    getLocalizedValue(student.name_i18n, language) ||
    student.name_en ||
    student.name ||
    student.full_name ||
    'Student Record';
  const secondaryNative =
    student.bangla_name && student.bangla_name !== studentName ? student.bangla_name : '';

  const rawClass =
    student.student_class_name ||
    student.class_name ||
    student.academic_detail?.class_name ||
    student.education_status;

  const classIdCandidate =
    student.student_class ||
    student.class_id ||
    student.academic_detail?.student_class ||
    (rawClass && !isNaN(Number(rawClass)) ? rawClass : null);

  const matchedClass = classIdCandidate
    ? (classes || []).find(
        (c: any) =>
          String(c.id) === String(classIdCandidate) || String(c.value) === String(classIdCandidate)
      )
    : null;

  const className =
    rawClass && isNaN(Number(rawClass)) && rawClass !== 'Standard Class'
      ? rawClass
      : matchedClass?.name || matchedClass?.class_name || matchedClass?.label || 'General Academic';

  const rawSection =
    student.section_name || student.academic_detail?.section_name || student.student_section;
  const sectionIdCandidate =
    student.student_section ||
    student.section ||
    student.section_id ||
    (rawSection && !isNaN(Number(rawSection)) ? rawSection : null);
  const matchedSection = sectionIdCandidate
    ? (sections || []).find(
        (s: any) =>
          String(s.id) === String(sectionIdCandidate) ||
          String(s.value) === String(sectionIdCandidate)
      )
    : null;
  const sectionName =
    rawSection && isNaN(Number(rawSection))
      ? rawSection
      : matchedSection?.section_name || matchedSection?.name || matchedSection?.label || '';

  const rawDept =
    student.department_name || student.academic_detail?.department_name || student.department;
  const deptIdCandidate =
    student.department ||
    student.department_id ||
    student.academic_detail?.department ||
    student.academic_detail?.department_id ||
    matchedClass?.department ||
    matchedClass?.department_id ||
    (rawDept && !isNaN(Number(rawDept)) ? rawDept : null);
  const matchedDept = deptIdCandidate
    ? (departments || []).find(
        (d: any) =>
          String(d.id) === String(deptIdCandidate) || String(d.value) === String(deptIdCandidate)
      )
    : null;
  const departmentName =
    rawDept && isNaN(Number(rawDept))
      ? rawDept
      : matchedDept?.name || matchedDept?.department_name || matchedDept?.label || 'Academic Department';

  const rawStudentId = student.uniq_id || student.student_id_card_number || student.id_number;
  const sessionYear =
    student.session_year ||
    student.academic_detail?.session_year ||
    `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`;
  const currentYearPrefix = sessionYear?.slice(0, 4) || String(new Date().getFullYear());

  const fallbackNumericId = student.id
    ? String(student.id).replace(/\D/g, '').slice(-4).padStart(4, '0')
    : '0001';

  const studentId =
    rawStudentId && String(rawStudentId).trim() !== '' && rawStudentId !== 'ACTIVE'
      ? String(rawStudentId).trim()
      : `STD-${currentYearPrefix}-${fallbackNumericId}`;

  const groupName = student.group_name || student.academic_detail?.group_name || '';
  const rollNumber = student.roll_number ?? student.academic_detail?.roll_number ?? '';
  const guardianPhone =
    student.guardian_phone ||
    student.guardian_detail?.primary_guardian_phone ||
    student.details?.guardian_phone ||
    '--';
  const photoUrl = student.photo || student.personal_detail?.photo || student.avatar || '';
  const admissionMode =
    student.admission_mode || (isEditing ? 'RECORD UPDATE' : 'DIRECT ADMISSION');

  const classDisplay = [
    className,
    sectionName ? `(${sectionName})` : '',
    groupName && groupName !== sectionName && groupName !== className ? `• ${groupName}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const enrichedStudent: AdmissionSuccessStudent = {
    ...student,
    uniq_id: studentId,
    student_id_card_number: studentId,
    education_status: className,
    student_class_name: className,
    class_name: className,
    section_name: sectionName,
    department_name: departmentName,
  };

  const handleCopyId = () => {
    if (!studentId || studentId === 'ACTIVE') return;
    navigator.clipboard.writeText(String(studentId));
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2200);
  };

  const handleCopyCredentials = (key: string, label: string, loginId: string, password?: string | null, email?: string) => {
    const lines = [`${label}`, `${t('successModal.loginIdLabel', 'Login ID')}: ${loginId}`];
    if (email && email !== loginId) {
      lines.push(`Email: ${email}`);
    }
    if (password) {
      lines.push(`${t('successModal.passwordLabel', 'Password')}: ${password}`);
    }
    navigator.clipboard.writeText(lines.join('\n'));
    setCopiedCredentialKey(key);
    setTimeout(() => setCopiedCredentialKey(null), 2200);
  };

  const handleViewDirectory = () => {
    const params = new URLSearchParams(window.location.search);
    const returnTo = params.get('returnTo');
    if (returnTo) {
      onClose?.(student);
      return;
    }
    if (student?.id) {
      navigate(`/groups-students?highlight=${student.id}`);
    } else {
      onClose?.();
    }
  };

  const hasReturnTo = Boolean(new URLSearchParams(window.location.search).get('returnTo'));

  return (
    <div dir={isRTL ? 'rtl' : 'ltr'} className="@container text-center py-2 space-y-5 animate-fade-in">
      <div className="flex flex-col items-center justify-center space-y-3 pt-1">
        <div className="relative flex items-center justify-center">
          <div className="absolute w-20 h-20 rounded-full bg-[var(--accent-main)]/20 animate-pulse" />
          <div className="relative w-16 h-16 rounded-3xl bg-[var(--accent-main)]/15 theme-accent flex items-center justify-center border-0">
            <CheckCircle2Icon className="w-9 h-9 theme-accent" />
          </div>
        </div>

        <div className="space-y-1.5 max-w-md mx-auto text-center px-2">
          <h3 className="text-xl sm:text-2xl font-black theme-text-primary tracking-tight">
            {isEditing
              ? t('successModal.profileUpdatedTitle', 'Profile Updated Successfully')
              : t('successModal.confirmedTitle', 'Admission Confirmed')}
          </h3>
          <p className="text-xs sm:text-sm theme-text-secondary leading-relaxed">
            {isEditing
              ? t(
                  'successModal.profileUpdatedSubtitle',
                  'The student record and multi-language details have been safely updated.'
                )
              : t(
                  'successModal.confirmedSubtitle',
                  'The student has been officially registered and added to the institutional student roster.'
                )}
          </p>
        </div>
      </div>

      {/* Borderless Soft Student Identity Card */}
      <div className="w-full max-w-lg mx-auto rounded-3xl theme-bg-app border-0 p-4 sm:p-5 text-start shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-3 pb-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-2xl theme-bg-accent theme-accent-text flex items-center justify-center text-base font-bold shrink-0 uppercase overflow-hidden">
              {photoUrl ? (
                <img src={photoUrl} alt={studentName} className="w-full h-full object-cover" />
              ) : (
                studentName.charAt(0)
              )}
            </div>

            <div className="min-w-0">
              <h4 className="text-sm sm:text-base font-bold theme-text-primary truncate">
                {studentName}
              </h4>
              <p className="text-xs theme-text-secondary truncate mt-0.5">
                {secondaryNative ||
                  (isEditing
                    ? t('successModal.editedBadge', 'Updated Student Record')
                    : t('successModal.newlyEnrolledBadge', 'Newly Enrolled Student'))}
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold theme-accent shrink-0">
            <span className="flex h-1.5 w-1.5 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full theme-bg-accent opacity-75" />
              <span className="relative inline-flex rounded-full h-1.5 w-1.5 theme-bg-accent" />
            </span>
            <span>{t('successModal.activeStatus', 'Active')}</span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl theme-bg-surface border-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] font-semibold uppercase tracking-wider theme-text-secondary shrink-0">
              {t('successModal.studentIdLabel', 'Student ID:')}
            </span>
            <span className="text-xs sm:text-sm font-mono font-bold theme-text-primary truncate">
              {studentId}
            </span>
            {rollNumber !== '' && rollNumber !== null && (
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-md theme-bg-app theme-text-secondary border-0 font-semibold shrink-0">
                {t('successModal.rollPrefix', 'Roll #')}
                {formatNumber(rollNumber)}
              </span>
            )}
          </div>

          <CustomButton
            type="button"
            variant="ghost"
            size="xs"
            icon={copiedId ? CheckIcon : CopyIcon}
            onClick={handleCopyId}
          >
            {copiedId ? t('successModal.copied', 'Copied') : t('successModal.copy', 'Copy')}
          </CustomButton>
        </div>

        <div className="grid grid-cols-1 @[420px]:grid-cols-2 gap-3 text-xs pt-1">
          <div className="flex items-start gap-2.5">
            <AcademicCapIcon className="w-4 h-4 theme-accent mt-0.5 shrink-0" />
            <div className="min-w-0 flex-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider theme-text-secondary block">
                {t('successModal.classProgram', 'Class / Program')}
              </span>
              <p className="font-semibold theme-text-primary truncate" title={classDisplay}>
                {classDisplay}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <BuildingOfficeIcon className="w-4 h-4 theme-accent mt-0.5 shrink-0" />
            <div className="min-w-0 flex-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider theme-text-secondary block">
                {t('successModal.department', 'Department')}
              </span>
              <p className="font-semibold theme-text-primary truncate" title={departmentName}>
                {departmentName}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <CalendarIcon className="w-4 h-4 theme-accent mt-0.5 shrink-0" />
            <div className="min-w-0 flex-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider theme-text-secondary block">
                {t('successModal.sessionYear', 'Session Year')}
              </span>
              <p className="font-semibold theme-text-primary truncate">{sessionYear}</p>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <PhoneIcon className="w-4 h-4 theme-accent mt-0.5 shrink-0" />
            <div className="min-w-0 flex-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider theme-text-secondary block">
                {t('successModal.guardianPhone', 'Guardian Phone')}
              </span>
              <p className="font-semibold font-mono theme-text-primary truncate">{guardianPhone}</p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] pt-2 theme-text-secondary">
          <span>{t('successModal.trackLabel', 'Registration Track')}</span>
          <span className="font-bold uppercase tracking-wider theme-accent">{admissionMode}</span>
        </div>

        {(student?.provisioned_accounts?.student_account ||
          student?.provisioned_accounts?.guardian_account) && (
          <div className="pt-1 space-y-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider theme-text-secondary">
              <ShieldCheckIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
              <span>{t('successModal.accountsSectionTitle', 'Academy Accounts Provisioned')}</span>
            </div>

            <div className="grid grid-cols-1 gap-2.5 text-start">
              {[
                {
                  key: 'student',
                  account: student?.provisioned_accounts?.student_account,
                  label: t('successModal.studentAccountLabel', 'Student Account'),
                  Icon: UserIcon,
                },
                {
                  key: 'guardian',
                  account: student?.provisioned_accounts?.guardian_account,
                  label: t('successModal.guardianAccountLabel', 'Guardian Account'),
                  Icon: UsersIcon,
                },
              ]
                .filter((item) => Boolean(item.account))
                .map(({ key, account, label, Icon }) => {
                  const loginIdentifier =
                    account?.login_id ||
                    (key === 'student' ? studentId : account?.email || account?.phone_number || '');
                  const initialPassword = account?.initial_password || '';
                  const secondaryEmail =
                    account?.email && account.email !== loginIdentifier ? account.email : '';
                  const isCopied = copiedCredentialKey === key;

                  return (
                    <div
                      key={key}
                      className="rounded-2xl theme-bg-surface p-3.5 shadow-2xs border-0 space-y-2.5 min-w-0"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold theme-text-primary">
                            <Icon className="w-3.5 h-3.5 theme-accent shrink-0" />
                            <span>{label}</span>
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 border-0 ${
                              account?.created
                                ? 'theme-bg-accent-soft theme-accent'
                                : 'theme-bg-app theme-text-secondary'
                            }`}
                          >
                            {account?.created
                              ? t('successModal.accountCreatedBadge', 'New Account Created')
                              : t('successModal.accountLinkedBadge', 'Existing Account Linked')}
                          </span>
                        </div>

                        {(loginIdentifier || initialPassword) && (
                          <CustomButton
                            type="button"
                            variant="ghost"
                            size="xs"
                            className="whitespace-nowrap shrink-0"
                            icon={isCopied ? CheckIcon : CopyIcon}
                            onClick={() =>
                              handleCopyCredentials(
                                key,
                                label,
                                loginIdentifier,
                                initialPassword,
                                account?.email
                              )
                            }
                          >
                            {isCopied
                              ? t('successModal.copiedCredentials', 'Copied!')
                              : t('successModal.copyCredentials', 'Copy Login')}
                          </CustomButton>
                        )}
                      </div>

                      {(loginIdentifier || initialPassword) && (
                        <div
                          className={`grid grid-cols-1 ${
                            loginIdentifier && initialPassword ? '@[380px]:grid-cols-2' : ''
                          } gap-2`}
                        >
                          {loginIdentifier && (
                            <div className="rounded-xl theme-bg-app px-3 py-2 border-0 flex items-center justify-between gap-2 min-w-0">
                              <span className="text-[11px] font-medium theme-text-secondary shrink-0">
                                {t('successModal.loginIdLabel', 'Login ID')}
                              </span>
                              <span
                                className="text-xs font-mono font-bold theme-text-primary truncate select-all"
                                title={loginIdentifier}
                              >
                                {loginIdentifier}
                              </span>
                            </div>
                          )}

                          {initialPassword && (
                            <div className="rounded-xl theme-bg-app px-3 py-2 border-0 flex items-center justify-between gap-2 min-w-0">
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium theme-text-secondary shrink-0">
                                <KeyIcon className="w-3 h-3 theme-accent shrink-0" />
                                <span>{t('successModal.passwordLabel', 'Password')}</span>
                              </span>
                              <span className="text-xs font-mono font-bold theme-accent px-1.5 py-0.5 rounded-md theme-bg-accent-soft select-all">
                                {initialPassword}
                              </span>
                            </div>
                          )}
                        </div>
                      )}

                      {secondaryEmail && (
                        <div className="flex items-center gap-1.5 text-[11px] theme-text-secondary px-1 min-w-0">
                          <MailIcon className="w-3 h-3 theme-accent shrink-0" />
                          <span className="font-mono font-medium theme-text-primary truncate select-all">
                            {secondaryEmail}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-col @[460px]:flex-row items-stretch @[460px]:items-center justify-center gap-2.5 max-w-lg mx-auto pt-1">
        <CustomButton
          type="button"
          variant="primary"
          fullWidth
          className="whitespace-nowrap"
          icon={PrintIcon}
          onClick={() => setShowPrintSlip(true)}
        >
          {t('successModal.printSlip', 'Print Slip')}
        </CustomButton>

        <CustomButton
          type="button"
          variant="secondary"
          fullWidth
          className="whitespace-nowrap"
          icon={isEditing ? RefreshIcon : PlusIcon}
          onClick={onReset}
        >
          {isEditing
            ? t('successModal.editAnother', 'Edit Another')
            : t('successModal.admitAnother', 'Admit Another')}
        </CustomButton>

        <CustomButton
          type="button"
          variant="secondary"
          fullWidth
          className="whitespace-nowrap"
          icon={ArrowRightIcon}
          onClick={handleViewDirectory}
        >
          {hasReturnTo
            ? t('successModal.returnAndSelect', 'Return & Select')
            : t('successModal.viewDirectory', 'View Directory')}
        </CustomButton>
      </div>

      {showPrintSlip && (
        <AdmissionSlipDocument student={enrichedStudent} onClose={() => setShowPrintSlip(false)} />
      )}
    </div>
  );
}
