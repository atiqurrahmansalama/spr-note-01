import React, { useState, useEffect, useMemo } from 'react';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import BranchSelect from '@/components/selectors/BranchSelect';
import ResidentialBuildingSelect from '@/components/selectors/ResidentialBuildingSelect';
import TeacherSelect from '@/components/selectors/TeacherSelect';
import StudentSelector from '@/components/selectors/StudentSelector';
import { HomeIcon, SparklesIcon, TeacherIcon, CheckIcon, PlusIcon } from '@/components/ui/Icons';
import { DrawerContainer, DrawerFooter } from '@/components/layout';
import { createDormitoryRoom, updateDormitoryRoom } from '@/api/residential';
import { useTenant } from '@/context/TenantContext';
import { useToast } from '@/context/ToastContext';
import { useFormAutoSave } from '@/hooks';
import { useResidentialTranslation } from '../locales';
import type { DormitoryRoom, ResidentialBuilding } from '@/types/residential';

export const AVAILABLE_AMENITIES: string[] = [
  'Ceiling Fans',
  'Air Conditioning',
  'Study Tables',
  'Attached Washroom',
  'Lockers',
  'Bookcases',
  'Wi-Fi',
  'Balcony',
  'Water Dispenser',
];

export interface DormitoryRoomDrawerProps {
  room?: DormitoryRoom | null;
  buildings?: ResidentialBuilding[];
  onSaveSuccess?: () => void;
  onCancel?: () => void;
}

export interface RoomFormData {
  branch: string;
  building: string;
  floor_number: number;
  room_number: string;
  room_name: string;
  room_type: string;
  max_capacity: number;
  supervisor: string | null;
  prefect: string | null;
  prefect_name: string;
  amenities: string[];
}

export default function DormitoryRoomDrawer({
  room,
  buildings = [],
  onSaveSuccess,
  onCancel,
}: DormitoryRoomDrawerProps) {
  const { t } = useResidentialTranslation();
  const { activeTenantId } = useTenant();
  const { showToast } = useToast();

  const roomTypeOptions = useMemo(
    () => [
      { value: 'STUDENT_DORM', label: t('roomTypes.STUDENT_DORM', 'Student Dormitory') },
      { value: 'FACULTY_QUARTER', label: t('roomTypes.FACULTY_QUARTER', 'Faculty Quarter') },
      { value: 'GUEST_ROOM', label: t('roomTypes.GUEST_ROOM', 'Guest Room') },
      { value: 'STUDY_HALL', label: t('roomTypes.STUDY_HALL', 'Study Hall') },
    ],
    [t]
  );

  const initialFormState = useMemo<RoomFormData>(() => {
    if (room) {
      return {
        branch: room.branch ? String(room.branch) : '',
        building: room.building ? String(room.building) : '',
        floor_number: room.floor_number || 1,
        room_number: room.room_number || '',
        room_name: room.room_name || '',
        room_type: room.room_type || 'STUDENT_DORM',
        max_capacity: room.max_capacity || 6,
        supervisor: room.supervisor ? String(room.supervisor) : null,
        prefect: room.prefect ? String(room.prefect) : null,
        prefect_name: room.prefect_name || '',
        amenities: Array.isArray(room.amenities) ? room.amenities : [],
      };
    }
    return {
      branch: '',
      building: buildings[0]?.id ? String(buildings[0].id) : '',
      floor_number: 1,
      room_number: '',
      room_name: '',
      room_type: 'STUDENT_DORM',
      max_capacity: 6,
      supervisor: null,
      prefect: null,
      prefect_name: '',
      amenities: ['Ceiling Fans', 'Study Tables', 'Attached Washroom', 'Lockers'],
    };
  }, [room, buildings]);

  const [formData, setFormData] = useState<RoomFormData>(initialFormState);
  const [saving, setSaving] = useState<boolean>(false);

  const storageKey = `dormitory_room_form_${activeTenantId || 'default'}_${room?.id || 'new'}`;
  const { status: autoSaveStatus, lastSavedAt, clearDraft } = useFormAutoSave({
    storageKey,
    formData,
    setFormData,
    enabled: true,
  });

  useEffect(() => {
    setFormData(initialFormState);
  }, [initialFormState]);

  const toggleAmenity = (item: string) => {
    setFormData((prev) => {
      const exists = prev.amenities.includes(item);
      return {
        ...prev,
        amenities: exists
          ? prev.amenities.filter((a) => a !== item)
          : [...prev.amenities, item],
      };
    });
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!formData.room_number.trim()) {
      showToast(t('toasts.roomNumberRequired', 'Room number is required.'), 'warning');
      return;
    }
    if (!formData.building) {
      showToast(t('toasts.buildingRequired', 'Please select a residential building.'), 'warning');
      return;
    }

    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        institution: activeTenantId,
        branch: formData.branch || null,
        building: formData.building,
        floor_number: Math.max(0, Number(formData.floor_number) || 1),
        room_number: formData.room_number.trim(),
        room_name: formData.room_name.trim(),
        room_type: formData.room_type,
        max_capacity: Math.max(1, Number(formData.max_capacity) || 1),
        supervisor: formData.supervisor || null,
        prefect: formData.prefect || null,
        amenities: formData.amenities,
      };

      if (room?.id) {
        await updateDormitoryRoom(room.id, payload);
        showToast(t('toasts.roomUpdated', 'Dormitory room updated.'), 'success');
      } else {
        await createDormitoryRoom(payload);
        showToast(t('toasts.roomCreated', 'Dormitory room created.'), 'success');
      }

      clearDraft();
      window.dispatchEvent(new CustomEvent('spr_residential_updated'));
      onSaveSuccess?.();
    } catch (err: any) {
      showToast(err?.message || t('toasts.roomSaveFailed', 'Failed to save room.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DrawerContainer padding="none" spacing="normal">
      <form onSubmit={handleSubmit} className="space-y-6 pt-2 @container">
        {/* Section 1: Location & Structure */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 pb-2">
            <HomeIcon className="w-4 h-4 theme-accent shrink-0" />
            <h4 className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
              {t('labels.locationStructure', 'Location & Structure')}
            </h4>
          </div>

          <div className="grid grid-cols-1 gap-4">
            <div className="grid grid-cols-2 gap-3">
              <BranchSelect
                label={t('labels.campusBranch', 'Campus / Branch')}
                value={formData.branch}
                onChange={(val: string) => setFormData((prev) => ({ ...prev, branch: val }))}
                searchable={false}
              />
              <ResidentialBuildingSelect
                label={t('tabs.buildings', 'Residential Building')}
                buildings={buildings}
                branchId={formData.branch}
                value={formData.building}
                onChange={(val: string) => setFormData((prev) => ({ ...prev, building: val }))}
                searchable={false}
                required={true}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <CustomInput
                label={t('labels.roomNumberInput', 'Room Number')}
                placeholder={t('labels.roomNumberPlaceholder', 'e.g. 101, 204-B')}
                value={formData.room_number}
                onChange={(val: string) => setFormData((prev) => ({ ...prev, room_number: val }))}
                required={true}
                icon={HomeIcon}
              />
              <CustomInput
                label={t('labels.floorLevelInput', 'Floor Level')}
                type="number"
                min={0}
                max={30}
                value={formData.floor_number}
                onChange={(val: string | number) =>
                  setFormData((prev) => ({ ...prev, floor_number: Number(val) || 1 }))
                }
                required={true}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <CustomInput
                label={t('labels.maxCapacityInput', 'Max Bed Capacity')}
                type="number"
                min={1}
                max={50}
                value={formData.max_capacity}
                onChange={(val: string | number) =>
                  setFormData((prev) => ({ ...prev, max_capacity: Math.max(1, Number(val) || 1) }))
                }
                required={true}
              />
              <CustomSelect
                label={t('labels.roomCategoryInput', 'Room Category')}
                options={roomTypeOptions}
                value={formData.room_type}
                onChange={(val: string) => setFormData((prev) => ({ ...prev, room_type: val }))}
                searchable={false}
              />
            </div>

            <CustomInput
              label={t('labels.roomTitleInput', 'Room Title / Label (Optional)')}
              placeholder={t('labels.roomTitlePlaceholder', 'e.g. Junior Dormitory Hall')}
              value={formData.room_name}
              onChange={(val: string) => setFormData((prev) => ({ ...prev, room_name: val }))}
            />
          </div>
        </div>

        {/* Section 2: Supervision */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 pb-2">
            <TeacherIcon className="w-4 h-4 theme-accent shrink-0" />
            <h4 className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
              {t('labels.supervisionTitle', 'Supervision & Discipline')}
            </h4>
          </div>

          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3">
            <TeacherSelect
              label={t('labels.roomSupervisorInput', 'Room Supervisor (Staff / Ustadh)')}
              value={formData.supervisor || ''}
              onChange={(val: string) => setFormData((prev) => ({ ...prev, supervisor: val || null }))}
              searchable={false}
            />
            <StudentSelector
              label={t('labels.prefectInput', 'Student Prefect / Captain')}
              studentId={formData.prefect}
              studentName={formData.prefect_name}
              onStudentSelect={(selected) => {
                if (typeof selected === 'string') {
                  setFormData((prev) => ({ ...prev, prefect: null, prefect_name: selected }));
                } else {
                  setFormData((prev) => ({
                    ...prev,
                    prefect: selected?.id ? String(selected.id) : null,
                    prefect_name: selected?.name_en || selected?.name || selected?.label || '',
                  }));
                }
              }}
            />
          </div>
        </div>

        {/* Section 3: Amenities */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 pb-1">
            <SparklesIcon className="w-4 h-4 theme-accent shrink-0" />
            <h4 className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
              {t('labels.amenitiesTitle', 'Room Amenities & Facilities')}
            </h4>
          </div>

          <div className="flex flex-wrap gap-2">
            {AVAILABLE_AMENITIES.map((amenity) => {
              const isSelected = formData.amenities.includes(amenity);
              return (
                <button
                  key={amenity}
                  type="button"
                  onClick={() => toggleAmenity(amenity)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer border-0 inline-flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-[var(--accent-main)]/15 theme-accent font-bold'
                      : 'theme-bg-app theme-text-secondary hover:theme-text-primary'
                  }`}
                >
                  {isSelected ? (
                    <CheckIcon className="w-3 h-3 shrink-0" />
                  ) : (
                    <PlusIcon className="w-3 h-3 shrink-0 opacity-60" />
                  )}
                  <span>{amenity}</span>
                </button>
              );
            })}
          </div>
        </div>

        <DrawerFooter
          onCancel={onCancel}
          onSave={handleSubmit}
          isSubmitting={saving}
          isSaveDisabled={!formData.room_number.trim() || !formData.building}
          saveLabel={
            room?.id
              ? t('actions.updateRoom', 'Update Room')
              : t('actions.createRoom', 'Create Room')
          }
          autoSaveStatus={autoSaveStatus}
          lastSavedAt={lastSavedAt}
        />
      </form>
    </DrawerContainer>
  );
}
