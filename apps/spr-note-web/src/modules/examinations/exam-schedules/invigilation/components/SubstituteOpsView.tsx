import React, { useState } from 'react';
import CustomButton from '../../../../../components/ui/CustomButton';
import CustomSelect from '../../../../../components/ui/CustomSelect';
import EmptyState from '../../../../../components/ui/EmptyState';
import {
  CheckCircleIcon,
  PlusIcon,
  RefreshIcon,
  TrashIcon,
  UserCheckIcon,
} from '../../../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../../../locales';
import { formatCleanRange } from '../../utils/examScheduleUtils';
import {
  DutyAttendanceStatus,
  InvigilationAssignment,
  ReserveTeacherEntry,
} from '../types';
import { TeacherOption } from '../utils/invigilationRosterEngine';

export interface SubstituteOpsViewProps {
  assignments: InvigilationAssignment[];
  reservePool: ReserveTeacherEntry[];
  teacherPool: TeacherOption[];
  disabled?: boolean;
  onUpdateStatus: (id: string, status: DutyAttendanceStatus) => void;
  onSaveReservePool: (nextPool: ReserveTeacherEntry[]) => void;
  onOpenReplace: (assignment: InvigilationAssignment) => void;
}

/**
 * SubstituteOpsView
 * Exam-day operations desk: manage Reserve / Reliever pool, mark check-ins/absences,
 * and trigger one-click teacher replacement swaps.
 */
export default function SubstituteOpsView({
  assignments,
  reservePool,
  teacherPool,
  disabled = false,
  onUpdateStatus,
  onSaveReservePool,
  onOpenReplace,
}: SubstituteOpsViewProps) {
  const { t } = useExamSchedulesTranslation();
  const [selectedReserveId, setSelectedReserveId] = useState('');

  const availableForReserve = teacherPool
    .filter((tr) => !reservePool.some((r) => r.teacherId === tr.id))
    .map((tr) => ({ value: tr.id, label: tr.name }));

  const assignedHalls = assignments.filter((a) => Boolean(a.leadInvigilatorId));

  const handleAddReserve = () => {
    if (!selectedReserveId) return;
    const found = teacherPool.find((tr) => tr.id === selectedReserveId);
    if (!found) return;
    onSaveReservePool([
      ...reservePool,
      {
        teacherId: found.id,
        teacherName: found.name,
        departmentName: found.departmentName,
      },
    ]);
    setSelectedReserveId('');
  };

  const handleRemoveReserve = (teacherId: string) => {
    onSaveReservePool(reservePool.filter((r) => r.teacherId !== teacherId));
  };

  return (
    <div className="@container space-y-4 text-start animate-fade-in">
      {/* Reserve / Reliever Pool Card */}
      <div className="p-4 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold theme-text-primary flex items-center gap-2">
              <UserCheckIcon className="w-4 h-4 theme-accent" />
              <span>{t('invigReserveLabel', 'Reserve / Reliever Pool')}</span>
            </h3>
            <p className="text-xs theme-text-secondary">
              {t('invigReserveDesc', 'Teachers on standby for quick swap during exam day')}
            </p>
          </div>
          {!disabled && (
            <div className="flex items-center gap-2 min-w-[220px]">
              <div className="flex-1 min-w-[160px]">
                <CustomSelect
                  size="sm"
                  options={availableForReserve}
                  value={selectedReserveId}
                  onChange={(val: string) => setSelectedReserveId(val || '')}
                  placeholder={t('invigUnassignedOption', 'Select teacher...')}
                />
              </div>
              <CustomButton
                type="button"
                variant="card"
                size="xs"
                icon={PlusIcon}
                disabled={!selectedReserveId}
                onClick={handleAddReserve}
                className="h-8 shrink-0"
              >
                {t('invigReserveAddBtn', 'Add Reserve')}
              </CustomButton>
            </div>
          )}
        </div>

        {reservePool.length === 0 ? (
          <div className="p-3 rounded-2xl theme-bg-app text-xs theme-text-secondary">
            {t('invigReserveEmpty', 'No reserve teachers assigned yet.')}
          </div>
        ) : (
          <div className="flex items-center gap-2 flex-wrap">
            {reservePool.map((r) => (
              <div
                key={r.teacherId}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full theme-bg-app text-xs font-semibold theme-text-primary"
              >
                <span>{r.teacherName}</span>
                {!disabled && (
                  <button
                    type="button"
                    onClick={() => handleRemoveReserve(r.teacherId)}
                    className="p-0.5 rounded-full hover:theme-bg-danger-soft hover:theme-danger cursor-pointer bg-transparent border-0 transition-colors"
                    aria-label="Remove reserve"
                  >
                    <TrashIcon className="w-3 h-3" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Exam-Day Attendance & Quick Swap List */}
      {assignedHalls.length === 0 ? (
        <EmptyState
          icon={CheckCircleIcon}
          variant="minimal"
          size="md"
          title={t('invigViewOps', 'Substitute Ops')}
          description={t(
            'invigOpsEmpty',
            'No assigned hall duties found for exam-day operations.'
          )}
          className="rounded-3xl theme-bg-surface"
        />
      ) : (
        <div className="space-y-2.5">
          {assignedHalls.map((hall) => (
            <div
              key={hall.id}
              className="p-3.5 rounded-2xl theme-bg-surface border-0 shadow-2xs flex flex-col @[680px]:flex-row @[680px]:items-center justify-between gap-3"
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold theme-text-primary">
                    {hall.leadInvigilatorName}
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full theme-bg-app theme-text-secondary">
                    {hall.roomNo}
                  </span>
                  <span className="text-[10px] font-mono theme-text-secondary">
                    {hall.examDate} · {hall.shiftName} ({formatCleanRange(hall.startTime, hall.endTime)})
                  </span>
                </div>
                {hall.replacedFrom && (
                  <div className="text-[10px] font-semibold theme-warning">
                    {t('invigReplacedFrom', 'Replaced {name}', {
                      name: hall.replacedFrom.fromTeacherName || '-',
                    })}
                    {hall.replacedFrom.reason ? ` — ${hall.replacedFrom.reason}` : ''}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                {(
                  [
                    { id: 'CHECKED_IN', label: t('invigStatusCheckedIn', 'Checked In') },
                    { id: 'CONFIRMED', label: t('invigStatusConfirmed', 'Confirmed') },
                    { id: 'ABSENT', label: t('invigStatusAbsent', 'Absent') },
                  ] as Array<{ id: DutyAttendanceStatus; label: string }>
                ).map((st) => {
                  const active = hall.status === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => onUpdateStatus(hall.id, st.id)}
                      className={`px-2.5 py-1 rounded-xl text-[10px] font-bold border-0 transition-all cursor-pointer ${
                        active
                          ? st.id === 'ABSENT'
                            ? 'theme-bg-danger-soft theme-danger'
                            : 'theme-bg-accent theme-accent-text'
                          : 'theme-bg-app theme-text-secondary hover:theme-text-primary'
                      } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                      {st.label}
                    </button>
                  );
                })}

                {!disabled && (
                  <CustomButton
                    type="button"
                    variant="card"
                    size="xs"
                    icon={RefreshIcon}
                    onClick={() => onOpenReplace(hall)}
                    className="h-7 px-2.5"
                  >
                    {t('invigReplaceBtn', 'Replace')}
                  </CustomButton>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
