import React, { useState, useEffect, useMemo } from 'react';
import { fetchWithAuth } from '@/utils/authService';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { BuildingOfficeIcon, TeacherIcon } from '@/components/ui/Icons';
import CustomInput from '@/components/ui/CustomInput';
import CustomSelect from '@/components/ui/CustomSelect';
import { TeacherSelect } from '@/components/selectors';
import AddressPickerInput from '@/components/ui/AddressPickerInput';
import { createBranch, updateBranch } from '@/api/academy';
import { DrawerContainer, DrawerSection, DrawerFooter } from '@/components/layout';
import { branchCategoriesStore } from '@/utils/localStore';
import { useFormAutoSave } from '@/hooks';
import { useCampusStructureTranslation } from '../locales';
import type { BranchFormData, BranchFormProps } from './types';

export default function BranchForm({
  branch = null,
  editingBranch = null,
  onSaved,
  onCancel,
}: BranchFormProps) {
  const activeBranchData = branch || editingBranch;
  const { showToast } = useToast();
  const { t, formatNumber } = useCampusStructureTranslation();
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
      return {
        institution: defaultInstId,
        branch_name: activeBranchData.branch_name || activeBranchData.name || '',
        branch_code: activeBranchData.branch_code || activeBranchData.code || '',
        branch_type: activeBranchData.branch_type || 'MAIN_CAMPUS',
        in_charge_staff: activeBranchData.in_charge_staff || '',
        contact_phone: activeBranchData.contact_phone || '',
        contact_email: activeBranchData.contact_email || '',
        address: activeBranchData.address || '',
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
      branch_code: '',
      branch_type: 'MAIN_CAMPUS',
      in_charge_staff: '',
      contact_phone: '',
      contact_email: '',
      address: '',
      district: '',
      division: '',
      maps_location_query: '',
      is_active: true,
    };
  }, [activeBranchData, activeTenantId, currentInstitution]);

  const [formData, setFormData] = useState<BranchFormData>(initialValues);
  const [staffList, setStaffList] = useState<any[]>([]);
  const [loadingStaff, setLoadingStaff] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const storageKey = isEdit
    ? `branch_edit_${activeBranchData?.id}`
    : `branch_create_${formData.institution || 'default'}`;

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
    () => (Object.keys(initialValues) as Array<keyof BranchFormData>).some((k) => formData[k] !== initialValues[k]),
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
      if (isEdit && activeBranchData?.id) {
        await updateBranch(activeBranchData.id, payload);
        showToast(t('branchUpdated', 'Academic Branch updated successfully!'), 'success');
      } else {
        await createBranch(payload);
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
                  label={t('branchNameLabel', 'Branch Name')}
                  required
                  placeholder={t('branchNamePlaceholder', 'e.g. Uttara Main Campus, Mirpur Sub-Branch')}
                  value={formData.branch_name}
                  onChange={(val: string) => setFormData({ ...formData, branch_name: val })}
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
            value={{
              division: formData.division,
              district: formData.district,
              street_address: formData.address,
              coordinates: formData.maps_location_query,
            }}
            onChange={(addr: any) => {
              setFormData((prev) => ({
                ...prev,
                division: addr.division || '',
                district: addr.district || '',
                address: addr.street_address || addr.address || '',
                maps_location_query: addr.coordinates || addr.maps_location_query || '',
              }));
            }}
            title={t('locationTitle', 'Campus Location & Map')}
            subTitle={t('locationSub', 'Select division, district, address, or drop a map pin')}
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
