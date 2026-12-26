import React, { useState } from 'react';
import { DrawerContainer, DrawerBanner, DrawerFooter } from '../../../../components/layout';
import { TeacherSelect } from '../../../../components/selectors';
import CustomInput from '../../../../components/ui/custom-input';
import {
  UserIcon,
  CalendarIcon,
  ClockIcon,
  BuildingLibraryIcon,
  DocumentTextIcon,
} from '../../../../components/ui/Icons';
import { formatShortDateLabel } from '../utils/examScheduleUtils';
import { useFormAutoSave } from '../../../../hooks';

/**
 * InvigilationDutyDrawerForm
 * Enterprise Right Sidebar Drawer Form to assign or change the Hall Invigilator for a specific Exam Date & Shift slot.
 * Follows SPR Note Enterprise Engineering Guidelines:
 * - 100% Theme Tokens & Zero Hardcoded Colors
 * - Container Queries (@container, @[480px]:grid-cols-2)
 * - Zero double-padding (padding="none")
 * - Streamlined Section Separation (No boxed cards)
 * - Zero emojis in UI
 */
export default function InvigilationDutyDrawerForm({
  slotData = null,
  activeExam = null,
  teachers = [],
  onSave,
  onCancel,
}) {
  const [formData, setFormData] = useState({
    teacherId: String(slotData?.invigilatorId || slotData?.teacherId || ''),
    teacherName: slotData?.invigilatorName || slotData?.teacherName || '',
    roomNo: slotData?.roomNo || '',
    notes: slotData?.notes || '',
  });

  // Auto-Save / Draft Persistence
  const storageKey = slotData ? `invigilation_${activeExam?.id || 'exam'}_${slotData.examDate}_${slotData.shiftId}` : null;
  const { status: autoSaveStatus, lastSavedAt, clearDraft } = useFormAutoSave({
    formData,
    setFormData,
    storageKey,
    enabled: Boolean(storageKey),
  });

  const handleSubmit = (e) => {
    if (e) e.preventDefault();
    clearDraft();
    onSave?.({
      ...slotData,
      invigilatorId: formData.teacherId,
      invigilatorName: formData.teacherName,
      teacherId: formData.teacherId,
      teacherName: formData.teacherName,
      roomNo: formData.roomNo,
      notes: formData.notes,
    });
  };

  return (
    <DrawerContainer padding="none" spacing="none">
      <form onSubmit={handleSubmit} className="@container p-4 @[480px]:p-6 space-y-6 text-left">
        {/* Context Banner */}
        <DrawerBanner
          icon={UserIcon}
          title="Assign Hall Invigilator"
          subtitle={`Schedule Duty for ${formatShortDateLabel(slotData?.examDate)} (${slotData?.shiftName || 'Morning Shift'})`}
          badge={activeExam?.name || 'Active Session'}
        />

        {/* â”€â”€â”€ SECTION 1: Slot Details Summary â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
        <div className="space-y-3 pt-1">
          <div className="flex items-center gap-2 pb-2 border-b theme-border">
            <CalendarIcon className="w-4 h-4 theme-accent shrink-0" />
            <h3 className="text-xs sm:text-sm font-bold theme-text-primary uppercase tracking-wider">
              Slot Information
            </h3>
          </div>

          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3">
            <div className="p-3 rounded-xl theme-bg-sub border theme-border space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] theme-text-secondary font-medium">
                <CalendarIcon className="w-3.5 h-3.5 theme-accent" />
                <span>Exam Date</span>
              </div>
              <div className="text-xs sm:text-sm font-bold theme-text-primary font-mono truncate">
                {formatShortDateLabel(slotData?.examDate)} ({slotData?.examDate})
              </div>
            </div>

            <div className="p-3 rounded-xl theme-bg-sub border theme-border space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] theme-text-secondary font-medium">
                <ClockIcon className="w-3.5 h-3.5 theme-accent" />
                <span>Shift & Timing</span>
              </div>
              <div className="text-xs sm:text-sm font-bold theme-text-primary font-mono truncate">
                {slotData?.shiftName || 'Shift 1'}: {slotData?.startTime || '09:00 AM'} â€“ {slotData?.endTime || '11:00 AM'}
              </div>
            </div>
          </div>
        </div>

        {/* â”€â”€â”€ SECTION 2: Invigilator & Room Assignment â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
        <div className="space-y-4 pt-2">
          <div className="flex items-center gap-2 pb-2 border-b theme-border">
            <UserIcon className="w-4 h-4 theme-accent shrink-0" />
            <h3 className="text-xs sm:text-sm font-bold theme-text-primary uppercase tracking-wider">
              Invigilator & Hall Details
            </h3>
          </div>

          <div className="space-y-3.5">
            <TeacherSelect
              label="Assigned Hall Invigilator"
              value={formData.teacherId}
              teachers={teachers}
              allowAll={false}
              searchable={false}
              placeholder="Search and assign teacher..."
              onChange={(val, teacherObj) => {
                const nameStr =
                  teacherObj?.name_en ||
                  teacherObj?.name ||
                  teacherObj?.full_name ||
                  teacherObj?.user_name ||
                  teacherObj?.label ||
                  '';
                setFormData((prev) => ({
                  ...prev,
                  teacherId: val || '',
                  teacherName: nameStr,
                }));
              }}
            />

            <CustomInput
              label="Exam Hall / Room No"
              value={formData.roomNo}
              onChange={(val) => setFormData((prev) => ({ ...prev, roomNo: val }))}
              placeholder="e.g. Central Hall 101, Main Auditorium"
              icon={BuildingLibraryIcon}
            />

            <CustomInput
              label="Duty Instructions / Notes"
              value={formData.notes}
              onChange={(val) => setFormData((prev) => ({ ...prev, notes: val }))}
              placeholder="e.g. Verify student admit cards and question envelope seals"
              icon={DocumentTextIcon}
            />
          </div>
        </div>

        {/* â”€â”€â”€ Drawer Action Footer â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
        <DrawerFooter
          onCancel={onCancel}
          cancelLabel="Cancel"
          onSubmit={true}
          autoSaveStatus={autoSaveStatus}
          lastSavedAt={lastSavedAt}
          saveLabel="Save Invigilator Duty"
        />
      </form>
    </DrawerContainer>
  );
}
