import React, { useState, useEffect, useMemo } from 'react';
import { fetchWithAuth } from '@/utils/authService';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { BuildingOfficeIcon, TeacherIcon } from '@/components/ui/Icons';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import { TeacherSelect } from '@/components/selectors';
import AddressPickerInput from '@/components/ui/AddressPickerInput';
import { createBranch, updateBranch } from '@/api/academy';
import { DrawerContainer, DrawerSection, DrawerFooter } from '@/components/layout';
import { branchCategoriesStore } from '@/utils/localStore';
import { useFormAutoSave } from '@/hooks';
import { useCampusStructureTranslation } from '../locales';
import { getLocalizedValue, normalizeLocalizedValue } from '@/i18n/localizedEntity';
import type { BranchFormData, BranchFormProps } from './types';

function resolveBranchI18nStoreKey(tenantId: string | number | null | undefined): string {
  return `spr_branch_i18n_${tenantId && tenantId !== 'ALL' ? String(tenantId) : 'default'}_v1`;
}

export function getBranchLocalizedMap(
  tenantId: string | number | null | undefined,
  branchId: string | number | undefined | null
): Record<string, string> | null {
  if (!branchId) return null;
  try {
    const raw = localStorage.getItem(resolveBranchI18nStoreKey(tenantId));
    if (!raw) return null;
    const map = JSON.parse(raw);
    return map?.[String(branchId)] || null;
  } catch {
    return null;
  }
}

function saveBranchLocalizedMap(
  tenantId: string | number | null | undefined,
  branchId: string | number | undefined | null,
  nameI18n: Record<string, string>
) {
  if (!branchId) return;
  try {
    const key = resolveBranchI18nStoreKey(tenantId);
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : {};
    parsed[String(branchId)] = nameI18n;
    localStorage.setItem(key, JSON.stringify(parsed));
  } catch {
    // ignore storage errors
  }
}

export default function BranchForm({
  branch = null,
  editingBranch = null,
  onSaved,
  onCancel,
}: BranchFormProps) {
  const activeBranchData = branch || editingBranch;
  const { showToast } = useToast();
  const { t, formatNumber, language } = useCampusStructureTranslation();
  const { activeTenantId, institutions, isMultiTenantAdmin, currentInstitution } = useTenant();
  const isEdit = Boolean(activeBranchData?.id);

  const buildCategoryOptions = (tenantId: string | number | null | undefined) => {
    const tid = tenantId != null ? String(tenantId) : undefined;
    return branchCategoriesStore
      .getCategories(tid)
      .filter((c) => c.is_active !== false)
      .map((c) => ({ value: c.code, label: c.name }));
  };

  const [branchTypeOptions, setBranchTypeOptions] = useState(() =>
    buildCategoryOptions(activeTenantId)
  );

  useEffect(() => {
    const handleUpdate = () => {
      setBranchTypeOptions(buildCategoryOptions(activeTenantId));
    };
    handleUpdate();
    window.addEventListener('spr_branch_categories_updated', handleUpdate);
    window.addEventListener('spr_tenant_changed', handleUpdate);
    return () => {
      window.removeEventListener('spr_branch_categories_updated', handleUpdate);
      window.removeEventListener('spr_tenant_changed', handleUpdate);
    };
  }, [activeTenantId]);

  const initialValues = useMemo<BranchFormData>(() => {
    const defaultInstId =
      activeBranchData?.institution ||
      (activeTenantId !== 'ALL' ? activeTenantId : '') ||
      currentInstitution?.id ||
      '';

    if (activeBranchData) {
      const storedI18n =
        activeBranchData.branch_name_i18n ||
        getBranchLocalizedMap(activeTenantId, activeBranchData.id);
      const rawName = activeBranchData.branch_name || activeBranchData.name || '';
      const resolvedNameI18n = normalizeLocalizedValue(storedI18n || rawName, language);
      return {
        institution: defaultInstId,
        branch_name: rawName,
        branch_name_i18n: resolvedNameI18n,
        branch_code: activeBranchData.branch_code || activeBranchData.code || '',
        branch_type: activeBranchData.branch_type || 'MAIN_CAMPUS',
        in_charge_staff: activeBranchData.in_charge_staff || '',
        contact_phone: activeBranchData.contact_phone || '',
        contact_email: activeBranchData.contact_email || '',
        address: activeBranchData.address || '',
        address_i18n: normalizeLocalizedValue(activeBranchData.address || '', language),
        district: activeBranchData.district || '',
        division: activeBranchData.division || '',
        maps_location_query: activeBranchData.address
          ? `${activeBranchData.address}, ${activeBranchData.district || ''}`
          : '',
        is_active: activeBranchData.is_active ?? true,
      };
    }

    return {
      institution: defaultInstId,
      branch_name: '',
      branch_name_i18n: { en: '', bn: '', ar: '', ur: '' },
      branch_code: '',
      branch_type: 'MAIN_CAMPUS',
      in_charge_staff: '',
      contact_phone: '',
      contact_email: '',
      address: '',
      address_i18n: { en: '', bn: '', ar: '', ur: '' },
      district: '',
      division: '',
      maps_location_query: '',
      is_active: true,
    };
  }, [activeBranchData, activeTenantId, currentInstitution, language]);

  const [formData, setFormData] = useState<BranchFormData>(initialValues);
  const [staffList, setStaffList] = useState<any[]>([]);
  const [loadingStaff, setLoadingStaff] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const scopedTenantKey = activeTenantId && activeTenantId !== 'ALL' ? String(activeTenantId) : 'default';
  const storageKey = isEdit
    ? `branch_${scopedTenantKey}_edit_${activeBranchData?.id}`
    : `branch_${scopedTenantKey}_create_${formData.institution || 'default'}`;

  const { status: autoSaveStatus, lastSavedAt, clearDraft } = useFormAutoSave({
    formData,
    setFormData,
    storageKey,
    enabled: true,
  });

  useEffect(() => {
    setFormData(initialValues);
  }, [initialValues]);

  useEffect(() => {
    const loadStaff = async () => {
      setLoadingStaff(true);
      try {
        const res = await fetchWithAuth('/api/v1/staff/');
        if (res.ok) {
          const data = await res.json();
          const list = Array.isArray(data) ? data : data.results || [];
          setStaffList(list.filter((s: any) => !s.is_deleted && s.is_active));
        }
      } catch {
        // non-blocking
      } finally {
        setLoadingStaff(false);
      }
    };
    loadStaff();
  }, []);

  const selectedInst = useMemo(() => {
    if (formData.institution) {
      return (
        institutions.find((i: any) => String(i.id) === String(formData.institution)) ||
        currentInstitution
      );
    }
    return currentInstitution;
  }, [formData.institution, institutions, currentInstitution]);

  const branchQuotaLimit = selectedInst?.max_branches || 1;
  const currentBranchCount = selectedInst?.total_branches_count || 0;
  const isQuotaReached = !isEdit && currentBranchCount >= branchQuotaLimit && !isMultiTenantAdmin;

  const isDirty = useMemo(
    () => JSON.stringify(formData) !== JSON.stringify(initialValues),
    [formData, initialValues]
  );

  const isFormValid = formData.branch_name.trim().length > 0;
  const canSave = isDirty && isFormValid && !submitting && !isQuotaReached;

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e?.preventDefault) e.preventDefault();
    if (isQuotaReached) {
      showToast(
        t('branchQuotaTitle', `Branch quota limit (${branchQuotaLimit}) reached.`, {
          current: formatNumber(currentBranchCount),
          max: formatNumber(branchQuotaLimit),
        }),
        'error'
      );
      return;
    }
    if (!formData.branch_name.trim()) {
      showToast(t('branchNameRequired', 'Branch Name is required.'), 'warning');
      return;
    }

    const targetInstId =
      formData.institution ||
      (activeTenantId !== 'ALL' ? activeTenantId : '') ||
      currentInstitution?.id ||
      (institutions[0]?.id ? String(institutions[0].id) : undefined);

    setSubmitting(true);
    const payload = {
      institution: targetInstId || undefined,
      branch_name: formData.branch_name.trim(),
      branch_code: formData.branch_code.trim().toUpperCase(),
      branch_type: formData.branch_type,
      in_charge_staff: formData.in_charge_staff || null,
      contact_phone: formData.contact_phone.trim(),
      contact_email: formData.contact_email.trim(),
      address: formData.address.trim(),
      district: formData.district || '',
      division: formData.division || '',
      is_active: formData.is_active,
    };

    try {
      let savedRecord: any = null;
      if (isEdit && activeBranchData?.id) {
        savedRecord = await updateBranch(activeBranchData.id, payload);
        saveBranchLocalizedMap(activeTenantId, activeBranchData.id, formData.branch_name_i18n);
        showToast(t('branchUpdated', 'Academic Branch updated successfully!'), 'success');
      } else {
        savedRecord = await createBranch(payload);
        saveBranchLocalizedMap(activeTenantId, savedRecord?.id, formData.branch_name_i18n);
        showToast(t('branchCreated', 'Academic Branch registered successfully!'), 'success');
      }
      clearDraft();
      window.dispatchEvent(new CustomEvent('spr_branches_updated'));
      onSaved?.();
    } catch (err: any) {
      showToast(err?.message || t('branchSaveError', 'Failed to save branch.'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DrawerContainer padding="none" spacing="normal">
      <form onSubmit={handleSubmit} className="space-y-6 pt-2">
        {isQuotaReached && (
          <div className="p-4 rounded-2xl bg-amber-500/15 border-0 text-amber-600 dark:text-amber-400 text-xs flex items-start gap-2.5 animate-fade-in">
            <BuildingOfficeIcon className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                {t('branchQuotaTitle', `Branch Quota Limit Reached (${currentBranchCount}/${branchQuotaLimit})`, {
                  current: formatNumber(currentBranchCount),
                  max: formatNumber(branchQuotaLimit),
                })}
              </p>
              <p className="opacity-90 text-[11px] mt-0.5">
                {t(
                  'branchQuotaDesc',
                  `This academy has allocated all ${branchQuotaLimit} allowed branch campuses. Update the academy quota limit to add more branches.`,
                  { max: formatNumber(branchQuotaLimit) }
                )}
              </p>
            </div>
          </div>
        )}

        {/* Section 1: Campus Information */}
        <DrawerSection
          title={t('sectionCampusInfo', 'Campus Information')}
          icon={BuildingOfficeIcon}
          className="pt-1"
        >
          <div className="@container">
            <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
              <div className="@[480px]:col-span-2">
                <CustomInput
                  multiLanguage={true}
                  label={t('branchNameLabel', 'Branch Name')}
                  required
                  placeholder={t('branchNamePlaceholder', 'e.g. Uttara Main Campus, Mirpur Sub-Branch')}
                  value={formData.branch_name_i18n}
                  onChange={(val: any) => {
                    const map = normalizeLocalizedValue(val, language);
                    const primary = map.en || getLocalizedValue(map, language) || '';
                    setFormData((prev) => ({
                      ...prev,
                      branch_name: primary,
                      branch_name_i18n: map,
                    }));
                  }}
                />
              </div>

              <div>
                <CustomInput
                  label={t('branchCodeLabel', 'Branch Code')}
                  placeholder={t('branchCodePlaceholder', 'e.g. UTT-01')}
                  value={formData.branch_code}
                  onChange={(val: string) =>
                    setFormData({ ...formData, branch_code: val.toUpperCase() })
                  }
                />
              </div>

              <div>
                <CustomSelect
                  label={t('branchTypeLabel', 'Campus Category')}
                  options={branchTypeOptions}
                  value={formData.branch_type}
                  onChange={(val: any) => setFormData({ ...formData, branch_type: String(val) })}
                  placeholder={t('branchTypePlaceholder', 'Select Campus Type')}
                />
              </div>
            </div>
          </div>
        </DrawerSection>

        {/* Section 2: Location & Map */}
        <div className="pt-1">
          <AddressPickerInput
            multiLanguageStreet={true}
            value={{
              division: formData.division,
              district: formData.district,
              street_address: formData.address,
              street_address_i18n: formData.address_i18n,
              coordinates: formData.maps_location_query,
            }}
            onChange={(addr: any) => {
              setFormData((prev) => ({
                ...prev,
                division: addr.division || '',
                district: addr.district || '',
                address: addr.street_address || addr.address || '',
                address_i18n: addr.street_address_i18n || prev.address_i18n,
                maps_location_query: addr.coordinates || addr.maps_location_query || '',
              }));
            }}
            title={t('locationTitle', 'Campus Location & Map')}
            showUpazila={true}
            showPostCode={true}
          />
        </div>

        {/* Section 3: Leadership & Contact */}
        <DrawerSection
          title={t('sectionLeadership', 'Leadership & Contact')}
          icon={TeacherIcon}
        >
          <div className="@container">
            <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
              <div className="@[480px]:col-span-2">
                <TeacherSelect
                  label={t('inChargeLabel', 'Campus In-Charge')}
                  teachers={staffList}
                  value={formData.in_charge_staff}
                  onChange={(val: any) =>
                    setFormData({ ...formData, in_charge_staff: val || '' })
                  }
                  allowAll={true}
                  allLabel={t('inChargeAllLabel', 'No Staff Assigned')}
                  placeholder={t('inChargePlaceholder', 'Assign Staff In-Charge')}
                  disabled={loadingStaff}
                />
              </div>

              <div>
                <CustomInput
                  type="phone"
                  label={t('contactPhoneLabel', 'Contact Phone')}
                  placeholder="e.g. 01711223344"
                  value={formData.contact_phone}
                  onChange={(val: string) => setFormData({ ...formData, contact_phone: val })}
                />
              </div>

              <div>
                <CustomInput
                  type="email"
                  label={t('contactEmailLabel', 'Contact Email')}
                  placeholder="e.g. campus@institution.edu"
                  value={formData.contact_email}
                  onChange={(val: string) => setFormData({ ...formData, contact_email: val })}
                />
              </div>
            </div>
          </div>
        </DrawerSection>

        <DrawerFooter
          onCancel={onCancel}
          isSubmitting={submitting}
          isSaveDisabled={!canSave}
          autoSaveStatus={autoSaveStatus}
          lastSavedAt={lastSavedAt}
          saveLabel={
            isEdit ? t('saveChanges', 'Save Changes') : t('registerBranch', 'Register Branch')
          }
          onSubmit={true}
        />
      </form>
    </DrawerContainer>
  );
}
