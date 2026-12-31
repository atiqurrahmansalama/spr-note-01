import React, { useMemo } from 'react';
import CustomButton from '../../../../../components/ui/CustomButton';
import EmptyState from '../../../../../components/ui/EmptyState';
import ActionMenu from '../../../../../components/ui/ActionMenu';
import {
  AlertCircleIcon,
  BuildingLibraryIcon,
  CalendarIcon,
  ClockIcon,
  EditIcon,
  RefreshIcon,
  TrashIcon,
  UserCheckIcon,
  UserIcon,
} from '../../../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../../../locales';
import { formatCleanRange, formatDateLabel } from '../../utils/examScheduleUtils';
import { UnifiedConflictItem } from '../../utils/scheduleConflictEngine';
import { DutyAttendanceStatus, InvigilationAssignment } from '../types';

export interface ShiftHallGridViewProps {
  assignments: InvigilationAssignment[];
  conflictMap: Map<string, UnifiedConflictItem[]>;
  disabled?: boolean;
  onEdit: (assignment: InvigilationAssignment) => void;
  onDelete: (assignment: InvigilationAssignment) => void;
  onQuickReplace: (assignment: InvigilationAssignment) => void;
}

const STATUS_STYLE: Record<DutyAttendanceStatus, { key: string; def: string; cls: string }> = {
  ASSIGNED: { key: 'invigStatusAssigned', def: 'Assigned', cls: 'theme-bg-app theme-text-primary' },
  CONFIRMED: { key: 'invigStatusConfirmed', def: 'Confirmed', cls: 'theme-bg-accent-soft theme-accent' },
  CHECKED_IN: { key: 'invigStatusCheckedIn', def: 'Checked In', cls: 'theme-bg-accent-soft theme-accent' },
  ABSENT: { key: 'invigStatusAbsent', def: 'Absent', cls: 'theme-bg-danger-soft theme-danger' },
  REPLACED: { key: 'invigStatusReplaced', def: 'Replaced', cls: 'theme-bg-warning-soft theme-warning' },
};

/**
 * ShiftHallGridView
 * Primary view for Tab 3: groups room-based invigilation hall cards by Exam Date and Shift.
 */
export default function ShiftHallGridView({
  assignments,
  conflictMap,
  disabled = false,
  onEdit,
  onDelete,
  onQuickReplace,
}: ShiftHallGridViewProps) {
  const { t, formatNumber } = useExamSchedulesTranslation();

  const groupedByDate = useMemo(() => {
    const map = new Map<string, InvigilationAssignment[]>();
    assignments.forEach((a) => {
      if (!map.has(a.examDate)) map.set(a.examDate, []);
      map.get(a.examDate)!.push(a);
    });
    return Array.from(map.entries()).map(([date, items]) => {
      const shiftMap = new Map<string, InvigilationAssignment[]>();
      items.forEach((it) => {
        const key = `${it.shiftId}___${it.shiftName}___${it.startTime}___${it.endTime}`;
        if (!shiftMap.has(key)) shiftMap.set(key, []);
        shiftMap.get(key)!.push(it);
      });
      return {
        date,
        shifts: Array.from(shiftMap.entries()).map(([meta, halls]) => {
          const [shiftId, shiftName, startTime, endTime] = meta.split('___');
          return { shiftId, shiftName, startTime, endTime, halls };
        }),
      };
    });
  }, [assignments]);

  if (assignments.length === 0) {
    return (
      <EmptyState
        icon={BuildingLibraryIcon}
        iconVariant="glow"
        size="lg"
        title={t('invigNoHallsTitle', 'No Invigilation Slots Found')}
        description={t(
          'invigNoHallsDesc',
          'Configure exam dates or schedule subjects first, or add a hall duty manually.'
        )}
        className="rounded-3xl theme-bg-surface"
      />
    );
  }

  return (
    <div className="@container space-y-5 text-start animate-fade-in">
      {groupedByDate.map((dateGroup) => (
        <div key={dateGroup.date} className="space-y-3">
          {/* Date Header */}
          <div className="flex items-center gap-2 px-1">
            <CalendarIcon className="w-4 h-4 theme-accent shrink-0" />
            <h3 className="text-sm font-bold theme-text-primary">
              {formatDateLabel(dateGroup.date)}
            </h3>
            <span className="text-[11px] font-mono theme-text-secondary">
              {dateGroup.date}
            </span>
          </div>

          {/* Shift Groups */}
          <div className="space-y-3">
            {dateGroup.shifts.map((shiftGroup) => (
              <div
                key={`${dateGroup.date}-${shiftGroup.shiftId}`}
                className="p-4 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-3"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <ClockIcon className="w-4 h-4 theme-accent shrink-0" />
                    <span className="text-xs font-bold theme-text-primary">
                      {shiftGroup.shiftName}
                    </span>
                    <span className="text-[11px] font-mono theme-text-secondary">
                      {formatCleanRange(shiftGroup.startTime, shiftGroup.endTime)}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full theme-bg-app theme-text-secondary">
                    {formatNumber(shiftGroup.halls.length, { useGrouping: false })}{' '}
                    {t('invigKpiTotalHalls', 'Total Hall Slots')}
                  </span>
                </div>

                <div className="grid grid-cols-1 @[580px]:grid-cols-2 @[960px]:grid-cols-3 gap-3">
                  {shiftGroup.halls.map((hall) => {
                    const conflicts = conflictMap.get(hall.id) || [];
                    const hasDanger = conflicts.some((c) => c.severity === 'danger');
                    const statusMeta = STATUS_STYLE[hall.status] || STATUS_STYLE.ASSIGNED;

                    return (
                      <div
                        key={hall.id}
                        className={`p-3.5 rounded-2xl border-0 space-y-2.5 transition-all ${
                          hasDanger
                            ? 'theme-bg-danger-soft'
                            : hall.leadInvigilatorId
                            ? 'theme-bg-app'
                            : 'theme-bg-warning-soft/55'
                        }`}
                      >
                        {/* Hall Title & Actions */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-bold theme-text-primary truncate">
                                {hall.roomNo}
                              </span>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                  hall.leadInvigilatorId
                                    ? statusMeta.cls
                                    : 'theme-bg-surface theme-warning'
                                }`}
                              >
                                {hall.leadInvigilatorId
                                  ? t(statusMeta.key, statusMeta.def)
                                  : t('invigStatusUnassigned', 'Unassigned')}
                              </span>
                            </div>
                            {hall.classes.length > 0 && (
                              <div className="text-[10px] theme-text-secondary truncate mt-0.5">
                                {hall.classes.join(', ')}
                              </div>
                            )}
                          </div>

                          {!disabled && (
                            <ActionMenu
                              align="right"
                              variant="ghost"
                              size="xs"
                              actions={[
                                {
                                  label: t('editExamination', 'Edit'),
                                  icon: EditIcon,
                                  onClick: () => onEdit(hall),
                                },
                                ...(hall.leadInvigilatorId
                                  ? [
                                      {
                                        label: t('invigReplaceBtn', 'Replace'),
                                        icon: RefreshIcon,
                                        onClick: () => onQuickReplace(hall),
                                      },
                                    ]
                                  : []),
                                { divider: true },
                                {
                                  label: t('routineBulkDelete', 'Delete'),
                                  icon: TrashIcon,
                                  variant: 'danger',
                                  danger: true,
                                  onClick: () => onDelete(hall),
                                },
                              ]}
                            />
                          )}
                        </div>

                        {/* Lead & Co-Invigilators */}
                        <div className="space-y-1.5 text-xs">
                          <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl theme-bg-surface">
                            <UserCheckIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
                            <div className="min-w-0 flex-1">
                              <div className="text-[9px] font-bold uppercase tracking-wider theme-text-secondary">
                                {t('invigLeadLabel', 'Lead Invigilator')}
                              </div>
                              <div className="text-xs font-bold theme-text-primary truncate">
                                {hall.leadInvigilatorName ||
                                  t('invigStatusUnassigned', 'Unassigned')}
                              </div>
                            </div>
                          </div>

                          {hall.coInvigilators.length > 0 && (
                            <div className="flex items-center gap-1.5 flex-wrap px-1">
                              {hall.coInvigilators.map((co) => (
                                <span
                                  key={co.teacherId}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg theme-bg-surface text-[10px] font-semibold theme-text-secondary"
                                >
                                  <UserIcon className="w-3 h-3 opacity-70" />
                                  <span>{co.teacherName}</span>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Subjects count & Replace note */}
                        <div className="flex items-center justify-between gap-2 text-[10px] theme-text-secondary pt-0.5">
                          <span className="truncate">
                            {hall.subjects.length > 0
                              ? hall.subjects.join(', ')
                              : hall.notes || ''}
                          </span>
                          {!disabled && !hall.leadInvigilatorId && (
                            <CustomButton
                              type="button"
                              variant="card"
                              size="xs"
                              onClick={() => onEdit(hall)}
                              className="h-6 px-2 text-[10px] shrink-0"
                            >
                              {t('invigKpiAssigned', 'Assign')}
                            </CustomButton>
                          )}
                        </div>

                        {hall.replacedFrom && (
                          <div className="text-[10px] font-semibold theme-warning flex items-center gap-1 px-1">
                            <RefreshIcon className="w-3 h-3 shrink-0" />
                            <span className="truncate">
                              {t('invigReplacedFrom', 'Replaced {name}', {
                                name: hall.replacedFrom.fromTeacherName || '-',
                              })}
                            </span>
                          </div>
                        )}

                        {conflicts.length > 0 && (
                          <div
                            className={`p-2 rounded-xl text-[10px] font-semibold flex items-start gap-1.5 ${
                              hasDanger
                                ? 'theme-bg-surface theme-danger'
                                : 'theme-bg-warning-soft theme-warning'
                            }`}
                          >
                            <AlertCircleIcon className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span className="leading-snug">{conflicts[0].message}</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
