import React, { useMemo } from 'react';
import QRCodeCardModal from '@/components/common/QRCodeCardModal';
import { AcademicCapIcon } from '@/components/ui/Icons';
import { getPublicAdmissionUrl } from '@/utils/tenantUrlUtils';
import { useStudentAdmissionTranslation } from './locales';

export interface AdmissionQRCodeCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  tokenData: any;
}

export default function AdmissionQRCodeCardModal({
  isOpen,
  onClose,
  tokenData,
}: AdmissionQRCodeCardModalProps) {
  const { t } = useStudentAdmissionTranslation();

  const resolvedAccentColor = useMemo(() => {
    if (typeof window === 'undefined') return undefined;
    const val = getComputedStyle(document.documentElement)
      .getPropertyValue('--accent-main')
      .trim();
    return val || undefined;
  }, [isOpen]);

  if (!isOpen || !tokenData) return null;

  const publicUrl = getPublicAdmissionUrl(tokenData, tokenData.token);
  const shareText = `Online Admission is now open for ${
    tokenData.institution_name || 'our institution'
  }!\nSession: ${tokenData.session_year}\nApply online here: ${publicUrl}`;

  const details: Array<{ label: string; value: any }> = [];
  if (tokenData.target_class_name) {
    details.push({
      label: t('qrModal.targetClass', 'Target Class'),
      value: tokenData.target_class_name,
    });
  }
  if (tokenData.max_applications) {
    details.push({
      label: t('qrModal.seatQuota', 'Seat Quota'),
      value: tokenData.max_applications,
    });
  }

  return (
    <QRCodeCardModal
      isOpen={isOpen}
      onClose={onClose}
      title={t('qrModal.title', 'Admission QR & Link')}
      subtitle={tokenData.title}
      institutionName={tokenData.institution_name || 'Academic Institution'}
      badgeLabel={`${t('step4.session', 'Academic Session')}: ${tokenData.session_year}`}
      badgeColorClass="bg-[var(--accent-main)]/15 theme-accent border-0"
      publicUrl={publicUrl}
      shareText={shareText}
      entityIcon={AcademicCapIcon}
      toastSuccessMessage={t('qrModal.copiedToast', 'Admission link copied to clipboard')}
      posterTitle={`${t('qrModal.title', 'Admission QR & Link')} - ${tokenData.title}`}
      posterAccentColor={resolvedAccentColor}
      details={details}
    />
  );
}
