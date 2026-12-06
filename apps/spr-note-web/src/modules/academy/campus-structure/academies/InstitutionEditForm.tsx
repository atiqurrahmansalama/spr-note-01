import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircleIcon } from '@/components/ui/Icons';
import CustomButton from '@/components/ui/CustomButton';
import Stepper from '@/components/ui/Stepper';
import { DrawerContainer } from '@/components/layout';
import { getInstitutionCategories, updateInstitution } from '@/api/institutions';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/i18n';
import {
  getLocalizedValue,
  hasAnyLanguageContent,
  normalizeLocalizedValue,
} from '@/i18n/localizedEntity';
import '@/modules/admin/onboarding/locales';
import { CampusStructureQuotaGroup, OnboardingSteps } from './components';
import { useCampusStructureTranslation } from '../locales';
import type {
  CampusQuotaKey,
  InstitutionCategoryOption,
  InstitutionCategoryRecord,
  InstitutionEditFormProps,
  InstitutionOnboardingFormData,
} from './types';

const FALLBACK_CATEGORY_OPTIONS: InstitutionCategoryOption[] = [
  { value: 'MADRASA', label: 'Madrasa / Maktab' },
  { value: 'SCHOOL', label: 'General School' },
  { value: 'COLLEGE', label: 'College / Higher Secondary' },
  { value: 'COACHING', label: 'Coaching / Academy' },
  { value: 'OTHER', label: 'Other Educational Institution' },
];

type InstitutionEditStepFormData = InstitutionOnboardingFormData & {
  address: string;
  max_institutions: number;
  max_branches: number;
  max_departments: number;
};

export default function InstitutionEditForm({
  institution,
  onSuccess,
  onCancel,
  showStructureQuotas = false,
}: InstitutionEditFormProps) {
  const { showToast } = useToast();
  const { t: tOnboard, language } = useTranslation('onboarding');
  const { t: tCampus } = useCampusStructureTranslation();

  const initialValues = useMemo<InstitutionEditStepFormData>(() => {
    const rawNameI18n =
      institution?.name_i18n && Object.keys(institution.name_i18n).length > 0
        ? institution.name_i18n
        : {
            en: institution?.name || '',
            bn: institution?.bangla_name || institution?.name_local || '',
          };
    const nameI18n = normalizeLocalizedValue(rawNameI18n, language);

    const rawAddrI18n =
      institution?.address_i18n && Object.keys(institution.address_i18n).length > 0
        ? institution.address_i18n
        : { en: institution?.street_address || institution?.address || '' };
    const addrI18n = normalizeLocalizedValue(rawAddrI18n, language);

    return {
      name: institution?.name || nameI18n.en || '',
      name_i18n: nameI18n,
      bangla_name: institution?.bangla_name || nameI18n.bn || institution?.name_local || '',
      institution_type: institution?.institution_type || 'MADRASA',
      eiin_or_reg_no: institution?.eiin_or_reg_no || '',
      phone: institution?.phone || '',
      email: institution?.email || '',
      slug: institution?.slug || '',
      logo_data: institution?.logo_data || institution?.logo_url || '',
      logo_name: institution?.logo_name || '',
      logo_size: institution?.logo_size || '',
      division: institution?.division || '',
      district: institution?.district || '',
      upazila_thana: institution?.upazila_thana || '',
      post_code: institution?.post_code || institution?.postal_code || '',
      street_address: institution?.street_address || institution?.address || '',
      street_address_i18n: addrI18n,
      address_i18n: addrI18n,
      address: institution?.address || institution?.street_address || '',
      latitude: institution?.latitude ?? null,
      longitude: institution?.longitude ?? null,
      map_place_id: institution?.map_place_id || '',
      admin_name: '',
      admin_name_i18n: { en: '', bn: '', ar: '', ur: '' },
      admin_phone: '',
      admin_email: '',
      admin_password: '',
      preset_type: 'BOTH',
      max_institutions: Number(institution?.max_institutions) || 1,
      max_branches: Number(institution?.max_branches) || 1,
      max_departments: Number(institution?.max_departments) || 1,
    };
  }, [institution, language]);

  const [step, setStep] = useState<number>(1);
  const [formData, setFormData] = useState<InstitutionEditStepFormData>(initialValues);
  const [categoryOptions, setCategoryOptions] = useState<InstitutionCategoryOption[]>(
    FALLBACK_CATEGORY_OPTIONS
  );
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [submitting, setSubmitting] = useState<boolean>(false);

  const totalSteps = showStructureQuotas ? 3 : 2;

  useEffect(() => {
    setFormData(initialValues);
    setStep(1);
    setErrors({});
  }, [initialValues]);

  useEffect(() => {
    let active = true;
    const loadCategories = async () => {
      try {
        const list = (await getInstitutionCategories()) as InstitutionCategoryRecord[];
        if (!active || !Array.isArray(list) || list.length === 0) return;
        setCategoryOptions(
          list.map((cat) => ({
            value: cat.code,
            label: cat.label_en || cat.name || cat.label || cat.code,
          }))
        );
      } catch {
        // Fallback options already initialized cleanly
      }
    };
    loadCategories();
    return () => {
      active = false;
    };
  }, []);

  const clearError = (field: string) => {
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: null }));
    }
  };

  const handleLocalizedAcademyNameChange = (val: any) => {
    const localized = normalizeLocalizedValue(val, language);
    const primaryName = localized.en || getLocalizedValue(localized, language) || '';
    const bnName = localized.bn || '';
    setFormData((prev) => ({
      ...prev,
      name: primaryName,
      name_i18n: localized,
      bangla_name: bnName,
    }));
    clearError('name');
  };

  const validateStep = (targetStep: number): boolean => {
    const nextErrs: Record<string, string> = {};
    if (targetStep === 1) {
      if (!hasAnyLanguageContent(formData.name_i18n) && !formData.name.trim()) {
        nextErrs.name = tOnboard(
          'validation.nameRequired',
          'Academy name is required in at least one language.'
        );
      }
      if (formData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
        nextErrs.email = tOnboard('validation.emailInvalid', 'Please provide a valid email address.');
      }
    } else if (targetStep === 2) {
      if (!formData.slug.trim()) {
        nextErrs.slug = tOnboard('validation.slugRequired', 'Portal URL slug identifier is required.');
      }
    }
    setErrors(nextErrs);
    return Object.keys(nextErrs).length === 0;
  };

  const isDirty = useMemo(() => {
    return JSON.stringify(formData) !== JSON.stringify(initialValues);
  }, [formData, initialValues]);

  const isFormValid =
    hasAnyLanguageContent(formData.name_i18n) || formData.name.trim().length > 0;
  const canSave = isDirty && isFormValid && !submitting && Boolean(institution?.id);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e?.preventDefault) e.preventDefault();
    if (!institution?.id) return;
    if (!validateStep(1) || !validateStep(2)) return;

    setSubmitting(true);
    try {
      const addressParts = [
        formData.street_address,
        formData.upazila_thana,
        formData.district,
        formData.division,
      ].filter(Boolean);

      const payload: Record<string, any> = {
        name: formData.name.trim(),
        name_i18n: formData.name_i18n,
        bangla_name: formData.bangla_name.trim(),
        slug: formData.slug.trim(),
        institution_type: formData.institution_type,
        eiin_or_reg_no: formData.eiin_or_reg_no.trim(),
        phone: formData.phone.trim(),
        email: formData.email.trim(),
        division: formData.division,
        district: formData.district,
        upazila_thana: formData.upazila_thana,
        post_code: formData.post_code,
        postal_code: formData.post_code,
        street_address: formData.street_address.trim(),
        address: addressParts.join(', ') || formData.address.trim(),
        address_i18n: formData.street_address_i18n || formData.address_i18n || {},
        latitude: formData.latitude,
        longitude: formData.longitude,
        map_place_id: formData.map_place_id,
      };

      if (formData.logo_data !== initialValues.logo_data) {
        if (formData.logo_data) {
          payload.logo_data = formData.logo_data;
          payload.logo_url = formData.logo_data;
        } else {
          payload.logo_data = '';
          payload.logo_url = '';
        }
      }

      if (showStructureQuotas) {
        payload.max_institutions = Number(formData.max_institutions) || 1;
        payload.max_branches = Number(formData.max_branches) || 1;
        payload.max_departments = Number(formData.max_departments) || 1;
      }

      const updated = await updateInstitution(institution.id, payload);
      showToast(tCampus('academyUpdatedSuccess', 'Academy profile updated successfully!'), 'success');
      window.dispatchEvent(new CustomEvent('spr_institutions_updated'));
      onSuccess?.(updated);
    } catch (err: any) {
      showToast(err?.message || 'Failed to update academy profile.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const stepperSteps = useMemo(() => {
    const base = [
      {
        id: 1,
        label: tOnboard('steps.identityTitle', 'Identity & Contact'),
        description: tOnboard('steps.identityDesc', 'Academy Details'),
      },
      {
        id: 2,
        label: tOnboard('steps.locationTitle', 'Brand & Location'),
        description: tOnboard('steps.locationDesc', 'Portal Slug & Map'),
      },
    ];
    if (showStructureQuotas) {
      base.push({
        id: 3,
        label: tCampus('hubTitle', 'Campus Structure'),
        description: tCampus('tabAcademies', 'Capacity Quotas'),
      });
    }
    return base;
  }, [showStructureQuotas, tCampus, tOnboard]);

  return (
    <DrawerContainer padding="none" spacing="normal">
      <div className="@container w-full space-y-6 text-left rtl:text-right">
        {/* Stepper Header Surface Matching Onboarding Wizard */}
        <div className="p-4 rounded-2xl theme-bg-app border-0 shrink-0 max-w-2xl mx-auto w-full">
          <Stepper
            steps={stepperSteps}
            currentStep={step}
            onStepClick={(stepNum: number) => {
              if (stepNum <= totalSteps) setStep(stepNum);
            }}
            clickable={true}
            allowFutureClick={true}
          />
        </div>

        {/* Form Body */}
        <div className="flex-1 w-full max-w-2xl mx-auto">
          {step <= 2 ? (
            <OnboardingSteps
              step={step}
              formData={formData}
              setFormData={
                setFormData as React.Dispatch<React.SetStateAction<InstitutionOnboardingFormData>>
              }
              errors={errors}
              clearError={clearError}
              categoryOptions={categoryOptions}
              onLocalizedAcademyNameChange={handleLocalizedAcademyNameChange}
              onLocalizedAdminNameChange={() => {}}
              t={tOnboard}
            />
          ) : (
            <div className="animate-fade-in">
              <CampusStructureQuotaGroup
                values={{
                  max_institutions: formData.max_institutions,
                  max_branches: formData.max_branches,
                  max_departments: formData.max_departments,
                }}
                onChange={(key: CampusQuotaKey, val: number) =>
                  setFormData((prev) => ({ ...prev, [key]: val }))
                }
              />
            </div>
          )}
        </div>

        {/* Borderless Footer Navigation & Save Bar */}
        <div className="flex items-center justify-between gap-3 pt-3 max-w-2xl mx-auto w-full select-none border-0">
          <CustomButton
            type="button"
            variant="sub"
            size="sm"
            onClick={step === 1 ? onCancel : () => setStep((prev) => Math.max(1, prev - 1))}
            disabled={submitting}
          >
            {step === 1 ? tCampus('cancel', 'Cancel') : tOnboard('actions.back', 'Back')}
          </CustomButton>

          <div className="flex items-center gap-2">
            {step < totalSteps && (
              <CustomButton
                type="button"
                variant={canSave ? 'sub' : 'primary'}
                size="sm"
                onClick={() => {
                  if (validateStep(step)) {
                    setStep((prev) => Math.min(totalSteps, prev + 1));
                  }
                }}
                disabled={submitting}
              >
                {tOnboard('actions.continue', 'Continue')}
              </CustomButton>
            )}

            {(step === totalSteps || canSave) && (
              <CustomButton
                type="button"
                variant="primary"
                size="sm"
                icon={CheckCircleIcon}
                loading={submitting}
                loadingText={tCampus('savingChanges', 'Saving Changes...')}
                disabled={!canSave}
                onClick={handleSubmit}
              >
                {tCampus('saveChanges', 'Save Changes')}
              </CustomButton>
            )}
          </div>
        </div>
      </div>
    </DrawerContainer>
  );
}
