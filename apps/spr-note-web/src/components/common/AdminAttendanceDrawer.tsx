import React, { useState, useMemo } from 'react';
import { DrawerContainer, CustomTimePicker } from '@repo/ui';
import CustomInput from '../ui/custom-input';
import CustomButton from '../ui/CustomButton';
import { calculateLateDelayMinutes } from '../../utils/attendanceTimingEngine';
import { CheckIcon, ClockIcon, UsersIcon, CalendarIcon } from '../ui/Icons';

export interface AdminAttendanceSavePayload {
  status: string;
  dateStr: string;
  in_time: string | null;
  late_minutes: number;
  remarks: string;
}

export interface AdminAttendanceDrawerProps {
  scope?: 'cell' | 'bulk';
  personName?: string;
  personSubtitle?: string;
  studentCount?: number;
  dateStr?: string;
  scheduledStartTime?: string;
  initialStatus?: string;
  initialInTime?: string;
  initialRemarks?: string;
  onSave?: (payload: AdminAttendanceSavePayload) => Promise<void> | void;
  onClose?: () => void;
}

const STATUS_OPTIONS = [
  {
    value: 'PRESENT',
    label: 'Present (On-Time)',
    description: 'Full presence recorded',
  },
  {
    value: 'LATE',
    label: 'Late Arrival',
    description: 'Arrived after scheduled start',
  },
  {
    value: 'ABSENT',
    label: 'Absent',
    description: 'Unexcused / Missing session',
  },
  {
    value: 'ON_LEAVE',
    label: 'Approved Leave',
    description: 'Authorized institutional leave',
  },
];

/**
 * Enterprise Admin Attendance Editor Drawer (TypeScript)
 * Supports both single-cell override and bulk entire-period attendance marking
 * using borderless @container soft-surface cards.
 */
export default function AdminAttendanceDrawer({
  scope = 'cell',
  personName = '',
  personSubtitle = '',
  studentCount = 0,
  dateStr: initialDateStr = '',
  scheduledStartTime = '',
  initialStatus = 'PRESENT',
  initialInTime = '',
  initialRemarks = '',
  onSave,
  onClose,
}: AdminAttendanceDrawerProps): React.JSX.Element {
  const [status, setStatus] = useState<string>(initialStatus || 'PRESENT');
  const [targetDate, setTargetDate] = useState<string>(
    initialDateStr || new Date().toISOString().slice(0, 10)
  );
  const [inTime, setInTime] = useState<string>(
    initialInTime || scheduledStartTime || '08:00'
  );
  const [remarks, setRemarks] = useState<string>(initialRemarks || '');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const lateDelay = useMemo(() => {
    if (status !== 'LATE' && status !== 'PRESENT') return 0;
    return calculateLateDelayMinutes(scheduledStartTime, inTime);
  }, [scheduledStartTime, inTime, status]);

  const handleSave = async () => {
    if (!onSave) return;
    setIsSubmitting(true);
    try {
      await onSave({
        status,
        dateStr: targetDate,
        in_time: status === 'PRESENT' || status === 'LATE' ? inTime : null,
        late_minutes: lateDelay,
        remarks,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <DrawerContainer padding="none" spacing="normal">
      <div className="@container space-y-5 text-start">
        {/* Header Summary Card */}
        <div className="p-4 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h4 className="text-sm font-bold theme-text-primary truncate flex items-center gap-2">
              {scope === 'bulk' && <UsersIcon className="w-4 h-4 theme-accent shrink-0" />}
              <span>{personName || 'Student / Staff'}</span>
            </h4>
            <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full theme-bg-accent-soft theme-accent border-0">
              {scope === 'bulk' && studentCount > 0
                ? `${studentCount} Students • ${targetDate}`
                : targetDate}
            </span>
          </div>
          {personSubtitle && (
            <p className="text-xs theme-text-secondary truncate">{personSubtitle}</p>
          )}
          {scheduledStartTime && (
            <div className="text-[11px] theme-text-secondary flex items-center gap-1.5 pt-1">
              <ClockIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
              <span>
                Scheduled Start: <strong className="theme-text-primary">{scheduledStartTime}</strong>
              </span>
            </div>
          )}
        </div>

        {/* Target Date Picker in Bulk Mode */}
        {scope === 'bulk' && (
          <div className="p-4 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider theme-text-secondary flex items-center gap-1.5">
              <CalendarIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
              <span>Target Date</span>
            </label>
            <CustomInput
              type="date"
              value={targetDate}
              onChange={(val) => setTargetDate(String(val || targetDate))}
              size="sm"
              fullWidth
            />
          </div>
        )}

        {/* Attendance Status Selection */}
        <div className="p-4 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-3">
          <label className="text-xs font-bold uppercase tracking-wider theme-text-secondary block">
            Attendance Status
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            {STATUS_OPTIONS.map((opt) => {
              const isSelected = status === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setStatus(opt.value)}
                  className={`p-3 @[380px]:p-3.5 rounded-2xl text-start transition cursor-pointer select-none border-0 relative flex flex-col justify-start min-w-0 ${
                    isSelected
                      ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25'
                      : 'theme-bg-app hover:theme-bg-elevated/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-1.5 mb-1 min-w-0">
                    <span className="text-xs font-bold theme-text-primary leading-snug break-words whitespace-normal min-w-0">
                      {opt.label}
                    </span>
                    {isSelected && (
                      <span className="w-5 h-5 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shadow-xs shrink-0">
                        <CheckIcon className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] theme-text-secondary leading-snug break-words whitespace-normal">
                    {opt.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Arrival Time Input (Present / Late) */}
        {(status === 'PRESENT' || status === 'LATE') && (
          <div className="p-4 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-2.5 animate-fade-in">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase tracking-wider theme-text-primary flex items-center gap-1.5">
                <ClockIcon className="w-4 h-4 theme-accent shrink-0" />
                <span>Actual Arrival Time (In-Time)</span>
              </label>
              {lateDelay > 0 && (
                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full theme-bg-warning-soft theme-warning border-0">
                  {lateDelay} mins late
                </span>
              )}
            </div>

            <CustomTimePicker
              value={inTime}
              onChange={(val: string) => setInTime(val)}
              placeholder="Select Time..."
            />
          </div>
        )}

        {/* Remarks */}
        <div className="p-4 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-2">
          <CustomInput
            type="textarea"
            label="Administrative Remarks / Notes"
            value={remarks}
            onChange={(val) => setRemarks(String(val ?? ''))}
            placeholder="e.g. Arrived late with guardian slip / Approved institutional override..."
            rows={3}
            fullWidth
          />
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2.5 pt-1">
          <CustomButton type="button" variant="sub" size="sm" onClick={onClose}>
            Cancel
          </CustomButton>
          <CustomButton
            type="button"
            variant="primary"
            size="sm"
            loading={isSubmitting}
            onClick={handleSave}
          >
            {scope === 'bulk' && studentCount > 0
              ? `Apply to ${studentCount} Students`
              : 'Save Changes'}
          </CustomButton>
        </div>
      </div>
    </DrawerContainer>
  );
}
