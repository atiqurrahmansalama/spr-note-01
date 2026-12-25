import React, { useState, useEffect, useMemo } from 'react';
import Modal from '@/components/ui/Modal';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomButton from '@/components/ui/CustomButton';
import SegmentedSwitch from '@/components/ui/SegmentedSwitch';
import TeacherSelect from '@/components/selectors/TeacherSelect';
import StudentSelector from '@/components/selectors/StudentSelector';
import { UserIcon, CheckIcon, TrashIcon } from '@/components/ui/Icons';
import { assignBed, unassignBed, updateBedAllocation } from '@/api/residential';
import { useToast } from '@/context/ToastContext';
import { useResidentialTranslation } from '../locales';
import { getBedStatusTone } from '../utils';
import type { BedAllocation } from '@/types/residential';

export interface BedAllocationModalProps {
  isOpen: boolean;
  onClose: () => void;
  bed: BedAllocation | null;
  onSaveSuccess?: () => void;
}

export default function BedAllocationModal({
  isOpen,
  onClose,
  bed,
  onSaveSuccess,
}: BedAllocationModalProps) {
  const { t } = useResidentialTranslation();
  const { showToast } = useToast();

  const [allocType, setAllocType] = useState<'STUDENT' | 'STAFF'>('STUDENT');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [selectedStudentName, setSelectedStudentName] = useState<string>('');
  const [selectedStaffId, setSelectedStaffId] = useState<string>('');
  const [bedStatus, setBedStatus] = useState<string>('VACANT');
  const [remarks, setRemarks] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);

  const allocOptions = useMemo(
    () => [
      { value: 'STUDENT', label: t('labels.allocationTypeStudent', 'Student Allocation') },
      { value: 'STAFF', label: t('labels.allocationTypeStaff', 'Staff / Faculty Allocation') },
    ],
    [t]
  );

  const statusOptions = useMemo(
    () => [
      { value: 'OCCUPIED', label: t('bedStatuses.OCCUPIED', 'Occupied') },
      { value: 'VACANT', label: t('bedStatuses.VACANT', 'Vacant') },
      { value: 'RESERVED', label: t('bedStatuses.RESERVED', 'Reserved') },
      { value: 'MAINTENANCE', label: t('bedStatuses.MAINTENANCE', 'Under Maintenance') },
    ],
    [t]
  );

  useEffect(() => {
    if (isOpen && bed) {
      setAllocType(bed.staff ? 'STAFF' : 'STUDENT');
      setSelectedStudentId(bed.student ? String(bed.student) : '');
      setSelectedStudentName(bed.student_name || '');
      setSelectedStaffId(bed.staff ? String(bed.staff) : '');
      setBedStatus(bed.status || 'VACANT');
      setRemarks(bed.remarks || '');
    }
  }, [isOpen, bed]);

  if (!isOpen || !bed) return null;

  const handleAssign = async () => {
    // Allow marking RESERVED / MAINTENANCE without occupant
    if (bedStatus === 'RESERVED' || bedStatus === 'MAINTENANCE') {
      setSaving(true);
      try {
        await updateBedAllocation(bed.id, {
          status: bedStatus,
          student: null,
          staff: null,
          remarks: remarks.trim(),
        });
        showToast(
          t('toasts.bedStatusUpdated', 'Seat {{bed}} status updated.', { bed: bed.bed_number }),
          'success'
        );
        window.dispatchEvent(new CustomEvent('spr_residential_updated'));
        onSaveSuccess?.();
        onClose();
      } catch (err: any) {
        showToast(err?.message || t('toasts.bedSaveFailed', 'Failed to update bed slot.'), 'error');
      } finally {
        setSaving(false);
      }
      return;
    }

    if (allocType === 'STUDENT' && !selectedStudentId) {
      showToast(t('toasts.selectStudentWarning', 'Please select a student.'), 'warning');
      return;
    }
    if (allocType === 'STAFF' && !selectedStaffId) {
      showToast(t('toasts.selectStaffWarning', 'Please select a staff member.'), 'warning');
      return;
    }

    setSaving(true);
    try {
      await assignBed(bed.id, {
        ...(allocType === 'STUDENT'
          ? { student_id: selectedStudentId }
          : { staff_id: selectedStaffId }),
        remarks: remarks.trim(),
      });
      showToast(
        t('toasts.bedAssigned', 'Seat {{bed}} assigned successfully.', { bed: bed.bed_number }),
        'success'
      );
      window.dispatchEvent(new CustomEvent('spr_residential_updated'));
      onSaveSuccess?.();
      onClose();
    } catch (err: any) {
      showToast(err?.message || t('toasts.bedSaveFailed', 'Failed to update bed slot.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUnassign = async () => {
    setSaving(true);
    try {
      await unassignBed(bed.id, { remarks: remarks.trim() });
      showToast(
        t('toasts.bedVacated', 'Seat {{bed}} vacated.', { bed: bed.bed_number }),
        'info'
      );
      window.dispatchEvent(new CustomEvent('spr_residential_updated'));
      onSaveSuccess?.();
      onClose();
    } catch (err: any) {
      showToast(err?.message || t('toasts.bedSaveFailed', 'Failed to update bed slot.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const subtitleParts = [
    t('labels.roomLabelPrefix', 'Room {{num}}', { num: bed.room_number || '—' }),
    bed.room_name || '',
    bed.building_name || '',
  ].filter(Boolean);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('labels.manageSeatTitle', 'Manage Seat: {{bed}}', { bed: bed.bed_number })}
      subtitle={subtitleParts.join(' • ')}
      size="md"
      icon={UserIcon}
      badge={t(`bedStatuses.${bed.status}`, bed.status)}
      footer={null}
    >
      <div className="space-y-4 text-start">
        {/* Current Status Banner */}
        <div className="p-3.5 rounded-2xl theme-bg-app flex items-center justify-between gap-2 border-0">
          <div className="space-y-0.5 min-w-0">
            <span className="text-[10px] uppercase font-bold tracking-wider theme-text-secondary block">
              {t('labels.currentAllocation', 'Current Allocation')}
            </span>
            <span className="text-xs font-bold theme-text-primary truncate block">
              {bed.status === 'OCCUPIED'
                ? bed.student_name
                  ? `${bed.student_name}${bed.student_uniq_id ? ` (${bed.student_uniq_id})` : ''}`
                  : bed.staff_name || '—'
                : t('labels.vacantAvailable', 'Vacant (Available for allocation)')}
            </span>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 border-0 ${getBedStatusTone(
              bed.status
            )}`}
          >
            {t(`bedStatuses.${bed.status}`, bed.status)}
          </span>
        </div>

        {/* Status selector */}
        <CustomSelect
          label={t('labels.seatStatus', 'Seat Status')}
          options={statusOptions}
          value={bedStatus}
          onChange={(val: string) => setBedStatus(val || 'OCCUPIED')}
          searchable={false}
        />

        {bedStatus !== 'RESERVED' && bedStatus !== 'MAINTENANCE' && (
          <>
            <SegmentedSwitch
              options={allocOptions}
              value={allocType}
              onChange={(val: string) => setAllocType(val as 'STUDENT' | 'STAFF')}
              fullWidth
            />

            {allocType === 'STUDENT' ? (
              <StudentSelector
                label={t('labels.selectStudent', 'Select Student')}
                studentId={selectedStudentId}
                studentName={selectedStudentName}
                onStudentSelect={(selected) => {
                  if (typeof selected === 'string') {
                    setSelectedStudentId('');
                    setSelectedStudentName(selected);
                  } else {
                    setSelectedStudentId(selected?.id ? String(selected.id) : '');
                    setSelectedStudentName(
                      selected?.name_en || selected?.name || selected?.label || ''
                    );
                  }
                }}
              />
            ) : (
              <TeacherSelect
                label={t('labels.selectStaff', 'Select Resident Staff / Faculty')}
                value={selectedStaffId}
                onChange={(val: string) => setSelectedStaffId(val || '')}
                searchable={false}
              />
            )}
          </>
        )}

        <CustomInput
          label={t('labels.remarks', 'Remarks / Assignment Notes')}
          placeholder={t('labels.remarksPlaceholder', 'e.g. Senior Proctor, Special Care, Room Prefect...')}
          value={remarks}
          onChange={(val: string) => setRemarks(val)}
        />

        <div className="pt-3 flex items-center justify-between gap-2.5">
          {bed.status === 'OCCUPIED' ? (
            <CustomButton
              type="button"
              variant="danger"
              size="sm"
              icon={TrashIcon}
              onClick={handleUnassign}
              loading={saving}
            >
              {t('actions.vacateSeat', 'Vacate Seat')}
            </CustomButton>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <CustomButton type="button" variant="sub" size="md" onClick={onClose}>
              {t('actions.cancel', 'Cancel')}
            </CustomButton>
            <CustomButton
              type="button"
              variant="primary"
              size="md"
              onClick={handleAssign}
              loading={saving}
              icon={CheckIcon}
            >
              {t('actions.confirmAllocation', 'Confirm Allocation')}
            </CustomButton>
          </div>
        </div>
      </div>
    </Modal>
  );
}
