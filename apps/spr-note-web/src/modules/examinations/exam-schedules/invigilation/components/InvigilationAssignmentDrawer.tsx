import React, { useMemo, useState } from 'react';
import CustomInput from '../../../../../components/ui/custom-input';
import CustomSelect from '../../../../../components/ui/CustomSelect';
import CustomButton from '../../../../../components/ui/CustomButton';
import ReusableCalendar from '../../../../../components/common/ReusableCalendar';
import {
  DrawerContainer,
  DrawerFooter,
  DrawerSection,
} from '../../../../../components/layout';
import {
  AlertCircleIcon,
  BuildingLibraryIcon,
  CheckIcon,
  PlusIcon,
  TrashIcon,
  UserCheckIcon,
} from '../../../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../../../locales';
import { formatLocalIsoDate } from '../../utils/examScheduleUtils';
import {
  CoInvigilatorEntry,
  DutyAttendanceStatus,
  InvigilationAssignment,
} from '../types';
import { TeacherOption } from '../utils/invigilationRosterEngine';

export interface InvigilationAssignmentDrawerProps {
  assignment?: InvigilationAssignment | null;
  examId: string;
  examShifts: any[];
  teacherPool: TeacherOption[];
  existingAssignments: InvigilationAssignment[];
  onSave: (item: InvigilationAssignment) => void;
  onCancel: () => void;
}

/**
 * InvigilationAssignmentDrawer
 * Right Sidebar Drawer for creating or editing room-based invigilation duties
 * with live Anti-Bias & Double-Duty conflict warnings.
 */
export default function InvigilationAssignmentDrawer({
  assignment = null,
  examId,
  examShifts = [],
  teacherPool = [],
  existingAssignments = [],
  onSave,
  onCancel,
}: InvigilationAssignmentDrawerProps) {
  const { t } = useExamSchedulesTranslation();

  const [examDate, setExamDate] = useState(
    assignment?.examDate || formatLocalIsoDate(new Date())
  );
  const [shiftId, setShiftId] = useState(
    assignment?.shiftId || examShifts[0]?.id || 'shift_1'
  );
  const [roomNo, setRoomNo] = useState(
    assignment?.roomNo || t('invigNoRoomFallback', 'Main Hall')
  );
  const [leadInvigilatorId, setLeadInvigilatorId] = useState(
    assignment?.leadInvigilatorId || ''
  );
  const [coInvigilators, setCoInvigilators] = useState<CoInvigilatorEntry[]>(
    assignment?.coInvigilators || []
  );
  const [coPickerId, setCoPickerId] = useState('');
  const [status, setStatus] = useState<DutyAttendanceStatus>(
    assignment?.status || 'ASSIGNED'
  );
  const [notes, setNotes] = useState(assignment?.notes || '');

  const teacherOptions = useMemo(
    () => teacherPool.map((tr) => ({ value: tr.id, label: tr.name })),
    [teacherPool]
  );

  const shiftOptions = useMemo(
    () =>
      examShifts.map((s) => ({
        value: String(s.id),
        label: `${s.name} (${s.startTime} - ${s.endTime})`,
      })),
    [examShifts]
  );

  const statusOptions = useMemo(
    () => [
      { value: 'ASSIGNED', label: t('invigStatusAssigned', 'Assigned') },
      { value: 'CONFIRMED', label: t('invigStatusConfirmed', 'Confirmed') },
      { value: 'CHECKED_IN', label: t('invigStatusCheckedIn', 'Checked In') },
      { value: 'ABSENT', label: t('invigStatusAbsent', 'Absent') },
      { value: 'REPLACED', label: t('invigStatusReplaced', 'Replaced') },
    ],
    [t]
  );

  const hasAntiBiasWarning = useMemo(() => {
    if (!leadInvigilatorId || !assignment?.examinerIds?.length) return false;
    return assignment.examinerIds.includes(String(leadInvigilatorId));
  }, [leadInvigilatorId, assignment?.examinerIds]);

  const hasDoubleDutyWarning = useMemo(() => {
    if (!leadInvigilatorId || !examDate || !shiftId) return false;
    return existingAssignments.some((other) => {
      if (assignment && other.id === assignment.id) return false;
      if (other.examDate !== examDate || String(other.shiftId) !== String(shiftId)) return false;
      return (
        String(other.leadInvigilatorId) === String(leadInvigilatorId) ||
        other.coInvigilators?.some((c) => String(c.teacherId) === String(leadInvigilatorId))
      );
    });
  }, [leadInvigilatorId, examDate, shiftId, existingAssignments, assignment]);

  const handleAddCo = () => {
    if (!coPickerId) return;
    if (coPickerId === leadInvigilatorId) return;
    if (coInvigilators.some((c) => c.teacherId === coPickerId)) return;
    const found = teacherPool.find((tr) => tr.id === coPickerId);
    if (!found) return;
    setCoInvigilators((prev) => [...prev, { teacherId: found.id, teacherName: found.name }]);
    setCoPickerId('');
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const matchedShift = examShifts.find((s) => String(s.id) === String(shiftId)) || {
      id: shiftId,
      name: 'Shift 1',
      startTime: '09:00 AM',
      endTime: '11:00 AM',
    };
    const leadObj = teacherPool.find((tr) => tr.id === leadInvigilatorId);

    onSave({
      id:
        assignment?.id ||
        `INV-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      examId,
      examDate,
      shiftId: String(matchedShift.id),
      shiftName: matchedShift.name,
      startTime: matchedShift.startTime,
      endTime: matchedShift.endTime,
      roomNo: roomNo.trim() || t('invigNoRoomFallback', 'Main Hall'),
      classes: assignment?.classes || [],
      subjects: assignment?.subjects || [],
      examinerIds: assignment?.examinerIds || [],
      subjectCount: assignment?.subjectCount || 0,
      leadInvigilatorId,
      leadInvigilatorName: leadObj?.name || assignment?.leadInvigilatorName || '',
      coInvigilators,
      status,
      notes: notes.trim(),
      replacedFrom: assignment?.replacedFrom || null,
    });
  };

  return (
    <DrawerContainer padding="none" spacing="none">
      <form
        onSubmit={handleSubmit}
        className="@container flex flex-col gap-5 pt-1 pb-2 text-start"
      >
        <DrawerSection
          icon={BuildingLibraryIcon}
          title={t('invigDrawerEditTitle', 'Manage Hall Duty Assignment')}
          className="!pt-0"
        >
          <div className="space-y-3.5">
            <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3.5">
              <ReusableCalendar
                label={t('invigDrawerDateLabel', 'Exam Date')}
                selectedDate={examDate}
                onSelectDate={(d: string) => setExamDate(d || '')}
                required
              />
              <CustomSelect
                label={t('invigDrawerShiftLabel', 'Shift')}
                options={shiftOptions}
                value={shiftId}
                onChange={(val: string) => setShiftId(val || '')}
                required
              />
            </div>

            <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3.5">
              <CustomInput
                label={t('invigDrawerRoomLabel', 'Hall / Room Name')}
                placeholder={t('invigDrawerRoomPlaceholder', 'e.g. Hall 101')}
                value={roomNo}
                onChange={(val: string) => setRoomNo(val)}
                required
              />
              <CustomSelect
                label={t('invigDrawerStatusLabel', 'Attendance Status')}
                options={statusOptions}
                value={status}
                onChange={(val: string) => setStatus(val as DutyAttendanceStatus)}
              />
            </div>
          </div>
        </DrawerSection>

        <DrawerSection
          icon={UserCheckIcon}
          title={t('invigLeadLabel', 'Lead Invigilator')}
        >
          <div className="space-y-3.5">
            <CustomSelect
              label={t('invigLeadLabel', 'Lead Invigilator')}
              options={teacherOptions}
              value={leadInvigilatorId}
              onChange={(val: string) => setLeadInvigilatorId(val || '')}
              placeholder={t('invigUnassignedOption', 'Select teacher...')}
              clearable
            />

            {hasDoubleDutyWarning && (
              <div className="p-3 rounded-2xl theme-bg-danger-soft theme-danger text-xs font-medium flex items-center gap-2">
                <AlertCircleIcon className="w-4 h-4 shrink-0" />
                <span>
                  {t(
                    'invigDoubleDutyAlert',
                    'This teacher is already assigned to another hall in the same shift.'
                  )}
                </span>
              </div>
            )}

            {hasAntiBiasWarning && (
              <div className="p-3 rounded-2xl theme-bg-warning-soft theme-warning text-xs font-medium flex items-center gap-2">
                <AlertCircleIcon className="w-4 h-4 shrink-0" />
                <span>
                  {t(
                    'invigAntiBiasAlert',
                    'Selected lead invigilator is the examiner for a subject in this hall.'
                  )}
                </span>
              </div>
            )}

            {/* Co-Invigilators */}
            <div className="space-y-2">
              <div className="flex items-end gap-2">
                <div className="flex-1 min-w-0">
                  <CustomSelect
                    label={t('invigCoLabel', 'Co-Invigilators')}
                    options={teacherOptions.filter(
                      (o) =>
                        o.value !== leadInvigilatorId &&
                        !coInvigilators.some((c) => c.teacherId === o.value)
                    )}
                    value={coPickerId}
                    onChange={(val: string) => setCoPickerId(val || '')}
                    placeholder={t('invigUnassignedOption', 'Select teacher...')}
                  />
                </div>
                <CustomButton
                  type="button"
                  variant="card"
                  size="sm"
                  icon={PlusIcon}
                  disabled={!coPickerId}
                  onClick={handleAddCo}
                  className="shrink-0"
                >
                  {t('invigAddCoBtn', 'Add Co-Invigilator')}
                </CustomButton>
              </div>

              {coInvigilators.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap">
                  {coInvigilators.map((co) => (
                    <span
                      key={co.teacherId}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full theme-bg-surface text-xs font-semibold theme-text-primary shadow-2xs"
                    >
                      <span>{co.teacherName}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setCoInvigilators((prev) =>
                            prev.filter((c) => c.teacherId !== co.teacherId)
                          )
                        }
                        className="p-0.5 rounded-full hover:theme-bg-danger-soft hover:theme-danger bg-transparent border-0 cursor-pointer"
                      >
                        <TrashIcon className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <CustomInput
              type="textarea"
              rows={3}
              label={t('invigDrawerNotesLabel', 'Duty Instructions / Notes')}
              placeholder={t(
                'invigDrawerNotesPlaceholder',
                'Optional reporting time or room instructions...'
              )}
              value={notes}
              onChange={(val: string) => setNotes(val)}
            />
          </div>
        </DrawerSection>

        <DrawerFooter className="!mt-2 !pt-4 border-t-0" showAutoSave={false}>
          <div className="flex items-center justify-between gap-3 w-full">
            <CustomButton type="button" variant="card" size="md" onClick={onCancel}>
              {t('examFormCancel', 'Cancel')}
            </CustomButton>
            <CustomButton type="submit" variant="primary" size="md" icon={CheckIcon}>
              {t('invigDrawerSaveBtn', 'Save Assignment')}
            </CustomButton>
          </div>
        </DrawerFooter>
      </form>
    </DrawerContainer>
  );
}
