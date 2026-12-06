import React, { useEffect, useState } from 'react';
import { CheckCircleIcon } from '@/components/ui/Icons';
import CustomButton from '@/components/ui/CustomButton';
import Stepper from '@/components/ui/Stepper';
import { DrawerContainer } from '@/components/layout';
import { getInstitutionCategories, registerInstitution } from '@/api/institutions';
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
  OnboardingSteps,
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
  const { t, language } = useTranslation('onboarding');
  const { showToast } = useToast();
  const { switchInstitution } = useTenant();

  const [step, setStep] = useState<number>(1);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [categories, setCategories] = useState<InstitutionCategoryOption[]>([]);
  const [completedResult, setCompletedResult] = useState<InstitutionOnboardingResult | null>(
    null
  );
  const [formData, setFormData] = useState<InstitutionOnboardingFormData>(
    createInitialOnboardingForm
  );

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

  const validateStep = (currentStep: number): boolean => {
    const errs: Record<string, string> = {};
    if (currentStep === 1) {
      if (!hasAnyLanguageContent(formData.name_i18n) && !formData.name.trim()) {
        errs.name = t(
          'validation.nameRequired',
          'Academy name is required in at least one language.'
        );
      }
      if (!formData.phone.trim()) {
        errs.phone = t('validation.phoneRequired', 'Official contact phone is required.');
      }
      if (formData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
        errs.email = t('validation.emailInvalid', 'Please provide a valid email address.');
      }
    } else if (currentStep === 2) {
      if (!formData.slug.trim()) {
        errs.slug = t('validation.slugRequired', 'Portal URL slug identifier is required.');
      }
      if (!formData.division) {
        errs.division = t('validation.divisionRequired', 'Division selection is required.');
      }
      if (!formData.district) {
        errs.district = t('validation.districtRequired', 'District selection is required.');
      }
    } else if (currentStep === 3) {
      if (!hasAnyLanguageContent(formData.admin_name_i18n) && !formData.admin_name.trim()) {
        errs.admin_name = t(
          'validation.adminNameRequired',
          'Administrator full name is required.'
        );
      }
      if (!formData.admin_phone.trim()) {
        errs.admin_phone = t(
          'validation.adminPhoneRequired',
          'Administrator phone number is required.'
        );
      }
      if (!formData.admin_password || formData.admin_password.length < 6) {
        errs.admin_password = t(
          'validation.adminPasswordMin',
          'Password must be at least 6 characters.'
        );
      }
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleNext = () => {
    if (validateStep(step)) {
      setStep((prev) => Math.min(3, prev + 1));
    }
  };

  const handleBack = () => {
    setStep((prev) => Math.max(1, prev - 1));
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e?.preventDefault) e.preventDefault();
    if (!validateStep(3)) return;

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

  return (
    <DrawerContainer padding={isEmbedded ? 'none' : 'normal'} spacing="normal">
      <div className="@container w-full space-y-6 text-left rtl:text-right">
        <div className="p-4 rounded-2xl theme-bg-app border-0 shrink-0 max-w-2xl mx-auto w-full">
          <Stepper
            steps={[
              {
                id: 1,
                label: t('steps.identityTitle', 'Identity & Contact'),
                description: t('steps.identityDesc', 'Academy Details'),
              },
              {
                id: 2,
                label: t('steps.locationTitle', 'Brand & Location'),
                description: t('steps.locationDesc', 'Portal Slug & Map'),
              },
              {
                id: 3,
                label: t('steps.adminTitle', 'Admin & Access'),
                description: t('steps.adminDesc', 'Credentials & Setup'),
              },
            ]}
            currentStep={step}
            onStepClick={(stepNum: number) => {
              if (stepNum < step) setStep(stepNum);
            }}
            clickable={true}
          />
        </div>

        <div className="flex-1 w-full max-w-2xl mx-auto">
          <OnboardingSteps
            step={step}
            formData={formData}
            setFormData={setFormData}
            errors={errors}
            clearError={clearError}
            categoryOptions={
              categories.length > 0 ? categories : FALLBACK_INSTITUTION_TYPES
            }
            onLocalizedAcademyNameChange={handleLocalizedAcademyNameChange}
            onLocalizedAdminNameChange={handleLocalizedAdminNameChange}
            t={t}
          />
        </div>

        <div className="flex items-center justify-between gap-3 pt-3 max-w-2xl mx-auto w-full select-none border-0">
          <CustomButton
            type="button"
            variant="sub"
            size="sm"
            onClick={step === 1 ? onCancel : handleBack}
            disabled={isSubmitting}
          >
            {step === 1 ? t('actions.cancel', 'Cancel') : t('actions.back', 'Back')}
          </CustomButton>

          {step < 3 ? (
            <CustomButton type="button" variant="primary" size="sm" onClick={handleNext}>
              {t('actions.continue', 'Continue')}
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
      </div>
    </DrawerContainer>
  );
}
