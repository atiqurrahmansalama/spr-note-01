import React, { useState, useEffect } from 'react';
import CustomInput from '@/components/ui/custom-input';
import BranchSelect from '@/components/selectors/BranchSelect';
import TeacherSelect from '@/components/selectors/TeacherSelect';
import { BuildingOfficeIcon } from '@/components/ui/Icons';
import { DrawerContainer, DrawerFooter } from '@/components/layout';
import {
  createResidentialBuilding,
  updateResidentialBuilding,
} from '@/api/residential';
import { useTenant } from '@/context/TenantContext';
import { useToast } from '@/context/ToastContext';
import { useFormAutoSave } from '@/hooks';
import { useResidentialTranslation } from '../locales';
import type { ResidentialBuilding } from '@/types/residential';

export interface ResidentialBuildingDrawerProps {
  building?: ResidentialBuilding | null;
  onSaveSuccess?: () => void;
  onCancel?: () => void;
}

export interface BuildingFormData {
  name: string;
  code: string;
  branch: string;
  total_floors: number;
  warden: string | null;
  description: string;
}

export default function ResidentialBuildingDrawer({
  building,
  onSaveSuccess,
  onCancel,
}: ResidentialBuildingDrawerProps) {
  const { t } = useResidentialTranslation();
  const { activeTenantId } = useTenant();
  const { showToast } = useToast();

  const [formData, setFormData] = useState<BuildingFormData>({
    name: building?.name || '',
    code: building?.code || '',
    branch: building?.branch ? String(building.branch) : '',
    total_floors: building?.total_floors || 1,
    warden: building?.warden ? String(building.warden) : null,
    description: building?.description || '',
  });

  const storageKey = building?.id
    ? `res_building_edit_${activeTenantId || 'default'}_${building.id}`
    : `res_building_create_${activeTenantId || 'default'}`;

  const { status: autoSaveStatus, lastSavedAt, clearDraft } = useFormAutoSave({
    formData,
    setFormData,
    storageKey,
    enabled: true,
  });

  const [saving, setSaving] = useState<boolean>(false);

  useEffect(() => {
    if (building) {
      setFormData({
        name: building.name || '',
        code: building.code || '',
        branch: building.branch ? String(building.branch) : '',
        total_floors: building.total_floors || 1,
        warden: building.warden ? String(building.warden) : null,
        description: building.description || '',
      });
    }
  }, [building]);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!formData.name.trim()) {
      showToast(t('toasts.buildingNameRequired', 'Building name is required.'), 'warning');
      return;
    }

    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        institution: activeTenantId,
        name: formData.name.trim(),
        code: formData.code.trim(),
        branch: formData.branch || null,
        total_floors: Math.max(1, Number(formData.total_floors) || 1),
        warden: formData.warden || null,
        description: formData.description.trim(),
      };

      if (building?.id) {
        await updateResidentialBuilding(building.id, payload);
        showToast(t('toasts.buildingUpdated', 'Building updated successfully.'), 'success');
      } else {
        await createResidentialBuilding(payload);
        showToast(t('toasts.buildingCreated', 'Residential building created.'), 'success');
      }

      clearDraft();
      window.dispatchEvent(new CustomEvent('spr_residential_updated'));
      onSaveSuccess?.();
    } catch (err: any) {
      showToast(err?.message || t('toasts.buildingSaveFailed', 'Failed to save building.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DrawerContainer padding="none" spacing="normal">
      <form onSubmit={handleSubmit} className="space-y-6 pt-2 @container">
        <div className="space-y-4">
          <div className="flex items-center gap-2 pb-2">
            <BuildingOfficeIcon className="w-4 h-4 theme-accent shrink-0" />
            <h4 className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
              {t('labels.buildingInfo', 'Building Information')}
            </h4>
          </div>

          <div className="grid grid-cols-1 gap-4">
            <CustomInput
              label={t('labels.buildingNameInput', 'Building / Hall Name')}
              required
              value={formData.name}
              onChange={(val: string) => {
                setFormData((prev) => ({
                  ...prev,
                  name: val,
                  code: prev.code ? prev.code : val.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8),
                }));
              }}
              placeholder={t('labels.buildingNamePlaceholder', 'e.g. Al-Farooq Hall, Usman Hostel')}
              icon={BuildingOfficeIcon}
            />

            <div className="grid grid-cols-2 gap-3">
              <CustomInput
                label={t('labels.buildingCodeInput', 'Building Code')}
                value={formData.code}
                onChange={(val: string) => setFormData((prev) => ({ ...prev, code: val.toUpperCase() }))}
                placeholder="MRH-01"
              />
              <CustomInput
                label={t('labels.totalFloors', 'Total Floors')}
                type="number"
                min={1}
                max={30}
                value={formData.total_floors}
                onChange={(val: string | number) =>
                  setFormData((prev) => ({ ...prev, total_floors: Math.max(1, Number(val) || 1) }))
                }
              />
            </div>

            <BranchSelect
              label={t('labels.campusBranch', 'Campus / Branch')}
              value={formData.branch}
              onChange={(val: string) => setFormData((prev) => ({ ...prev, branch: val }))}
              searchable={false}
            />

            <TeacherSelect
              label={t('labels.hallWardenInput', 'Assigned Hall Warden / In-charge')}
              value={formData.warden || ''}
              onChange={(val: string) => setFormData((prev) => ({ ...prev, warden: val || null }))}
              searchable={false}
            />

            <CustomInput
              type="textarea"
              rows={3}
              label={t('labels.descriptionInput', 'Description & Facilities Note')}
              value={formData.description}
              onChange={(val: string) => setFormData((prev) => ({ ...prev, description: val }))}
              placeholder={t('labels.descriptionPlaceholder', 'Optional notes regarding this residential block...')}
            />
          </div>
        </div>

        <DrawerFooter
          onCancel={onCancel}
          onSave={handleSubmit}
          isSubmitting={saving}
          isSaveDisabled={!formData.name.trim()}
          autoSaveStatus={autoSaveStatus}
          lastSavedAt={lastSavedAt}
          saveLabel={
            building?.id
              ? t('actions.updateBuilding', 'Update Building')
              : t('actions.createBuilding', 'Create Building')
          }
        />
      </form>
    </DrawerContainer>
  );
}
