import React from 'react';
import CustomInput from '../../../../../components/ui/custom-input';
import CustomButton from '../../../../../components/ui/CustomButton';
import ActionMenu from '../../../../../components/ui/ActionMenu';
import { CustomTimePicker } from '@repo/ui';
import ReusableCalendar from '../../../../../components/common/ReusableCalendar';
import {
  AlertCircleIcon,
  ClockIcon,
  DotsVerticalIcon,
  PlusIcon,
  TrashIcon,
} from '../../../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../../../locales';
import { getShiftDurationMinutes } from '../../utils/examScheduleUtils';
import { ExamShiftsAndDatesFieldsProps } from '../types';
import ExamDateMappingGrid from './ExamDateMappingGrid';

/**
 * ExamShiftsAndDatesFields
 * Reusable 4-control scheduling block shared between Step 1 ("Examination Shifts & Dates")
 * and checked departments inside Step 2 ("Enable Department-Specific Date Windows"):
 * 1. Preparation Date Range
 * 2. Exam Date Range
 * 3. Examination Shifts
 * 4. Exam Schedule & Study Gaps
 */
export default function ExamShiftsAndDatesFields({
  startDate = '',
  endDate = '',
  onExamDateRangeSelect,
  prepStartDate = '',
  prepEndDate = '',
  onPrepDateRangeSelect,
  weekendDayIndexes = [],
  shifts = [],
  onAddShift,
  onRemoveShift,
  onShiftChange,
  scheduleDays = [],
  onScheduleDaysChange,
  dateError,
  prepDateError,
  defaultShiftsExpanded = false,
  defaultScheduleExpanded = false,
  nestedInSurface = false,
}: ExamShiftsAndDatesFieldsProps) {
  const { t, formatNumber } = useExamSchedulesTranslation();

  const hasPrepOverlap = Boolean(
    prepStartDate && prepEndDate && startDate && prepEndDate >= startDate
  );

  const inlinePrepDateError =
    prepDateError ||
    (prepStartDate && prepEndDate && prepEndDate < prepStartDate
      ? t(
          'examFormPrepEndDateBeforeStart',
          'Preparation end date cannot be earlier than start date.'
        )
      : undefined);

  const inlineDateError =
    dateError ||
    inlinePrepDateError ||
    (startDate && endDate && endDate < startDate
      ? t('examFormEndDateBeforeStart', 'Exam end date cannot be earlier than start date.')
      : undefined);

  const formatDurationLabel = (mins: number) => {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h > 0 && m > 0) {
      return t('examFormShiftDurationHoursMins', '{h}h {m}m', {
        h: formatNumber(h, { useGrouping: false }),
        m: formatNumber(m, { useGrouping: false }),
      });
    }
    if (h > 0) {
      return t('examFormShiftDurationHours', '{h}h', {
        h: formatNumber(h, { useGrouping: false }),
      });
    }
    return t('examFormShiftDurationMins', '{m}m', {
      m: formatNumber(m, { useGrouping: false }),
    });
  };

  const shiftsSummary =
    shifts.length === 0
      ? t('examFormNoShifts', 'No shifts configured')
      : shifts.length === 1
      ? t('examFormOneShift', '1 Shift ({name})', {
          name: shifts[0]?.name || t('examFormShiftFallback', 'Shift {index}', { index: 1 }),
        })
      : t('examFormManyShifts', '{count} Shifts ({names})', {
          count: formatNumber(shifts.length, { useGrouping: false }),
          names: shifts
            .map((s, idx) => s.name || t('examFormShiftFallback', 'Shift {index}', { index: idx + 1 }))
            .join(', '),
        });

  const shiftCardSurfaceClass = nestedInSurface
    ? 'theme-bg-surface shadow-2xs'
    : 'theme-bg-app';
  const shiftMetaSurfaceClass = nestedInSurface ? 'theme-bg-app' : 'theme-bg-surface';
  const shiftMenuHoverClass = nestedInSurface
    ? 'hover:theme-bg-app'
    : 'hover:theme-bg-surface';

  return (
    <div className="space-y-3.5">
      {/* 1. Preparation Date Range & 2. Exam Date Range */}
      <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3.5">
        <ReusableCalendar
          label={t('examFormPrepRangeLabel', 'Preparation Date Range')}
          placeholder={t('examFormPrepRangePlaceholder', 'Select preparation dates')}
          isRange={true}
          startDate={prepStartDate}
          endDate={prepEndDate}
          onRangeSelect={onPrepDateRangeSelect}
          clearable
        />
        <ReusableCalendar
          label={t('examFormDateRangeLabel', 'Exam Date Range')}
          placeholder={t('examFormDateRangePlaceholder', 'Select exam dates')}
          isRange={true}
          startDate={startDate}
          endDate={endDate}
          onRangeSelect={onExamDateRangeSelect}
          required
        />
      </div>

      {/* Date validation feedback */}
      {inlineDateError && (
        <div className="p-3 rounded-2xl theme-bg-danger-soft theme-danger text-xs font-medium flex items-center gap-2">
          <AlertCircleIcon className="w-4 h-4 shrink-0" />
          <span>{inlineDateError}</span>
        </div>
      )}
      {!inlineDateError && hasPrepOverlap && (
        <div className="p-3 rounded-2xl theme-bg-warning-soft theme-warning text-xs font-medium flex items-center gap-2">
          <AlertCircleIcon className="w-4 h-4 shrink-0" />
          <span>
            {t(
              'examFormPrepOverlapWarning',
              'Preparation dates overlap with the examination dates.'
            )}
          </span>
        </div>
      )}

      {/* 3. Collapsible Examination Shifts */}
      <CustomInput
        label={t('examFormShiftsLabel', 'Examination Shifts')}
        icon={ClockIcon}
        value={shiftsSummary}
        collapsible={true}
        defaultExpanded={defaultShiftsExpanded}
      >
        <div className="space-y-2.5">
          {shifts.map((shift, idx) => {
            const durationMins = getShiftDurationMinutes(shift.startTime, shift.endTime);
            const isInvalid = durationMins !== null && durationMins <= 0;

            return (
              <div
                key={shift.id || `shift-${idx}`}
                className={`p-3 rounded-2xl border-0 space-y-2.5 transition-all animate-fade-in ${
                  isInvalid ? 'theme-bg-danger-soft' : shiftCardSurfaceClass
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <span className="w-2 h-2 rounded-full theme-bg-accent shrink-0" />
                    <div className="flex-1 min-w-0">
                      <CustomInput
                        size="sm"
                        value={shift.name}
                        onChange={(val: string) => onShiftChange(idx, 'name', val)}
                        placeholder={t('examFormShiftNamePlaceholder', 'Enter shift name')}
                      />
                    </div>
                    {durationMins !== null && durationMins > 0 && (
                      <span
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold theme-text-secondary shrink-0 ${shiftMetaSurfaceClass}`}
                      >
                        {formatDurationLabel(durationMins)}
                      </span>
                    )}
                  </div>

                  {shifts.length > 1 && (
                    <ActionMenu
                      align="right"
                      variant="ghost"
                      size="xs"
                      showChevron={false}
                      icon={DotsVerticalIcon}
                      buttonClassName={`p-1.5 rounded-lg bg-transparent ${shiftMenuHoverClass} theme-text-secondary hover:theme-text-primary transition-colors border-0`}
                      items={[
                        {
                          id: 'delete-shift',
                          label: t('examFormRemoveShift', 'Remove this shift'),
                          icon: TrashIcon,
                          variant: 'danger',
                          onClick: () => onRemoveShift(idx),
                        },
                      ]}
                      ariaLabel={t('examFormRemoveShift', 'Remove this shift')}
                    />
                  )}
                </div>

                {/* Start & End Time always on one row even on small screens */}
                <div className="grid grid-cols-2 gap-2.5">
                  <CustomTimePicker
                    label={t('examFormStartTime', 'Start Time')}
                    placeholder="09:00 AM"
                    value={shift.startTime}
                    onChange={(val: string) => onShiftChange(idx, 'startTime', val)}
                  />
                  <CustomTimePicker
                    label={t('examFormEndTime', 'End Time')}
                    placeholder="11:00 AM"
                    value={shift.endTime}
                    onChange={(val: string) => onShiftChange(idx, 'endTime', val)}
                  />
                </div>

                {isInvalid && (
                  <div className="text-[11px] font-semibold theme-danger flex items-center gap-1.5">
                    <AlertCircleIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {t('examFormShiftInvalidTime', 'End time must be after start time')}
                    </span>
                  </div>
                )}
              </div>
            );
          })}

          {/* Compact Add Shift button */}
          <div className="flex justify-end pt-0.5">
            <CustomButton
              type="button"
              variant={nestedInSurface ? 'card' : 'app'}
              size="xs"
              icon={PlusIcon}
              onClick={onAddShift}
              className="h-8 px-3 whitespace-nowrap"
            >
              {t('examFormAddShift', 'Add Shift')}
            </CustomButton>
          </div>
        </div>
      </CustomInput>

      {/* 4. Interactive Day-by-Day Schedule & Study Gap Mapper */}
      <ExamDateMappingGrid
        startDate={startDate}
        endDate={endDate}
        scheduleDays={scheduleDays}
        shifts={shifts}
        weekendDayIndexes={weekendDayIndexes}
        onChange={onScheduleDaysChange}
        defaultExpanded={defaultScheduleExpanded}
        nestedInSurface={nestedInSurface}
      />
    </div>
  );
}
