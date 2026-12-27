import React, { useMemo } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useTenant } from '@/context/TenantContext';
import CustomButton from '@/components/ui/CustomButton';
import { DocLabPrintButton } from '@/components/print/components/DocLabPrintButton';
import { CloseIcon } from '@/components/ui/Icons';
import { getLocalizedValue } from '@/i18n/localizedEntity';
import { useStudentAdmissionTranslation } from './locales';
import {
  ADMISSION_SLIP_SCOPE_ID,
  registerAdmissionDocLabScopes,
} from './docLabSchemas';
import type { AdmissionSuccessStudent } from './AdmissionSuccessModal';

registerAdmissionDocLabScopes();

export interface AdmissionSlipDocumentProps {
  student: AdmissionSuccessStudent;
  onClose?: () => void;
}

export default function AdmissionSlipDocument({
  student,
  onClose,
}: AdmissionSlipDocumentProps) {
  const { currentInstitution } = useTenant() as any;
  const { t, language, isRTL, formatNumber } = useStudentAdmissionTranslation();

  if (!student) return null;

  const instName = currentInstitution?.name || 'Academic Institution';
  const instAddress = currentInstitution?.address || '';
  const instPhone = currentInstitution?.phone || '';

  const studentId =
    student.uniq_id ||
    student.student_id_card_number ||
    student.id_number ||
    (student.id
      ? `STD-${new Date().getFullYear()}-${String(student.id).replace(/\D/g, '').slice(-4).padStart(4, '0')}`
      : '--');

  const displayName =
    getLocalizedValue(student.name_i18n, language) || student.name_en || student.name || '--';
  const nativeName =
    student.bangla_name && student.bangla_name !== displayName ? student.bangla_name : '';

  const className =
    student.student_class_name ||
    student.class_name ||
    student.education_status ||
    'Standard Academic Track';

  const departmentName =
    student.department_name ||
    student.academic_detail?.department_name ||
    (student.department && isNaN(Number(student.department)) ? String(student.department) : '');

  const classSectionDisplay = [
    className,
    student.section_name ? `(${student.section_name})` : '',
    student.group_name && student.group_name !== student.section_name && student.group_name !== className
      ? `/ ${student.group_name}`
      : '',
  ]
    .filter(Boolean)
    .join(' ');

  const guardianName =
    getLocalizedValue(student.guardian_detail?.primary_guardian_name_i18n, language) ||
    student.guardian_detail?.primary_guardian_name ||
    student.guardian_name ||
    '--';
  const guardianPhone =
    student.guardian_detail?.primary_guardian_phone || student.guardian_phone || '--';

  const presentStreet =
    getLocalizedValue(student.present_address?.street_address_i18n, language) ||
    student.present_address?.street_address ||
    '';
  const formattedAddress = student.present_address
    ? [
        presentStreet,
        student.present_address.thana_or_upazila,
        student.present_address.district,
      ]
        .filter(Boolean)
        .join(', ')
    : '';

  const qrValue = `${window.location.origin}/verify-admission/${student.uniq_id || student.id || studentId}`;

  const docLabRecords = useMemo(
    () => [
      {
        institution_name: instName,
        institution_address: instAddress,
        institution_phone: instPhone,
        student_name: displayName,
        student_id: studentId,
        class_section: classSectionDisplay,
        department_name: departmentName || '—',
        guardian_name: guardianName,
        guardian_phone: guardianPhone,
        address: formattedAddress || '—',
        issue_date: new Date().toLocaleDateString('en-GB'),
      },
    ],
    [
      instName,
      instAddress,
      instPhone,
      displayName,
      studentId,
      classSectionDisplay,
      departmentName,
      guardianName,
      guardianPhone,
      formattedAddress,
    ]
  );

  const renderHalf = (title: string, subtitle: string) => (
    <div className="w-full p-6 rounded-3xl bg-white text-zinc-900 border border-dashed border-zinc-300 flex flex-col justify-between min-h-[460px]">
      <div>
        <div className="text-center space-y-1 relative mb-4">
          <div className="text-xs font-serif font-semibold italic text-zinc-500">
            Bismillahir Rahmanir Rahim
          </div>
          <h2 className="text-lg font-extrabold tracking-tight uppercase">{instName}</h2>
          {(instAddress || instPhone) && (
            <p className="text-[10px] text-zinc-500 font-medium">
              {[instAddress, instPhone].filter(Boolean).join(' • ')}
            </p>
          )}
          <div className="absolute right-0 top-0 flex flex-col items-end gap-1">
            <span className="px-2 py-0.5 rounded-md bg-zinc-100 text-[9px] font-bold uppercase tracking-wider text-zinc-700">
              {title}
            </span>
            {subtitle && <span className="text-[8px] font-bold text-zinc-400">{subtitle}</span>}
          </div>
        </div>

        <div className="grid grid-cols-4 gap-4 items-start pt-4 border-t border-zinc-200">
          <div className="col-span-1 flex flex-col items-center gap-3">
            <div className="w-20 h-20 rounded-xl bg-zinc-100 flex items-center justify-center overflow-hidden">
              {student.photo ? (
                <img src={student.photo} alt={displayName} className="w-full h-full object-cover" />
              ) : (
                <span className="text-[9px] text-zinc-400 font-bold">
                  {t('slip.noPhoto', 'No Photo')}
                </span>
              )}
            </div>
            <div className="p-1.5 rounded-xl bg-zinc-50">
              <QRCodeSVG value={qrValue} size={64} level="M" />
            </div>
          </div>

          <div className="col-span-3 grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
            <div>
              <span className="text-[10px] text-zinc-400 uppercase tracking-wider block font-bold">
                {t('slip.studentName', 'Student Name')}
              </span>
              <span className="font-bold text-zinc-900">{displayName}</span>
            </div>
            {nativeName && (
              <div>
                <span className="text-[10px] text-zinc-400 uppercase tracking-wider block font-bold">
                  {t('slip.nativeName', 'Native Name')}
                </span>
                <span className="font-semibold text-zinc-800">{nativeName}</span>
              </div>
            )}
            <div>
              <span className="text-[10px] text-zinc-400 uppercase tracking-wider block font-bold">
                {t('slip.studentIdRoll', 'Student ID / Roll')}
              </span>
              <span className="font-mono font-bold text-zinc-900">
                {studentId}{' '}
                {student.roll_number ? `(#${formatNumber(student.roll_number)})` : ''}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-zinc-400 uppercase tracking-wider block font-bold">
                {t('slip.classProgram', 'Class / Program')}
              </span>
              <span className="font-bold text-zinc-900">{classSectionDisplay}</span>
            </div>
            {departmentName && (
              <div>
                <span className="text-[10px] text-zinc-400 uppercase tracking-wider block font-bold">
                  {t('slip.department', 'Department')}
                </span>
                <span className="font-semibold text-zinc-800">{departmentName}</span>
              </div>
            )}
            <div>
              <span className="text-[10px] text-zinc-400 uppercase tracking-wider block font-bold">
                {t('slip.guardianName', 'Guardian Name')}
              </span>
              <span className="font-semibold text-zinc-800">{guardianName}</span>
            </div>
            <div>
              <span className="text-[10px] text-zinc-400 uppercase tracking-wider block font-bold">
                {t('slip.guardianPhone', 'Guardian Phone')}
              </span>
              <span className="font-bold text-zinc-800 font-mono">{guardianPhone}</span>
            </div>
            <div className="col-span-2">
              <span className="text-[10px] text-zinc-400 uppercase tracking-wider block font-bold">
                {t('slip.address', 'Address')}
              </span>
              <span className="font-medium text-zinc-700 leading-relaxed">
                {formattedAddress || t('slip.noAddress', 'No address registered.')}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-6 pt-6 border-t border-zinc-200 text-center text-[10px] font-bold text-zinc-500 mt-6">
        <div className="border-t border-zinc-300 pt-1.5">
          {t('slip.officerSignature', 'Admission Officer')}
        </div>
        <div className="border-t border-zinc-300 pt-1.5">
          {t('slip.guardianSignature', 'Guardian Signature')}
        </div>
        <div className="border-t border-zinc-300 pt-1.5">
          {t('slip.principalSignature', 'Principal / Muhtamim')}
        </div>
      </div>
    </div>
  );

  return (
    <div
      dir={isRTL ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 overflow-y-auto bg-black/65 backdrop-blur-sm p-4 md:p-8 flex justify-center items-start"
    >
      <div className="w-full max-w-4xl theme-bg-surface border-0 rounded-3xl p-6 md:p-8 shadow-2xl flex flex-col gap-6 print:p-0 print:bg-white print:shadow-none">
        <div className="flex justify-between items-center gap-3 pb-2 print:hidden">
          <div>
            <h3 className="font-bold text-base theme-text-primary">
              {t('slip.previewTitle', 'Print Preview: Official Admission Slip')}
            </h3>
            <p className="text-xs theme-text-secondary mt-0.5">
              {t('slip.previewSubtitle', 'A4 Portrait format with dual copies')}
            </p>
          </div>
          <div className="flex gap-2.5">
            <DocLabPrintButton
              scopeId={ADMISSION_SLIP_SCOPE_ID}
              records={docLabRecords}
              title={t('slip.previewTitle', 'Official Admission Slip')}
              label={t('slip.printDocument', 'Print Document')}
              variant="primary"
              size="sm"
            />
            {onClose && (
              <CustomButton
                type="button"
                variant="secondary"
                size="sm"
                icon={CloseIcon}
                onClick={onClose}
              >
                {t('slip.close', 'Close')}
              </CustomButton>
            )}
          </div>
        </div>

        <div className="w-full flex flex-col gap-6 print:gap-4 select-none">
          {renderHalf(
            t('slip.officeCopy', 'Office Copy'),
            t('slip.institutionalCopy', 'Institutional Copy')
          )}

          <div className="w-full flex items-center justify-between gap-4 theme-text-secondary text-xs font-mono py-1 print:py-2">
            <span className="flex-1 border-t border-dashed border-zinc-400" />
            <span>{t('slip.cutLine', 'Cut Line / Tear Off')}</span>
            <span className="flex-1 border-t border-dashed border-zinc-400" />
          </div>

          {renderHalf(
            t('slip.studentCopy', 'Student Copy'),
            t('slip.guardianCopy', 'Student / Guardian Copy')
          )}
        </div>
      </div>
    </div>
  );
}
