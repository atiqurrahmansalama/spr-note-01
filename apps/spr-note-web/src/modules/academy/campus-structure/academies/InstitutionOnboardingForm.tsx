import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircleIcon } from '@/components/ui/Icons';
import AutoSaveBadge from '@/components/ui/AutoSaveBadge';
import CustomButton from '@/components/ui/CustomButton';
import Stepper from '@/components/ui/Stepper';
import { DrawerContainer } from '@/components/layout';
import { getInstitutionCategories, registerInstitution } from '@/api/institutions';
import { useFormAutoSave } from '@/hooks';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { useTranslation } from '@/i18n';
import {
  getLocalizedValue,
  hasAnyLanguageContent,
  normalizeLocalizedValue,
} from '@/i18n/localizedEntity';
import '@/modules/admin/onboarding/locales';
import {
  CAMPUS_STRUCTURE_QUOTA_FIELDS,
  CampusStructureQuotaGroup,
  OnboardingHandoverSlip,
  OnboardingReviewStep,
  OnboardingSteps,
  type OnboardingValidationIssue,
} from './components';
import type {
  InstitutionCategoryOption,
  InstitutionCategoryRecord,
  InstitutionOnboardingFormData,
  InstitutionOnboardingFormProps,
  InstitutionOnboardingResult,
} from './types';

export { CAMPUS_STRUCTURE_QUOTA_FIELDS, CampusStructureQuotaGroup };

const FALLBACK_INSTITUTION_TYPES: InstitutionCategoryOption[] = [
  { value: 'MADRASA', label: 'Madrasa / Maktab' },
  { value: 'SCHOOL', label: 'General School' },
  { value: 'COLLEGE', label: 'College / Higher Secondary' },
  { value: 'COACHING', label: 'Coaching / Academy' },
  { value: 'OTHER', label: 'Other Educational Institution' },
];

const createInitialOnboardingForm = (): InstitutionOnboardingFormData => ({
  name: '',
  name_i18n: { en: '', bn: '', ar: '', ur: '' },
  bangla_name: '',
  institution_type: 'MADRASA',
  eiin_or_reg_no: '',
  established_date: '',
  phone: '',
  email: '',
  slug: '',
  logo_data: '',
  logo_name: '',
  logo_size: '',
  division: 'Dhaka',
  district: 'Dhaka',
  upazila_thana: 'Uttara',
  post_code: '',
  street_address: '',
  street_address_i18n: { en: '', bn: '', ar: '', ur: '' },
  address_i18n: { en: '', bn: '', ar: '', ur: '' },
  latitude: null,
  longitude: null,
  map_place_id: '',
  admin_name: '',
  admin_name_i18n: { en: '', bn: '', ar: '', ur: '' },
  admin_phone: '',
  admin_email: '',
  admin_password: '',
  preset_type: 'BOTH',
});

export default function InstitutionOnboardingForm({
  onSuccess,
  onCancel,
  isEmbedded = false,
}: InstitutionOnboardingFormProps) {
  const { t, language, isRTL, formatNumber } = useTranslation('onboarding');
  const { showToast } = useToast();
  const { switchInstitution, activeTenantId, availableInstitutions } = useTenant();

  const [step, setStep] = useState<number>(1);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitAttempted, setSubmitAttempted] = useState<boolean>(false);
  const [focusFieldKey, setFocusFieldKey] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [categories, setCategories] = useState<InstitutionCategoryOption[]>([]);
  const [completedResult, setCompletedResult] = useState<InstitutionOnboardingResult | null>(
    null
  );
  const [formData, setFormData] = useState<InstitutionOnboardingFormData>(
    createInitialOnboardingForm
  );

  const registrationNumberDisplay = useMemo(() => {
    const yr = new Date().getFullYear();
    const seq = (Array.isArray(availableInstitutions) ? availableInstitutions.length : 0) + 1;
    return `ACA-${yr}-${String(seq).padStart(4, '0')}`;
  }, [availableInstitutions]);

  const storageKey = `onboard_academy_${activeTenantId && activeTenantId !== 'ALL' ? activeTenantId : 'global'}_draft`;
  const { status: autoSaveStatus, lastSavedAt, clearDraft } = useFormAutoSave({
    formData,
    setFormData,
    storageKey,
    enabled: !completedResult,
  });

  const wizardSteps = useMemo(
    () => [
      {
        id: 1,
        label: t('steps.identityTitle', 'Identity & Contact'),
      },
      {
        id: 2,
        label: t('steps.locationTitle', 'Brand & Location'),
      },
      {
        id: 3,
        label: t('steps.adminTitle', 'Admin & Access'),
      },
      {
        id: 4,
        label: t('steps.reviewTitle', 'Review & Submit'),
      },
    ],
    [t]
  );

  // Scroll and focus exact field when user clicks Fix on final Review step
  useEffect(() => {
    if (!focusFieldKey) return;
    const timer = window.setTimeout(() => {
      const enInput = document.getElementById(`onboard-field-${focusFieldKey}-en`);
      const directEl = document.getElementById(`onboard-field-${focusFieldKey}`);
      const containerEl = document.querySelector(
        `[data-field-id="${focusFieldKey}"]`
      ) as HTMLElement | null;

      const focusTarget =
        (enInput as HTMLElement | null) ||
        (directEl as HTMLElement | null) ||
        (containerEl?.querySelector(
          'input:not([type="hidden"]), textarea, select, button'
        ) as HTMLElement | null) ||
        containerEl;

      if (focusTarget) {
        (containerEl || focusTarget).scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (typeof (focusTarget as any).focus === 'function') {
          (focusTarget as any).focus({ preventScroll: true });
        }
      }
      setFocusFieldKey(null);
    }, 90);
    return () => window.clearTimeout(timer);
  }, [step, focusFieldKey]);

  useEffect(() => {
    let active = true;
    const loadCats = async () => {
      try {
        const data = (await getInstitutionCategories()) as InstitutionCategoryRecord[];
        if (active && Array.isArray(data) && data.length > 0) {
          setCategories(
            data.map((c) => ({
              value: c.code,
              label: c.label_en || c.name || c.label || c.code,
            }))
          );
        }
      } catch {
        // fallback category list applies automatically
      }
    };
    loadCats();
    return () => {
      active = false;
    };
  }, []);

  const clearError = (field: string) => {
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: null }));
    }
  };

  const generateSlug = (name: string): string => {
    const clean = String(name || '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-');
    return clean || `inst-${Date.now().toString().slice(-6)}`;
  };

  const handleLocalizedAcademyNameChange = (val: any) => {
    const localized = normalizeLocalizedValue(val, language);
    const primaryName = localized.en || getLocalizedValue(localized, language) || '';
    const bnName = localized.bn || '';

    setFormData((prev) => {
      const slugSource = localized.en || primaryName;
      const shouldUpdateSlug =
        prev.slug === '' || prev.slug === generateSlug(prev.name);
      return {
        ...prev,
        name: primaryName,
        name_i18n: localized,
        bangla_name: bnName,
        slug:
          shouldUpdateSlug && /^[a-z0-9\s-]+$/i.test(slugSource)
            ? generateSlug(slugSource)
            : prev.slug,
      };
    });
    clearError('name');
  };

  const handleLocalizedAdminNameChange = (val: any) => {
    const localized = normalizeLocalizedValue(val, language);
    const primaryAdmin = localized.en || getLocalizedValue(localized, language) || '';
    setFormData((prev) => ({
      ...prev,
      admin_name: primaryAdmin,
      admin_name_i18n: localized,
    }));
    clearError('admin_name');
  };

  const validationIssues = useMemo<OnboardingValidationIssue[]>(() => {
    const issues: OnboardingValidationIssue[] = [];
    const s1Label = t('steps.identityTitle', 'Identity & Contact');
    const s2Label = t('steps.locationTitle', 'Brand & Location');
    const s3Label = t('steps.adminTitle', 'Admin & Access');

    if (!hasAnyLanguageContent(formData.name_i18n) && !formData.name.trim()) {
      issues.push({
        id: 'name',
        step: 1,
        stepLabel: s1Label,
        fieldKey: 'name',
        fieldLabel: t('fields.academyName', 'Academy Name'),
        message: t('validation.nameRequired', 'Academy name is required in at least one language.'),
      });
    }
    if (!formData.phone.trim()) {
      issues.push({
        id: 'phone',
        step: 1,
        stepLabel: s1Label,
        fieldKey: 'phone',
        fieldLabel: t('fields.officialPhone', 'Official Phone'),
        message: t('validation.phoneRequired', 'Official contact phone is required.'),
      });
    }
    if (formData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      issues.push({
        id: 'email',
        step: 1,
        stepLabel: s1Label,
        fieldKey: 'email',
        fieldLabel: t('fields.officialEmail', 'Official Email'),
        message: t('validation.emailInvalid', 'Please provide a valid email address.'),
      });
    }

    if (!formData.slug.trim()) {
      issues.push({
        id: 'slug',
        step: 2,
        stepLabel: s2Label,
        fieldKey: 'slug',
        fieldLabel: t('fields.tenantSlug', 'Unique Portal Slug'),
        message: t('validation.slugRequired', 'Portal URL slug identifier is required.'),
      });
    }
    if (!formData.division) {
      issues.push({
        id: 'division',
        step: 2,
        stepLabel: s2Label,
        fieldKey: 'division',
        fieldLabel: 'Division',
        message: t('validation.divisionRequired', 'Division selection is required.'),
      });
    }
    if (!formData.district) {
      issues.push({
        id: 'district',
        step: 2,
        stepLabel: s2Label,
        fieldKey: 'district',
        fieldLabel: 'District',
        message: t('validation.districtRequired', 'District selection is required.'),
      });
    }

    if (!hasAnyLanguageContent(formData.admin_name_i18n) && !formData.admin_name.trim()) {
      issues.push({
        id: 'admin_name',
        step: 3,
        stepLabel: s3Label,
        fieldKey: 'admin_name',
        fieldLabel: t('fields.adminName', 'Admin Full Name'),
        message: t('validation.adminNameRequired', 'Administrator full name is required.'),
      });
    }
    if (!formData.admin_phone.trim()) {
      issues.push({
        id: 'admin_phone',
        step: 3,
        stepLabel: s3Label,
        fieldKey: 'admin_phone',
        fieldLabel: t('fields.adminPhone', 'Admin Phone'),
        message: t('validation.adminPhoneRequired', 'Administrator phone number is required.'),
      });
    }
    if (!formData.admin_password || formData.admin_password.length < 6) {
      issues.push({
        id: 'admin_password',
        step: 3,
        stepLabel: s3Label,
        fieldKey: 'admin_password',
        fieldLabel: t('fields.adminPassword', 'Admin Login Password'),
        message: t('validation.adminPasswordMin', 'Password must be at least 6 characters.'),
      });
    }

    return issues;
  }, [formData, t]);

  // Zero blocking per-step guards: users move freely across steps and validate at final Review step
  const handleNext = () => {
    setStep((prev) => Math.min(4, prev + 1));
  };

  const handleBack = () => {
    setStep((prev) => Math.max(1, prev - 1));
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e?.preventDefault) e.preventDefault();
    setSubmitAttempted(true);
    if (validationIssues.length > 0) {
      const nextErrs: Record<string, string> = {};
      validationIssues.forEach((iss) => {
        nextErrs[iss.fieldKey] = iss.message;
      });
      setErrors(nextErrs);
      setStep(4);
      showToast(
        t('review.validationTitle', 'Incomplete or Invalid Information'),
        'warning'
      );
      return;
    }

    try {
      setIsSubmitting(true);
      setErrors({});

      const fullAddressParts = [
        formData.street_address,
        formData.upazila_thana,
        formData.district,
        formData.division,
      ].filter(Boolean);

      const payload = {
        ...formData,
        address: fullAddressParts.join(', '),
        address_i18n: formData.street_address_i18n || formData.address_i18n || {},
      };

      const response = await registerInstitution(payload);
      clearDraft();
      showToast(t('completed.toastSuccess', 'Academy onboarded successfully!'), 'success');
      if (response?.institution?.id && switchInstitution) {
        switchInstitution(String(response.institution.id));
      }
      setCompletedResult({
        institution: response?.institution || {
          name: formData.name,
          slug: formData.slug,
        },
        admin_user: response?.admin_user || {
          name: formData.admin_name,
          phone_number: formData.admin_phone,
          email: formData.admin_email,
        },
      });
      onSuccess?.(response);
    } catch (err: any) {
      const serverErrors =
        err?.response?.data || (typeof err?.data === 'object' ? err.data : {});
      if (typeof serverErrors === 'object' && Object.keys(serverErrors).length > 0) {
        const mappedErrors: Record<string, string> = {};
        Object.entries(serverErrors).forEach(([key, val]) => {
          mappedErrors[key] = Array.isArray(val) ? val.join(' ') : String(val);
        });
        setErrors(mappedErrors);

        if (
          mappedErrors.name ||
          mappedErrors.phone ||
          mappedErrors.institution_type ||
          mappedErrors.eiin_or_reg_no ||
          mappedErrors.email
        ) {
          setStep(1);
        } else if (
          mappedErrors.slug ||
          mappedErrors.division ||
          mappedErrors.district ||
          mappedErrors.upazila_thana ||
          mappedErrors.street_address ||
          mappedErrors.logo_data ||
          mappedErrors.logo_url
        ) {
          setStep(2);
        } else if (
          mappedErrors.admin_name ||
          mappedErrors.admin_phone ||
          mappedErrors.admin_email ||
          mappedErrors.admin_password ||
          mappedErrors.preset_type
        ) {
          setStep(3);
        }

        const firstKey = Object.keys(mappedErrors)[0];
        const readableMsg =
          mappedErrors.non_field_errors ||
          mappedErrors.error ||
          mappedErrors.detail ||
          `${firstKey ? firstKey.replace(/_/g, ' ') + ': ' : ''}${mappedErrors[firstKey]}`;
        showToast(readableMsg, 'error');
      } else {
        showToast(err?.message || 'Server error during onboarding. Please try again.', 'error');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStartAnother = () => {
    clearDraft();
    setCompletedResult(null);
    setStep(1);
    setErrors({});
    setFormData(createInitialOnboardingForm());
  };

  if (completedResult) {
    return (
      <OnboardingHandoverSlip
        completedResult={completedResult}
        formData={formData}
        isEmbedded={isEmbedded}
        onStartAnother={handleStartAnother}
        onCancel={onCancel}
        showToast={showToast}
        t={t}
      />
    );
  }

  const resolvedCategories = categories.length > 0 ? categories : FALLBACK_INSTITUTION_TYPES;

  const stepBody =
    step <= 3 ? (
      <OnboardingSteps
        step={step}
        formData={formData}
        setFormData={setFormData}
        errors={errors}
        clearError={clearError}
        categoryOptions={resolvedCategories}
        onLocalizedAcademyNameChange={handleLocalizedAcademyNameChange}
        onLocalizedAdminNameChange={handleLocalizedAdminNameChange}
        t={t}
      />
    ) : (
      <OnboardingReviewStep
        formData={formData}
        categoryOptions={resolvedCategories}
        registrationNumberDisplay={registrationNumberDisplay}
        validationIssues={validationIssues}
        submitAttempted={submitAttempted}
        showAdminSection={true}
        language={language}
        formatNumber={formatNumber}
        t={t}
        onJumpToStep={(s) => setStep(s)}
        onFixIssue={(issue) => {
          setStep(issue.step);
          setFocusFieldKey(issue.fieldKey);
        }}
      />
    );

  const footerActions = (
    <>
      <div>
        {step > 1 ? (
          <CustomButton
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleBack}
            disabled={isSubmitting}
          >
            {t('actions.back', 'Back')}
          </CustomButton>
        ) : onCancel ? (
          <CustomButton
            type="button"
            variant="secondary"
            size="sm"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            {t('actions.cancel', 'Cancel')}
          </CustomButton>
        ) : null}
      </div>

      <div className="ms-auto">
        {step < 4 ? (
          <CustomButton type="button" variant="primary" size="sm" onClick={handleNext}>
            {t('actions.next', 'Next')}
          </CustomButton>
        ) : (
          <CustomButton
            type="button"
            variant="primary"
            size="sm"
            icon={CheckCircleIcon}
            loading={isSubmitting}
            loadingText={t('actions.submitting', 'Creating Academy...')}
            onClick={handleSubmit}
          >
            {t('actions.complete', 'Complete Academy Onboarding')}
          </CustomButton>
        )}
      </div>
    </>
  );

  if (isEmbedded) {
    return (
      <DrawerContainer padding="none" spacing="normal">
        <div dir={isRTL ? 'rtl' : 'ltr'} className="@container w-full space-y-5 text-start">
          <div className="p-4 rounded-2xl theme-bg-app border-0 shrink-0 w-full space-y-3">
            <div className="flex items-center justify-between gap-2 flex-nowrap min-w-0">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold min-w-0 truncate">
                <span className="theme-text-secondary uppercase tracking-wider text-[10px] @[420px]:text-[11px] shrink-0">
                  {t('review.registrationNumber', 'Registration Number')}:
                </span>
                <span className="font-mono theme-accent truncate">{registrationNumberDisplay}</span>
              </span>
              <AutoSaveBadge
                status={autoSaveStatus}
                lastSavedAt={lastSavedAt}
                size="sm"
                variant="badge"
              />
            </div>
            <Stepper
              steps={wizardSteps}
              currentStep={step}
              onStepClick={(stepNum: number) => setStep(stepNum)}
              clickable={true}
              allowFutureClick={true}
              showStepNumbers={true}
              size="md"
            />
          </div>

          <div className="flex-1 w-full">{stepBody}</div>

          <div className="flex items-center justify-between gap-3 pt-3 w-full select-none border-0">
            {footerActions}
          </div>
        </div>
      </DrawerContainer>
    );
  }

  return (
    <div dir={isRTL ? 'rtl' : 'ltr'} className="@container w-full select-none space-y-5 text-start">
      {/* Admission-Style Top Progress Card */}
      <div className="theme-bg-surface rounded-3xl p-4 @[560px]:px-6 @[560px]:py-5 shadow-xs border-0 space-y-4">
        <div className="flex items-center justify-between gap-2 flex-nowrap min-w-0">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold min-w-0 truncate">
            <span className="theme-text-secondary uppercase tracking-wider text-[10px] @[420px]:text-[11px] shrink-0">
              {t('review.registrationNumber', 'Registration Number')}:
            </span>
            <span className="font-mono theme-accent truncate">{registrationNumberDisplay}</span>
          </span>
          <div className="ms-auto shrink-0">
            <AutoSaveBadge
              status={autoSaveStatus}
              lastSavedAt={lastSavedAt}
              size="sm"
              variant="badge"
            />
          </div>
        </div>

        <Stepper
          steps={wizardSteps}
          currentStep={step}
          onStepClick={(stepNum: number) => setStep(stepNum)}
          clickable={true}
          allowFutureClick={true}
          showStepNumbers={true}
          size="md"
        />
      </div>

      {/* Main Step Card */}
      <div className="theme-bg-surface rounded-3xl p-5 @[580px]:p-6 shadow-xs border-0">
        {stepBody}
      </div>

      {/* Admission-Style Bottom Navigation Bar */}
      <div className="theme-bg-surface rounded-3xl px-5 py-3.5 shadow-xs border-0 flex items-center justify-between gap-3">
        {footerActions}
      </div>
    </div>
  );
}
