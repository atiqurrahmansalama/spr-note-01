import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getCurrentInstitution,
  getInstitutionCategories,
  updateCurrentInstitution,
} from '@/api/institutions';
import { useTenant } from '@/context/TenantContext';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/i18n';
import {
  BANGLADESH_DISTRICTS_BY_DIVISION,
  BD_GEO_DATA,
} from '@/utils/bangladeshGeoData';
import type { AcademyCategory, AcademyProfileFormData } from '../types';

const FALLBACK_CATEGORIES: AcademyCategory[] = [
  { name: 'Madrasa / Maktab', code: 'MADRASA' },
  { name: 'General School', code: 'SCHOOL' },
  { name: 'College / Institute', code: 'COLLEGE' },
  { name: 'Coaching / Academy', code: 'COACHING' },
  { name: 'University / Higher Ed', code: 'UNIVERSITY' },
  { name: 'Other Educational Center', code: 'OTHER' },
];

const INITIAL_FORM_STATE: AcademyProfileFormData = {
  name: '',
  bangla_name: '',
  slug: '',
  institution_type: 'MADRASA',
  eiin_or_reg_no: '',
  established_date: '',
  logo_url: '',
  logo_data: '',
  phone: '',
  email: '',
  address: '',
  street_address: '',
  district: '',
  division: '',
  upazila_thana: '',
  postal_code: '',
  post_code: '',
  is_verified: true,
  is_active: true,
  created_at: '',
  updated_at: '',
};

function mapInstitutionToForm(inst: any): AcademyProfileFormData {
  return {
    id: inst?.id,
    name: inst?.name || '',
    name_i18n: inst?.name_i18n,
    bangla_name: inst?.bangla_name || '',
    slug: inst?.slug || '',
    institution_type: inst?.institution_type || 'MADRASA',
    eiin_or_reg_no: inst?.eiin_or_reg_no || '',
    established_date: inst?.established_date || '',
    logo_url: inst?.logo_url || inst?.logo_data || '',
    logo_data: inst?.logo_data || '',
    phone: inst?.phone || '',
    email: inst?.email || '',
    address: inst?.address || '',
    address_i18n: inst?.address_i18n,
    street_address: inst?.street_address || inst?.address || '',
    district: inst?.district || '',
    division: inst?.division || '',
    upazila_thana: inst?.upazila_thana || '',
    postal_code: inst?.postal_code || inst?.post_code || '',
    post_code: inst?.post_code || inst?.postal_code || '',
    is_verified: inst?.is_verified ?? true,
    is_active: inst?.is_active ?? true,
    created_at: inst?.created_at || '',
    updated_at: inst?.updated_at || '',
  };
}

export function useAcademyProfile() {
  const { showToast } = useToast();
  const { t } = useTranslation('academyProfile');
  const { currentInstitution, refreshInstitutions } = useTenant();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [categories, setCategories] = useState<AcademyCategory[]>([]);
  const [rawInstitution, setRawInstitution] = useState<any>(currentInstitution || null);
  const [formData, setFormData] = useState<AcademyProfileFormData>(INITIAL_FORM_STATE);
  const [snapshot, setSnapshot] = useState<AcademyProfileFormData>(INITIAL_FORM_STATE);

  const institutionKey = currentInstitution?.id || currentInstitution?.slug || 'default';

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [instRes, catsRes] = await Promise.allSettled([
        getCurrentInstitution(),
        getInstitutionCategories(),
      ]);

      if (catsRes.status === 'fulfilled' && Array.isArray(catsRes.value)) {
        setCategories(catsRes.value);
      }

      if (instRes.status === 'fulfilled' && instRes.value) {
        setRawInstitution(instRes.value);
        const mapped = mapInstitutionToForm(instRes.value);
        setFormData(mapped);
        setSnapshot(mapped);
      } else if (currentInstitution) {
        setRawInstitution(currentInstitution);
        const mapped = mapInstitutionToForm(currentInstitution);
        setFormData(mapped);
        setSnapshot(mapped);
      }
    } catch (err) {
      console.error('[useAcademyProfile] Failed loading institution profile:', err);
    } finally {
      setIsLoading(false);
    }
  }, [currentInstitution, institutionKey]);

  useEffect(() => {
    loadData();
    const handleUpdated = () => loadData();
    window.addEventListener('spr_institutions_updated', handleUpdated);
    return () => window.removeEventListener('spr_institutions_updated', handleUpdated);
  }, [loadData]);

  const handleFieldChange = useCallback(
    <K extends keyof AcademyProfileFormData>(field: K, value: AcademyProfileFormData[K]) => {
      setFormData((prev) => ({ ...prev, [field]: value }));
    },
    []
  );

  const handleDivisionChange = useCallback((division: string) => {
    setFormData((prev) => ({
      ...prev,
      division,
      district: '',
      upazila_thana: '',
    }));
  }, []);

  const handleDistrictChange = useCallback((district: string) => {
    setFormData((prev) => ({
      ...prev,
      district,
      upazila_thana: '',
    }));
  }, []);

  const handleLogoUpload = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      if (file.size > 2 * 1024 * 1024) {
        showToast(t('logoSizeWarning', 'Logo file size should be less than 2MB.'), 'warning');
        return;
      }

      const reader = new FileReader();
      reader.onload = (event) => {
        const base64 = String(event.target?.result || '');
        if (!base64) return;
        setFormData((prev) => ({
          ...prev,
          logo_url: base64,
          logo_data: base64,
        }));
        setIsEditing(true);
        showToast(t('logoSelectedInfo', 'Logo selected. Click Save Changes to apply.'), 'info');
      };
      reader.readAsDataURL(file);
    },
    [showToast, t]
  );

  const handleCancelEdit = useCallback(() => {
    setFormData(snapshot);
    setIsEditing(false);
  }, [snapshot]);

  const handleSave = useCallback(
    async (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      if (!formData.name?.trim()) {
        showToast(t('nameRequiredWarning', 'Institution Official Name is required.'), 'warning');
        return;
      }

      try {
        setIsSaving(true);
        const payload = {
          name: formData.name.trim(),
          bangla_name: formData.bangla_name?.trim() || '',
          slug: formData.slug?.trim() || undefined,
          institution_type: formData.institution_type,
          eiin_or_reg_no: formData.eiin_or_reg_no?.trim() || '',
          established_date: formData.established_date || null,
          logo_url: formData.logo_url || null,
          phone: formData.phone?.trim() || '',
          email: formData.email?.trim() || '',
          address: formData.address?.trim() || '',
          street_address: formData.street_address?.trim() || formData.address?.trim() || '',
          district: formData.district || '',
          division: formData.division || '',
          upazila_thana: formData.upazila_thana || '',
          postal_code: formData.postal_code?.trim() || '',
          post_code: formData.postal_code?.trim() || '',
        };

        const updated = await updateCurrentInstitution(payload);
        const mapped = mapInstitutionToForm({ ...formData, ...updated });
        setFormData(mapped);
        setSnapshot(mapped);
        setIsEditing(false);
        showToast(t('updateSuccess', 'Academy profile updated successfully!'), 'success');
        if (refreshInstitutions) {
          refreshInstitutions();
        }
      } catch (err: any) {
        console.error('[useAcademyProfile] Save failed:', err);
        showToast(err?.message || t('updateError', 'Failed to update academy profile.'), 'error');
      } finally {
        setIsSaving(false);
      }
    },
    [formData, refreshInstitutions, showToast, t]
  );

  const categoryOptions = useMemo(() => {
    const source = categories.length > 0 ? categories : FALLBACK_CATEGORIES;
    return source.map((item) => ({ label: item.name, value: item.code }));
  }, [categories]);

  const typeLabel = useMemo(() => {
    const match =
      categories.find((c) => c.code === formData.institution_type) ||
      FALLBACK_CATEGORIES.find((c) => c.code === formData.institution_type);
    return match?.name || formData.institution_type || 'Academy';
  }, [categories, formData.institution_type]);

  const availableDistricts = useMemo(
    () => (BANGLADESH_DISTRICTS_BY_DIVISION as Record<string, string[]>)[formData.division] || [],
    [formData.division]
  );

  const availableThanas = useMemo(() => {
    const divMap = (BD_GEO_DATA as Record<string, Record<string, string[]>>)[formData.division];
    return divMap?.[formData.district] || [];
  }, [formData.division, formData.district]);

  return {
    fileInputRef,
    isLoading,
    isEditing,
    setIsEditing,
    isSaving,
    rawInstitution,
    formData,
    loadData,
    refreshInstitutions,
    typeLabel,
    categoryOptions,
    availableDistricts,
    availableThanas,
    handleFieldChange,
    handleDivisionChange,
    handleDistrictChange,
    handleLogoUpload,
    handleCancelEdit,
    handleSave,
  };
}
