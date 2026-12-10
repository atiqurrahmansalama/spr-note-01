import React, { useEffect, useMemo, useState } from 'react';
import { useToast } from '@/context/ToastContext';
import { useRightSidebar } from '@/context/RightSidebarContext';
import { useTenant } from '@/context/TenantContext';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomCheckbox from '@/components/ui/CustomCheckbox';
import ReusableCalendar from '@/components/common/ReusableCalendar';
import { DrawerContainer, DrawerFooter } from '@/components/layout';
import { createAdmissionToken, updateAdmissionToken } from '@/api/admissions';
import { fetchWithAuth } from '@/utils/authService';
import {
  academicYearsStore,
  admissionSettingsStore,
  getAcademicYearStatus,
} from '@/utils/localStore';
import { useFormAutoSave } from '@/hooks';
import { useStudentAdmissionTranslation } from './locales';

export interface AdmissionInviteDrawerFormProps {
  tokenData?: any;
  onSuccess?: () => void;
  onCancel?: () => void;
}

export default function AdmissionInviteDrawerForm({
  tokenData = null,
  onSuccess,
  onCancel,
}: AdmissionInviteDrawerFormProps) {
  const { showToast } = useToast();
  const { closeDrawer } = useRightSidebar() as any;
  const { activeTenantId } = useTenant() as any;
  const { t, isRTL } = useStudentAdmissionTranslation();
  const isEditing = Boolean(tokenData && tokenData.id);

  const [academicYears, setAcademicYears] = useState<any[]>(() =>
    academicYearsStore.getAcademicYears(activeTenantId)
  );
  const [admissionSettings, setAdmissionSettings] = useState<any>(() =>
    admissionSettingsStore.getSettings(activeTenantId)
  );

  useEffect(() => {
    setAcademicYears(academicYearsStore.getAcademicYears(activeTenantId));
    setAdmissionSettings(admissionSettingsStore.getSettings(activeTenantId));

    const handleAcademicUpdate = () =>
      setAcademicYears(academicYearsStore.getAcademicYears(activeTenantId));
    const handleSettingsUpdate = () =>
      setAdmissionSettings(admissionSettingsStore.getSettings(activeTenantId));

    window.addEventListener('spr_academic_years_updated', handleAcademicUpdate);
    window.addEventListener('spr_admission_settings_updated', handleSettingsUpdate);
    window.addEventListener('spr_tenant_changed', handleAcademicUpdate);
    window.addEventListener('spr_tenant_changed', handleSettingsUpdate);

    return () => {
      window.removeEventListener('spr_academic_years_updated', handleAcademicUpdate);
      window.removeEventListener('spr_admission_settings_updated', handleSettingsUpdate);
      window.removeEventListener('spr_tenant_changed', handleAcademicUpdate);
      window.removeEventListener('spr_tenant_changed', handleSettingsUpdate);
    };
  }, [activeTenantId]);

  const allowedAdmissionYears = useMemo(
    () => admissionSettingsStore.getAllowedAdmissionYears(activeTenantId),
    [activeTenantId, academicYears, admissionSettings]
  );

  const ongoingAdmissionYear = useMemo(
    () => admissionSettingsStore.getActiveAdmissionYear(activeTenantId),
    [activeTenantId, academicYears, admissionSettings]
  );

  const sessionOptions = useMemo(() => {
    const list =
      allowedAdmissionYears && allowedAdmissionYears.length > 0
        ? allowedAdmissionYears
        : academicYears;
    if (!list || list.length === 0) {
      return [{ label: '2026-2027 (Current Session)', value: '2026-2027' }];
    }
    return list.map((ay: any) => {
      const status = getAcademicYearStatus(ay.startDate, ay.endDate);
      const isOngoingTarget =
        String(ay.id) === String(ongoingAdmissionYear?.id) ||
        String(ay.name) === String(ongoingAdmissionYear?.name);
      const statusTag = isOngoingTarget
        ? ' (Ongoing Admissions)'
        : status === 'ACTIVE'
        ? ' (Active)'
        : status === 'UPCOMING'
        ? ' (Upcoming)'
        : ' (Completed)';
      return {
        label: `${ay.name}${statusTag}`,
        value: ay.name,
      };
    });
  }, [allowedAdmissionYears, academicYears, ongoingAdmissionYear]);

  const [classes, setClasses] = useState<Array<{ label: string; value: any }>>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [formData, setFormData] = useState({
    title: tokenData?.title || '',
    session_year: tokenData?.session_year || ongoingAdmissionYear?.name || '2026-2027',
    target_class: tokenData?.target_class || '',
    max_applications: tokenData?.max_applications || 0,
    expires_at: tokenData?.expires_at ? tokenData.expires_at.split('T')[0] : '',
    auto_enroll: tokenData?.auto_enroll !== undefined ? tokenData.auto_enroll : true,
    is_active: tokenData?.is_active !== undefined ? tokenData.is_active : true,
  });

  const storageKey = isEditing
    ? `adm_invite_edit_${tokenData.id}`
    : `adm_invite_create_${activeTenantId || 'default'}`;
  const { status: autoSaveStatus, lastSavedAt, clearDraft } = useFormAutoSave({
    formData,
    setFormData,
    storageKey,
    enabled: true,
  });

  useEffect(() => {
    const loadClasses = async () => {
      setLoading(true);
      try {
        const res = await fetchWithAuth('/api/v1/classes/');
        if (res.ok) {
          const data = await res.json();
          const list = data.results || data || [];
          setClasses(list.map((c: any) => ({ label: c.name, value: c.id })));
        }
      } catch (err) {
        console.error('Failed to load classes for admission drawer', err);
      } finally {
        setLoading(false);
      }
    };
    loadClasses();
  }, []);

  const handleChange = (field: string, valOrEvent: any) => {
    const value =
      typeof valOrEvent === 'object' && valOrEvent !== null && 'target' in valOrEvent
        ? valOrEvent.target.value
        : valOrEvent;
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleClose = onCancel || closeDrawer;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title || !String(formData.title).trim()) {
      showToast('Please enter an admission title', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        title: String(formData.title).trim(),
        session_year: String(formData.session_year).trim() || '2026-2027',
        target_class: formData.target_class || null,
        max_applications: parseInt(String(formData.max_applications), 10) || 0,
        expires_at: formData.expires_at ? `${formData.expires_at}T23:59:59Z` : null,
        auto_enroll: formData.auto_enroll,
        is_active: formData.is_active,
      };

      if (isEditing) {
        await updateAdmissionToken(tokenData.id, payload);
        showToast('Admission campaign updated successfully', 'success');
      } else {
        await createAdmissionToken(payload);
        showToast('New admission link & QR code generated!', 'success');
      }

      clearDraft();
      handleClose?.();
      onSuccess?.();
    } catch (err: any) {
      showToast(err?.message || 'Failed to save admission link', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DrawerContainer padding="none" spacing="normal">
      <form dir={isRTL ? 'rtl' : 'ltr'} onSubmit={handleSubmit} className="@container space-y-5 pt-2">
        <CustomInput
          label={t('inviteDrawer.campaignTitle', 'Admission Campaign Title')}
          name="title"
          value={formData.title}
          onChange={(val: string) => handleChange('title', val)}
          placeholder={t(
            'inviteDrawer.campaignPlaceholder',
            'e.g. Hifz Section Admission 2026-2027'
          )}
          required
        />

        <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
          <CustomSelect
            label={t('inviteDrawer.sessionYear', 'Academic Session Year')}
            options={sessionOptions}
            value={formData.session_year || ongoingAdmissionYear?.name || ''}
            onChange={(val: string) => handleChange('session_year', val)}
            required
          />

          <CustomSelect
            label={t('inviteDrawer.targetClass', 'Target Class (Optional)')}
            value={formData.target_class}
            onChange={(val: string) => handleChange('target_class', val)}
            options={[
              {
                label: t('inviteDrawer.allClassesOption', 'All Classes (Applicant chooses in form)'),
                value: '',
              },
              ...classes,
            ]}
            disabled={loading}
            placeholder={t(
              'inviteDrawer.targetClassPlaceholder',
              'Select specific class or allow applicant choice'
            )}
          />
        </div>

        <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
          <CustomInput
            label={t('inviteDrawer.maxCapacity', 'Max Application Capacity (0 for Unlimited)')}
            name="max_applications"
            type="number"
            min={0}
            value={formData.max_applications}
            onChange={(val: string) => handleChange('max_applications', val)}
            placeholder="0"
          />

          <div>
            <label className="block text-xs font-bold theme-text-secondary uppercase tracking-wider mb-2 select-none">
              {t('inviteDrawer.expiryDate', 'Admission Deadline / Expiry (Optional)')}
            </label>
            <ReusableCalendar
              selectedDate={formData.expires_at}
              onSelectDate={(d: string) => handleChange('expires_at', d)}
              placeholder={t('inviteDrawer.expiryPlaceholder', 'Select Expiry Date...')}
            />
          </div>
        </div>

        <div className="p-4 rounded-2xl theme-bg-app border-0 space-y-2">
          <CustomCheckbox
            label={t('inviteDrawer.directAutoEnroll', 'Direct Auto-Enrollment')}
            checked={formData.auto_enroll}
            onChange={(checked: boolean) => handleChange('auto_enroll', checked)}
          />
          <p className="text-xs theme-text-secondary pl-7 leading-relaxed">
            {t(
              'inviteDrawer.directAutoEnrollHelp',
              'When disabled, applicants enter the Pending Approvals queue with submitted photo and documents.'
            )}
          </p>
        </div>

        <DrawerFooter
          onCancel={handleClose}
          isSubmitting={submitting}
          autoSaveStatus={autoSaveStatus}
          lastSavedAt={lastSavedAt}
          saveLabel={
            isEditing
              ? t('inviteDrawer.updateLabel', 'Update Campaign')
              : t('inviteDrawer.createLabel', 'Generate Link & QR')
          }
          onSubmit={true}
        />
      </form>
    </DrawerContainer>
  );
}
