import React, { useRef, useState, useEffect, useMemo, memo, useCallback } from 'react';
import {
  FilledCheckCircleIcon,
  FilledXCircleIcon,
  TimerIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CalendarIcon,
  TimelineIcon,
} from '@/components/ui/Icons';
import FullscreenButton from '@/components/ui/FullscreenButton';
import IconButton from '@/components/ui/IconButton';
import { AttendanceMatrixSkeleton } from '@/components/ui/ModuleSkeletons';
import DateHeaderCell from '@/components/common/DateHeaderCell';
import AttendanceCellContextMenu, { type AttendanceCellContextMenuData } from './AttendanceCellContextMenu';
import {
  ATTENDANCE_STATUSES,
  getAttendanceRateColor,
} from '@/constants/attendanceConstants';
import { useTranslation } from '@/i18n';

export interface DayHeaderItem {
  date?: string;
  day?: number | string;
  month?: number;
  year?: number;
  weekday?: string | number;
  is_weekend?: boolean;
  is_holiday?: boolean;
  is_disabled?: boolean;
  holiday_title?: string;
  calendar_event?: any;
  event_title?: string;
  event_color?: string;
  event_colors?: any;
  [key: string]: any;
}

export interface AttendanceRowTotals {
  present?: number;
  late?: number;
  absent?: number;
  half_day?: number;
  on_leave?: number;
  leave?: number;
  leave_count?: number;
  present_count?: number;
  late_count?: number;
  absent_count?: number;
  holiday_excused?: number;
  total_recorded?: number;
  attendance_rate?: number;
  rate?: number;
}

export interface AttendanceRowItem {
  id?: string | number;
  student_id?: string | number;
  user_id?: string | number;
  roll_number?: string | number;
  employee_id?: string | number;
  code?: string | number;
  name?: string;
  student_name?: string;
  user_name?: string;
  group_name?: string;
  class_name?: string;
  designation?: string;
  sub_title?: string;
  start_time?: string;
  end_time?: string;
  schedule_time?: string;
  department_name?: string;
  assigned_class_name?: string;
  checkpoint_name?: string;
  checkpoint_time?: string;
  period_name?: string;
  name_display?: string;
  role_title?: string;
  teacher_name?: string;
  warden_name?: string;
  period_count?: number;
  checkpoint_count?: number;
  period_index?: number;
  checkpoint_index?: number;
  period_slot_id?: string | number;
  checkpoint_id?: string | number;
  row_key?: string;
  daily_statuses?: Record<string, any>;
  records?: Record<string, any>;
  totals?: AttendanceRowTotals;
  [key: string]: any;
}

export interface AttendanceTableProps {
  matrixData?: any;
  daysHeader?: DayHeaderItem[];
  rows?: AttendanceRowItem[];
  idLabel?: string;
  nameLabel?: string;
  descriptorLabel?: string;
  descriptorIcon?: React.ComponentType<{ className?: string }>;
  showDescriptor?: boolean;
  showDescriptorIcon?: boolean;
  useSequentialRoll?: boolean;
  isEditing?: boolean;
  onToggleCell?: ((studentId: string | number, date: string, currentStatus?: string, slotId?: string | number) => void) | null;
  onInspectCell?: ((row: AttendanceRowItem, date: string, currentStatus?: string, slotId?: string | number, dayHeader?: DayHeaderItem) => void) | null;
  onAdminEditCell?: ((row: AttendanceRowItem, date: string, status?: string, slotId?: string | number) => void) | null;
  onDescriptorContextMenu?: ((row: AttendanceRowItem, e: React.MouseEvent) => void) | null;
  onInspectHistory?: ((row: AttendanceRowItem) => void) | null;
  isHijriEnabled?: boolean;
  selectedYear?: number | null;
  selectedMonth?: number | null;
  onRowClick?: ((id: string | number) => void) | null;
  onStudentClick?: ((id: string | number) => void) | null;
  onDateClick?: ((date: string) => void) | null;
  isLoading?: boolean;
  emptyMessage?: string;
  tableContainerClass?: string;
  showFooter?: boolean;
  totalCount?: number;
  totalCountLabel?: string;
  calculationBaselineDate?: string | null;
  calculationBaselineLabel?: string;
  isFullscreen?: boolean;
  onToggleFullscreen?: (() => void) | null;
}

/**
 * Ultra-lightweight memoized attendance cell using crisp letter pills (zero SVG / emoji overhead)
 * Reads edit-mode cursor & dot states purely via CSS group-data-[editing=true]/sheet
 * so toggling "Take Attendance" causes ZERO cell React re-renders.
 */
const AttendanceCell = memo(function AttendanceCell({
  dateStr,
  dayHeader,
  row,
  rowIdx,
  hasAdminEdit,
  hasInspectCell,
}: {
  dateStr: string;
  dayHeader: DayHeaderItem;
  row: AttendanceRowItem;
  rowIdx: number;
  hasAdminEdit: boolean;
  hasInspectCell: boolean;
}) {
  const isHoliday = Boolean(dayHeader.is_holiday || dayHeader.is_disabled);
  const dailyMap = row.daily_statuses || row.records || {};
  const targetDateKey = (dayHeader.date as string) || dateStr;
  const statusObj =
    dailyMap[targetDateKey] !== undefined
      ? dailyMap[targetDateKey]
      : dailyMap[dateStr] !== undefined
      ? dailyMap[dateStr]
      : dailyMap[dayHeader.day as number];
  const status = typeof statusObj === 'object' ? statusObj?.status : statusObj;

  // Determine earliest explicit activation boundary for this row (admission, joining, or slot start)
  const rowActivationDates = [row.effective_from, row.admission_date, row.joining_date]
    .filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();
  const rowActivationDate =
    rowActivationDates.length > 0 ? rowActivationDates[rowActivationDates.length - 1] : '';

  const isPreStart =
    status === 'NOT_APPLICABLE' ||
    Boolean(rowActivationDate && targetDateKey < rowActivationDate && (!status || status === 'NOT_APPLICABLE'));

  const hasEvent = Boolean(dayHeader.event_colors);
  const eventTitle =
    dayHeader.event_title || dayHeader.calendar_event?.title || dayHeader.holiday_title;

  const cellTitle = isPreStart
    ? rowActivationDate
      ? `Disabled — Attendance starts on ${rowActivationDate}`
      : 'Disabled — Attendance tracking had not started on this date'
    : eventTitle || (isHoliday ? dayHeader.holiday_title || 'Scheduled Holiday' : undefined);

  return (
    <div
      data-row-idx={rowIdx}
      data-date={dateStr}
      data-day={dayHeader.day !== undefined ? String(dayHeader.day) : undefined}
      data-holiday={isHoliday ? '1' : undefined}
      data-prestart={isPreStart ? '1' : undefined}
      data-prestart-date={rowActivationDate || undefined}
      title={cellTitle}
      className={`min-w-[34px] sm:min-w-[38px] flex-[1_1_34px] sm:flex-[1_1_38px] py-1.5 px-0.5 flex items-center justify-center font-mono text-[10px] border-r theme-border select-none ${
        hasEvent
          ? `${dayHeader.event_colors.bg} ${dayHeader.event_colors.text}`
          : isPreStart
          ? 'bg-zinc-500/[0.07] dark:bg-zinc-400/[0.07] opacity-40'
          : isHoliday
          ? 'bg-zinc-500/[0.04] dark:bg-zinc-400/[0.04] opacity-60'
          : ''
      } ${
        isHoliday || isPreStart
          ? 'cursor-default group-data-[editing=true]/sheet:cursor-default'
          : 'group-data-[editing=true]/sheet:cursor-pointer group-data-[editing=true]/sheet:hover:bg-[var(--bg-sub)]/60'
      } ${
        isPreStart
          ? ''
          : hasInspectCell || (hasAdminEdit && !isHoliday)
          ? 'cursor-context-menu hover:bg-[var(--bg-sub)]/40'
          : 'cursor-default'
      }`}
    >
      {isHoliday || isPreStart ? (
        <span className="text-[9px] opacity-30 font-bold select-none">--</span>
      ) : status === 'PRESENT' ? (
        <span
          className={`inline-flex items-center justify-center w-4 h-4 rounded-full ${ATTENDANCE_STATUSES.PRESENT.bgSoftClass} ${ATTENDANCE_STATUSES.PRESENT.textClass} text-[10px] font-bold leading-none`}
        >
          P
        </span>
      ) : status === 'ABSENT' ? (
        <span
          className={`inline-flex items-center justify-center w-4 h-4 rounded-full ${ATTENDANCE_STATUSES.ABSENT.bgSoftClass} ${ATTENDANCE_STATUSES.ABSENT.textClass} text-[10px] font-bold leading-none`}
        >
          A
        </span>
      ) : status === 'LATE' ? (
        <span
          className={`inline-flex items-center justify-center w-4 h-4 rounded-full ${ATTENDANCE_STATUSES.LATE.circleClass} text-[10px] font-bold leading-none`}
        >
          L
        </span>
      ) : status === 'ON_LEAVE' || status === 'LEAVE' ? (
        <span
          className={`inline-flex items-center justify-center w-4 h-4 rounded-full ${ATTENDANCE_STATUSES.ON_LEAVE.circleClass} text-[10px] font-bold leading-none`}
        >
          LV
        </span>
      ) : (
        <span className="inline-block opacity-35 font-mono text-xs select-none theme-text-secondary after:content-['—'] group-data-[editing=true]/sheet:w-2 group-data-[editing=true]/sheet:h-2 group-data-[editing=true]/sheet:rounded-full group-data-[editing=true]/sheet:bg-current group-data-[editing=true]/sheet:opacity-25 group-data-[editing=true]/sheet:after:content-none" />
      )}
    </div>
  );
});

/**
 * Memoized date header cell wrapper
 */
const AttendanceDateHeaderCol = memo(function AttendanceDateHeaderCol({
  dayData,
  fullDateStr,
  isHijriEnabled,
  onDateClick,
}: {
  dayData: DayHeaderItem;
  fullDateStr: string;
  isHijriEnabled: boolean;
  onDateClick?: ((date: string) => void) | null;
}) {
  const handleClick = useCallback(() => {
    if (onDateClick) onDateClick(fullDateStr);
  }, [onDateClick, fullDateStr]);

  return (
    <DateHeaderCell
      as="div"
      dayData={dayData}
      dateStr={fullDateStr}
      dayNum={dayData.day}
      weekday={dayData.weekday}
      isHijriEnabled={isHijriEnabled}
      hasEvent={Boolean(dayData.event_colors)}
      eventColors={dayData.event_colors}
      eventTitle={dayData.event_title || dayData.calendar_event?.title}
      isHoliday={Boolean(dayData.is_holiday || dayData.is_disabled)}
      holidayTitle={dayData.holiday_title}
      onClick={onDateClick ? handleClick : undefined}
      className="min-w-[34px] sm:min-w-[38px] flex-[1_1_34px] sm:flex-[1_1_38px] !border-b-0 flex items-center justify-center"
    />
  );
});

/**
 * Memoized Sticky Sheet Header — unified Flex geometry matching entity rows 1:1 with zero double borders
 */
const AttendanceSheetHeader = memo(function AttendanceSheetHeader({
  idLabel,
  nameLabel,
  descriptorLabel,
  DescriptorIcon,
  showDescriptor,
  showDescriptorIcon,
  daysHeader,
  selectedYear,
  selectedMonth,
  isHijriEnabled,
  onDateClick,
}: {
  idLabel: string;
  nameLabel: string;
  descriptorLabel: string;
  DescriptorIcon: React.ComponentType<{ className?: string }>;
  showDescriptor: boolean;
  showDescriptorIcon: boolean;
  daysHeader: DayHeaderItem[];
  selectedYear: number | null;
  selectedMonth: number | null;
  isHijriEnabled: boolean;
  onDateClick?: ((date: string) => void) | null;
}) {
  const isSparseDays = daysHeader.length > 0 && daysHeader.length <= 7;
  const nameColWidthClass = isSparseDays
    ? 'w-[148px] sm:w-[196px] shrink-0'
    : 'w-[124px] sm:w-[152px] shrink-0';

  return (
    <div className="sticky top-0 z-30 flex items-stretch w-max min-w-full theme-bg-sub border-b theme-border select-none">
      {/* Roll Column Header (Always sticky on left across mobile and desktop) */}
      <div className="sticky left-0 z-40 w-[42px] sm:w-[48px] shrink-0 py-2.5 px-1 border-r theme-border theme-bg-sub text-xs font-bold flex items-center justify-center">
        {idLabel}
      </div>
      {/* Student Name Column Header (Scrolls horizontally on small screens; sticky on md+) */}
      <div className={`md:sticky md:left-[48px] md:z-40 ${nameColWidthClass} py-2.5 px-2 border-r theme-border theme-bg-sub text-xs font-bold flex items-center text-start`}>
        {nameLabel}
      </div>

      {/* Right Proportional Flex Region (Matches EntitySlotRow 1:1 so sparse dates expand cleanly with zero blank space) */}
      <div className="flex-1 flex items-stretch min-w-0">
        {/* Descriptor Column Header */}
        {showDescriptor && (
          <div className="min-w-[112px] sm:min-w-[138px] flex-[2.2_1_112px] sm:flex-[2.2_1_138px] py-2 px-2 border-r theme-border text-xs font-bold flex items-center gap-1.5 text-start">
            {showDescriptorIcon && <DescriptorIcon className="w-3.5 h-3.5 theme-accent shrink-0" />}
            <span className="leading-tight whitespace-normal break-words">{descriptorLabel}</span>
          </div>
        )}

        {/* Dynamic Date Columns */}
        {daysHeader.map((d) => {
          const fullDateStr =
            d.date ||
            (selectedYear && selectedMonth
              ? `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`
              : String(d.day));

          return (
            <AttendanceDateHeaderCol
              key={d.date || d.day || fullDateStr}
              dayData={d}
              fullDateStr={fullDateStr}
              isHijriEnabled={isHijriEnabled}
              onDateClick={onDateClick}
            />
          );
        })}

        {/* Summary Metric Headers */}
        <div
          className={`min-w-[34px] sm:min-w-[38px] flex-[0.85_1_34px] sm:flex-[0.85_1_38px] py-2 flex items-center justify-center font-bold ${ATTENDANCE_STATUSES.PRESENT.textClass} border-r theme-border text-xs`}
          title="Present (P)"
        >
          P
        </div>
        <div
          className={`min-w-[34px] sm:min-w-[38px] flex-[0.85_1_34px] sm:flex-[0.85_1_38px] py-2 flex items-center justify-center font-bold ${ATTENDANCE_STATUSES.LATE.textClass} border-r theme-border text-xs`}
          title="Late (L)"
        >
          L
        </div>
        <div
          className={`min-w-[34px] sm:min-w-[38px] flex-[0.85_1_34px] sm:flex-[0.85_1_38px] py-2 flex items-center justify-center font-bold ${ATTENDANCE_STATUSES.ABSENT.textClass} border-r theme-border text-xs`}
          title="Absent (A)"
        >
          A
        </div>
        <div
          className={`min-w-[34px] sm:min-w-[38px] flex-[0.85_1_34px] sm:flex-[0.85_1_38px] py-2 flex items-center justify-center font-bold ${ATTENDANCE_STATUSES.ON_LEAVE.textClass} border-r theme-border text-xs`}
          title="Leave (LV)"
        >
          LV
        </div>
        <div
          className="min-w-[50px] sm:min-w-[56px] flex-[1.25_1_50px] sm:flex-[1.25_1_56px] py-2 px-1 flex items-center justify-center font-bold text-xs"
          title="Attendance Rate %"
        >
          Rate %
        </div>
      </div>
    </div>
  );
});

/**
 * Single Slot Row inside an Entity Block
 */
const EntitySlotRow = memo(function EntitySlotRow({
  row,
  idx,
  isLastInBlock,
  daysHeader,
  selectedYear,
  selectedMonth,
  showDescriptor,
  hasAdminEdit,
  hasInspectCell,
  hasDescriptorMenu,
  onInspectHistory,
}: {
  row: AttendanceRowItem;
  idx: number;
  isLastInBlock: boolean;
  daysHeader: DayHeaderItem[];
  selectedYear: number | null;
  selectedMonth: number | null;
  showDescriptor: boolean;
  hasAdminEdit: boolean;
  hasInspectCell: boolean;
  hasDescriptorMenu: boolean;
  onInspectHistory: AttendanceTableProps['onInspectHistory'];
}) {
  const descMain = row.start_time
    ? `${row.start_time} - ${row.end_time || '--:--'}`
    : row.schedule_time || row.checkpoint_name || row.department_name || row.assigned_class_name || '';
  const descSub = row.checkpoint_time || row.time || row.period_name || row.name_display || row.role_title || '';
  const descExtra =
    row.teacher_name ||
    row.slot_context ||
    (row.warden_name ? `Warden: ${row.warden_name}` : '');

  const totals = row.totals || {};
  let pCount = totals.present !== undefined ? totals.present : totals.present_count;
  let lCount = totals.late !== undefined ? totals.late : totals.late_count;
  let aCount = totals.absent !== undefined ? totals.absent : totals.absent_count;
  let lvCount = totals.on_leave !== undefined ? totals.on_leave : totals.leave_count;
  let rate = totals.attendance_rate !== undefined ? totals.attendance_rate : totals.rate;

  if (pCount === undefined || aCount === undefined) {
    let p = 0, l = 0, a = 0, lv = 0;
    const daily = row.daily_statuses || row.records || {};
    Object.values(daily).forEach((status) => {
      const st = typeof status === 'object' ? status?.status : status;
      if (st === 'PRESENT') p += 1;
      else if (st === 'LATE') l += 1;
      else if (st === 'ABSENT') a += 1;
      else if (st === 'ON_LEAVE' || st === 'LEAVE') lv += 1;
    });
    pCount = p;
    lCount = l;
    aCount = a;
    lvCount = lv;
    const total = p + l + a + lv;
    const effective = p + l;
    rate = total > 0 ? Math.round((effective / total) * 100) : 100;
  }

  return (
    <div
      className={`flex items-stretch flex-1 ${showDescriptor ? 'min-h-[54px]' : 'min-h-[46px]'} ${
        !isLastInBlock ? 'border-b theme-border' : ''
      } ${idx % 2 === 1 ? 'theme-bg-sub/20' : ''}`}
    >
      {/* Dedicated Descriptor Column (Period, Checkpoint, Department) */}
      {showDescriptor && (
        <div
          data-desc-row-idx={idx}
          title={hasDescriptorMenu ? 'Right-click to bulk mark entire period or override' : undefined}
          className={`min-w-[112px] sm:min-w-[138px] flex-[2.2_1_112px] sm:flex-[2.2_1_138px] px-2 py-1.5 border-r theme-border theme-bg-sub/30 flex flex-col justify-center ${
            hasDescriptorMenu ? 'cursor-context-menu hover:theme-bg-sub/60' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-1 group/desc">
            <div className="font-mono font-bold text-[11px] sm:text-xs theme-text-primary truncate min-w-0 flex-1 leading-tight">
              {descMain || '—'}
            </div>

            {onInspectHistory && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onInspectHistory(row);
                }}
                className="p-0.5 rounded text-zinc-400 hover:theme-accent hover:theme-bg-sub/60 opacity-70 group-hover/desc:opacity-100 shrink-0 cursor-pointer"
                title="Inspect schedule timeline & evolution"
                aria-label="Inspect History"
              >
                <TimelineIcon className="w-3 h-3" />
              </button>
            )}
          </div>

          {descSub && (
            <div className="text-[10px] theme-text-secondary font-medium truncate leading-tight mt-0.5" title={descSub}>
              {descSub}
            </div>
          )}

          {descExtra && (
            <div className="text-[9px] theme-accent font-semibold truncate leading-tight mt-0.5" title={descExtra}>
              {descExtra}
            </div>
          )}
        </div>
      )}

      {/* Day Status Cells */}
      {daysHeader.map((d) => {
        const dateStr =
          d.date ||
          (selectedYear && selectedMonth
            ? `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`
            : String(d.day));

        return (
          <AttendanceCell
            key={d.date || d.day || dateStr}
            dateStr={dateStr}
            dayHeader={d}
            row={row}
            rowIdx={idx}
            hasAdminEdit={hasAdminEdit}
            hasInspectCell={hasInspectCell}
          />
        );
      })}

      {/* Totals & Attendance Percentage */}
      <div className={`min-w-[34px] sm:min-w-[38px] flex-[0.85_1_34px] sm:flex-[0.85_1_38px] py-1.5 flex items-center justify-center font-bold font-mono ${ATTENDANCE_STATUSES.PRESENT.textClass} border-r theme-border`}>
        {pCount}
      </div>
      <div className={`min-w-[34px] sm:min-w-[38px] flex-[0.85_1_34px] sm:flex-[0.85_1_38px] py-1.5 flex items-center justify-center font-bold font-mono ${ATTENDANCE_STATUSES.LATE.textClass} border-r theme-border`}>
        {lCount}
      </div>
      <div className={`min-w-[34px] sm:min-w-[38px] flex-[0.85_1_34px] sm:flex-[0.85_1_38px] py-1.5 flex items-center justify-center font-bold font-mono ${ATTENDANCE_STATUSES.ABSENT.textClass} border-r theme-border`}>
        {aCount}
      </div>
      <div className={`min-w-[34px] sm:min-w-[38px] flex-[0.85_1_34px] sm:flex-[0.85_1_38px] py-1.5 flex items-center justify-center font-bold font-mono ${ATTENDANCE_STATUSES.ON_LEAVE.textClass} border-r theme-border`}>
        {lvCount ?? 0}
      </div>
      <div className="min-w-[50px] sm:min-w-[56px] flex-[1.25_1_50px] sm:flex-[1.25_1_56px] py-1.5 px-1 flex items-center justify-center font-bold font-mono text-xs">
        <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${getAttendanceRateColor(rate)}`}>
          {rate}%
        </span>
      </div>
    </div>
  );
});

/**
 * Contiguous Entity Block (groups Roll + fixed wrapping Name + 1..N Period/Checkpoint rows).
 * Uses native CSS `content-visibility: auto` so off-screen students skip layout/paint
 * automatically in C++ without React re-renders or scroll jumps.
 */
const EntityAttendanceBlock = memo(function EntityAttendanceBlock({
  blockRows,
  startIdx,
  entitySeq,
  useSequentialRoll,
  daysHeader,
  selectedYear,
  selectedMonth,
  showDescriptor,
  hasAdminEdit,
  hasInspectCell,
  hasDescriptorMenu,
  onInspectHistory,
  handleRowClick,
}: {
  blockRows: AttendanceRowItem[];
  startIdx: number;
  entitySeq: number;
  useSequentialRoll: boolean;
  daysHeader: DayHeaderItem[];
  selectedYear: number | null;
  selectedMonth: number | null;
  showDescriptor: boolean;
  hasAdminEdit: boolean;
  hasInspectCell: boolean;
  hasDescriptorMenu: boolean;
  onInspectHistory: AttendanceTableProps['onInspectHistory'];
  handleRowClick: ((id: string | number) => void) | null;
}) {
  const lead = blockRows[0];
  const rowId = lead.id || lead.student_id || startIdx;
  const rollVal = useSequentialRoll
    ? (lead.serial_number ?? entitySeq ?? startIdx + 1)
    : (lead.roll_number || lead.employee_id || lead.code || '—');
  const nameVal = lead.name || lead.student_name || lead.user_name || 'Member';
  const subVal = lead.group_name || lead.class_name || lead.designation || lead.sub_title;
  const estimatedHeight = blockRows.length * (showDescriptor ? 56 : 46);
  const isSparseDays = daysHeader.length > 0 && daysHeader.length <= 7;
  const nameColWidthClass = isSparseDays
    ? 'w-[148px] sm:w-[196px] shrink-0'
    : 'w-[124px] sm:w-[152px] shrink-0';

  return (
    <div
      data-block-height={estimatedHeight}
      className="flex items-stretch w-max min-w-full border-b theme-border last:border-b-0"
    >
      {/* Roll Column (Always sticky on left even on small screens) */}
      <div className="sticky left-0 z-20 w-[42px] sm:w-[48px] shrink-0 py-2 px-1 border-r theme-border theme-bg-surface flex items-center justify-center font-bold font-mono text-xs theme-text-primary">
        {rollVal}
      </div>
      {/* Fixed-Width Wrapping Student Name Column (Scrolls horizontally on small screens; sticky on md+) */}
      <div
        onClick={() => handleRowClick && handleRowClick(rowId)}
        className={`md:sticky md:left-[48px] md:z-20 ${nameColWidthClass} py-2 px-2 border-r theme-border theme-bg-surface flex flex-col justify-center text-start ${
          handleRowClick ? 'cursor-pointer hover:underline' : ''
        }`}
      >
        <div className="font-bold text-xs theme-text-primary whitespace-normal break-words leading-snug">
          {nameVal}
        </div>
        {subVal && (
          <div className="text-[10px] theme-text-secondary whitespace-normal break-words leading-tight mt-0.5">
            {subVal}
          </div>
        )}
      </div>

      {/* Stacked Slot Rows */}
      <div className="flex-1 flex flex-col min-w-0">
        {blockRows.map((row, innerIdx) => {
          const idx = startIdx + innerIdx;
          return (
            <EntitySlotRow
              key={row.row_key || `${rowId}_${row.period_slot_id || row.checkpoint_id || idx}`}
              row={row}
              idx={idx}
              isLastInBlock={innerIdx === blockRows.length - 1}
              daysHeader={daysHeader}
              selectedYear={selectedYear}
              selectedMonth={selectedMonth}
              showDescriptor={showDescriptor}
              hasAdminEdit={hasAdminEdit}
              hasInspectCell={hasInspectCell}
              hasDescriptorMenu={hasDescriptorMenu}
              onInspectHistory={onInspectHistory}
            />
          );
        })}
      </div>
    </div>
  );
});

/**
 * Universal High-Performance Attendance Matrix Component
 * Zero-lag native compositor scrolling using fixed-width Flex Entity Blocks + CSS `content-visibility: auto`.
 */
function AttendanceTable({
  matrixData = null,
  daysHeader: propDaysHeader = [],
  rows: propRows = [],
  idLabel = 'Roll',
  nameLabel = 'Name',
  descriptorLabel = 'Time & Period',
  descriptorIcon: DescriptorIcon = TimerIcon,
  showDescriptor = true,
  showDescriptorIcon = true,
  useSequentialRoll = false,
  isEditing = false,
  onToggleCell = null,
  onInspectCell = null,
  onAdminEditCell = null,
  onDescriptorContextMenu = null,
  onInspectHistory = null,
  isHijriEnabled = false,
  selectedYear = null,
  selectedMonth = null,
  onRowClick = null,
  onStudentClick = null,
  onDateClick = null,
  isLoading = false,
  emptyMessage = 'No attendance records found matching your filter criteria.',
  tableContainerClass = 'overflow-auto max-h-[75vh]',
  showFooter = true,
  totalCount = 0,
  totalCountLabel = '',
  calculationBaselineDate = null,
  calculationBaselineLabel = 'Calculated Since',
  isFullscreen = false,
  onToggleFullscreen = null,
}: AttendanceTableProps) {
  const { t, formatNumber } = useTranslation('common');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scrollState, setScrollState] = useState<{ scrollTop: number; viewportHeight: number }>({
    scrollTop: 0,
    viewportHeight: 680,
  });
  const [isPrinting, setIsPrinting] = useState<boolean>(false);
  const [cellContextMenu, setCellContextMenu] = useState<AttendanceCellContextMenuData | null>(null);

  const daysHeader = useMemo(() => {
    return propDaysHeader && propDaysHeader.length > 0 ? propDaysHeader : matrixData?.days_header || [];
  }, [propDaysHeader, matrixData?.days_header]);

  const rows = useMemo(() => {
    return propRows && propRows.length > 0 ? propRows : matrixData?.students_matrix || [];
  }, [propRows, matrixData?.students_matrix]);

  const hasRows = rows.length > 0;

  // Enable Shift + Mouse Wheel horizontal scrolling cleanly without attaching any scroll listener
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !hasRows) return;

    let shiftWheelAttached = false;
    const handleShiftWheel = (e: WheelEvent) => {
      if (e.shiftKey && e.deltaY !== 0) {
        el.scrollLeft += e.deltaY * 1.2;
        e.preventDefault();
      }
    };
    const attachShiftWheel = () => {
      if (!shiftWheelAttached) {
        el.addEventListener('wheel', handleShiftWheel, { passive: false });
        shiftWheelAttached = true;
      }
    };
    const detachShiftWheel = () => {
      if (shiftWheelAttached) {
        el.removeEventListener('wheel', handleShiftWheel);
        shiftWheelAttached = false;
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Shift') attachShiftWheel();
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Shift') detachShiftWheel();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', detachShiftWheel);
    return () => {
      detachShiftWheel();
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', detachShiftWheel);
    };
  }, [isFullscreen, isLoading, hasRows]);

  const blockSliceCacheRef = useRef<Map<string, AttendanceRowItem[]>>(new Map());

  // Group contiguous rows into entity blocks with stable slice references so clicking
  // one cell only re-renders that single student's block instead of all 150+ blocks
  const entityBlocks = useMemo(() => {
    const prevCache = blockSliceCacheRef.current;
    const nextCache = new Map<string, AttendanceRowItem[]>();
    const blocks: Array<{
      key: string;
      startIdx: number;
      entitySeq: number;
      blockRows: AttendanceRowItem[];
    }> = [];
    let idx = 0;
    let seq = 1;

    while (idx < rows.length) {
      const r = rows[idx];
      const entityKey = r.student_id ?? r.id ?? null;
      let endIdx: number;
      if (entityKey !== null && entityKey !== undefined && entityKey !== '') {
        const entityStr = String(entityKey);
        endIdx = idx + 1;
        while (
          endIdx < rows.length &&
          String(rows[endIdx].student_id ?? rows[endIdx].id ?? '') === entityStr
        ) {
          endIdx += 1;
        }
      } else {
        const slotCount = Math.max(1, Number(r.period_count || r.checkpoint_count || 1));
        endIdx = Math.min(rows.length, idx + slotCount);
      }
      const blkKey = `${idx}_${r.id || r.student_id || seq}`;

      const prevSlice = prevCache.get(blkKey);
      let isSame = Boolean(prevSlice && prevSlice.length === endIdx - idx);
      if (isSame && prevSlice) {
        for (let i = 0; i < prevSlice.length; i += 1) {
          if (prevSlice[i] !== rows[idx + i]) {
            isSame = false;
            break;
          }
        }
      }
      const blockRows = isSame && prevSlice ? prevSlice : rows.slice(idx, endIdx);
      nextCache.set(blkKey, blockRows);
      blocks.push({ key: blkKey, startIdx: idx, entitySeq: seq++, blockRows });
      idx = endIdx;
    }

    blockSliceCacheRef.current = nextCache;
    return blocks;
  }, [rows]);

  const VIRTUALIZE_THRESHOLD = 60;
  const VIRTUALIZE_ROW_THRESHOLD = 120;
  const OVERSCAN_BLOCKS = 3;
  const isVirtualized =
    !isPrinting &&
    (entityBlocks.length > VIRTUALIZE_THRESHOLD || rows.length > VIRTUALIZE_ROW_THRESHOLD);

  // Precompute prefix height offsets for O(log N) viewport slicing
  const blockMetrics = useMemo(() => {
    const rowPx = showDescriptor ? 54 : 46;
    const offsets = new Array<number>(entityBlocks.length + 1);
    offsets[0] = 0;
    for (let i = 0; i < entityBlocks.length; i += 1) {
      const h = entityBlocks[i].blockRows.length * rowPx + 1;
      offsets[i + 1] = offsets[i] + h;
    }
    return {
      offsets,
      totalHeight: offsets[entityBlocks.length] || 0,
    };
  }, [entityBlocks, showDescriptor]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onBeforePrint = () => setIsPrinting(true);
    const onAfterPrint = () => setIsPrinting(false);
    window.addEventListener('beforeprint', onBeforePrint);
    window.addEventListener('afterprint', onAfterPrint);
    return () => {
      window.removeEventListener('beforeprint', onBeforePrint);
      window.removeEventListener('afterprint', onAfterPrint);
    };
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !isVirtualized) return;

    let rafId: number | null = null;
    const syncViewport = () => {
      rafId = null;
      const nextTop = el.scrollTop;
      const nextHeight = el.clientHeight || 680;
      setScrollState((prev) =>
        Math.abs(prev.scrollTop - nextTop) < 16 && prev.viewportHeight === nextHeight
          ? prev
          : { scrollTop: nextTop, viewportHeight: nextHeight }
      );
    };

    syncViewport();

    const handleScroll = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(syncViewport);
      }
    };

    el.addEventListener('scroll', handleScroll, { passive: true });
    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        if (rafId === null) {
          rafId = window.requestAnimationFrame(syncViewport);
        }
      });
      resizeObserver.observe(el);
    }

    return () => {
      el.removeEventListener('scroll', handleScroll);
      resizeObserver?.disconnect();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [isVirtualized, isFullscreen, hasRows, isLoading, entityBlocks.length]);

  const { visibleBlocks, topSpacerHeight, bottomSpacerHeight } = useMemo(() => {
    if (!isVirtualized || entityBlocks.length === 0) {
      return {
        visibleBlocks: entityBlocks,
        topSpacerHeight: 0,
        bottomSpacerHeight: 0,
      };
    }

    const { offsets, totalHeight } = blockMetrics;
    const viewStart = Math.max(0, scrollState.scrollTop);
    const viewEnd = viewStart + Math.max(300, scrollState.viewportHeight);

    // Binary search first block overlapping viewStart
    let lo = 0;
    let hi = entityBlocks.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (offsets[mid + 1] <= viewStart) lo = mid + 1;
      else hi = mid;
    }
    const startIdx = Math.max(0, lo - OVERSCAN_BLOCKS);

    // Find last block overlapping viewEnd
    let endLo = startIdx;
    let endHi = entityBlocks.length - 1;
    while (endLo < endHi) {
      const mid = (endLo + endHi + 1) >>> 1;
      if (offsets[mid] < viewEnd) endLo = mid;
      else endHi = mid - 1;
    }
    const endIdx = Math.min(entityBlocks.length - 1, endLo + OVERSCAN_BLOCKS);

    const topPx = offsets[startIdx] || 0;
    const bottomPx = Math.max(0, totalHeight - (offsets[endIdx + 1] || totalHeight));

    return {
      visibleBlocks: entityBlocks.slice(startIdx, endIdx + 1),
      topSpacerHeight: topPx,
      bottomSpacerHeight: bottomPx,
    };
  }, [isVirtualized, entityBlocks, blockMetrics, scrollState]);

  // Aggregate summary metrics
  const summaryMetrics = useMemo(() => {
    let totalPresent = 0;
    let totalLate = 0;
    let totalAbsent = 0;
    let totalLeave = 0;

    rows.forEach((row: AttendanceRowItem) => {
      if (row.totals && row.totals.present !== undefined) {
        totalPresent += Number(row.totals.present || 0);
        totalLate += Number(row.totals.late || 0);
        totalAbsent += Number(row.totals.absent || 0);
        totalLeave += Number(row.totals.leave ?? row.totals.on_leave ?? 0);
        return;
      }
      const daily = row.daily_statuses || row.records || {};
      Object.values(daily).forEach((status) => {
        const st = typeof status === 'object' ? status?.status : status;
        if (st === 'PRESENT') totalPresent += 1;
        else if (st === 'LATE') totalLate += 1;
        else if (st === 'ABSENT') totalAbsent += 1;
        else if (st === 'ON_LEAVE' || st === 'LEAVE') totalLeave += 1;
      });
    });

    const attendedUnits = totalPresent + totalLate;
    const totalMarked = totalPresent + totalLate + totalAbsent + totalLeave;
    const overallRate = totalMarked > 0 ? Math.round((attendedUnits / totalMarked) * 100) : 100;

    return {
      present: totalPresent,
      late: totalLate,
      absent: totalAbsent,
      leave: totalLeave,
      rate: overallRate,
    };
  }, [rows]);

  const handleRowClick = onRowClick || onStudentClick;
  const countDisplay = totalCount !== undefined && totalCount > 0 ? totalCount : rows.length;
  const countLabelDisplay =
    totalCountLabel || `${t('attendanceFooter.totalRecords', 'Total')} ${nameLabel}`;

  // Event delegation for day cell clicks & context menus (zero per-cell closures)
  const handleBodyClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!isEditing || !onToggleCell) return;

      const cellEl = (e.target as HTMLElement).closest('[data-date]') as HTMLElement | null;
      if (!cellEl || cellEl.dataset.holiday === '1') return;

      const rowIdx = Number(cellEl.dataset.rowIdx);
      const dateStr = cellEl.dataset.date || '';
      const row = rows[rowIdx];
      if (!row || !dateStr) return;

      const dailyMap = row.daily_statuses || row.records || {};
      const statusObj =
        dailyMap[dateStr] !== undefined
          ? dailyMap[dateStr]
          : cellEl.dataset.day !== undefined
          ? dailyMap[cellEl.dataset.day]
          : undefined;
      const status = typeof statusObj === 'object' ? statusObj?.status : statusObj;
      const resolvedStatus = cellEl.dataset.prestart === '1' ? 'NOT_APPLICABLE' : status;
      const slotId = row.checkpoint_id || row.session_slot_id || row.period_slot_id || 'main';
      const rowId = row.id || row.student_id || rowIdx;

      onToggleCell(rowId, dateStr, resolvedStatus, slotId);
    },
    [isEditing, onToggleCell, rows]
  );

  const handleBodyContextMenu = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const targetEl = e.target as HTMLElement;

      // 1. Check if right-clicked on Time & Period / Descriptor column
      const descEl = targetEl.closest('[data-desc-row-idx]') as HTMLElement | null;
      if (descEl && onDescriptorContextMenu) {
        const rowIdx = Number(descEl.dataset.descRowIdx);
        const row = rows[rowIdx];
        if (row) {
          e.preventDefault();
          onDescriptorContextMenu(row, e);
          return;
        }
      }

      // 2. Otherwise handle right-click on attendance date cell -> Context Menu (Details & Override)
      const cellEl = targetEl.closest('[data-date]') as HTMLElement | null;
      if (!cellEl) return;

      const isHoliday = cellEl.dataset.holiday === '1';
      const isPreStart = cellEl.dataset.prestart === '1';
      const canInspect = Boolean(onInspectCell);
      const canOverride = Boolean(onAdminEditCell) && !isHoliday && !isPreStart;
      if (!canInspect && !canOverride) return;

      e.preventDefault();
      const rowIdx = Number(cellEl.dataset.rowIdx);
      const dateStr = cellEl.dataset.date || '';
      const row = rows[rowIdx];
      if (!row || !dateStr) return;

      const dailyMap = row.daily_statuses || row.records || {};
      const statusObj =
        dailyMap[dateStr] !== undefined
          ? dailyMap[dateStr]
          : cellEl.dataset.day !== undefined
          ? dailyMap[cellEl.dataset.day]
          : undefined;
      const status = typeof statusObj === 'object' ? statusObj?.status : statusObj;
      const slotId = row.checkpoint_id || row.session_slot_id || row.period_slot_id || 'main';
      const matchedDayHeader = daysHeader.find((d) => {
        const dKey =
          d.date ||
          (selectedYear && selectedMonth
            ? `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`
            : String(d.day));
        return dKey === dateStr;
      });
      const personName = String(row.name || row.student_name || row.user_name || 'Member');
      const slotLabel = showDescriptor
        ? String(
            row.checkpoint_name || row.period_name || row.name_display || row.schedule_time || ''
          ).trim() || undefined
        : undefined;

      setCellContextMenu({
        x: e.clientX,
        y: e.clientY,
        row,
        dateStr,
        status: isPreStart ? 'NOT_APPLICABLE' : status,
        slotId,
        matchedDayHeader,
        isHoliday,
        isPreStart,
        personName,
        slotLabel,
      });
    },
    [
      onAdminEditCell,
      onInspectCell,
      onDescriptorContextMenu,
      rows,
      daysHeader,
      selectedYear,
      selectedMonth,
      showDescriptor,
    ]
  );

  if (isLoading) {
    return (
      <AttendanceMatrixSkeleton
        showDescriptor={showDescriptor}
        dayColumnCount={daysHeader.length || 10}
      />
    );
  }

  if (!rows || rows.length === 0) {
    return (
      <div className="p-16 text-center text-xs theme-text-secondary">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div
      data-editing={isEditing ? 'true' : 'false'}
      className="group/sheet flex flex-col h-full select-none"
    >
      <div
        ref={containerRef}
        style={{
          overscrollBehavior: 'auto',
          WebkitOverflowScrolling: 'touch',
          touchAction: 'pan-x pan-y',
        }}
        className={`${tableContainerClass} scrollbar-none overflow-auto flex-1`}
      >
        <div className="w-max min-w-full text-[11px]">
          <AttendanceSheetHeader
            idLabel={idLabel}
            nameLabel={nameLabel}
            descriptorLabel={descriptorLabel}
            DescriptorIcon={DescriptorIcon}
            showDescriptor={showDescriptor}
            showDescriptorIcon={showDescriptorIcon}
            daysHeader={daysHeader}
            selectedYear={selectedYear}
            selectedMonth={selectedMonth}
            isHijriEnabled={isHijriEnabled}
            onDateClick={onDateClick}
          />

          <div
            onClick={handleBodyClick}
            onContextMenu={handleBodyContextMenu}
            className="flex flex-col w-max min-w-full"
          >
            {topSpacerHeight > 0 && (
              <div aria-hidden="true" style={{ height: `${topSpacerHeight}px`, flexShrink: 0 }} />
            )}
            {visibleBlocks.map((blk) => (
              <EntityAttendanceBlock
                key={blk.key}
                blockRows={blk.blockRows}
                startIdx={blk.startIdx}
                entitySeq={blk.entitySeq}
                useSequentialRoll={useSequentialRoll}
                daysHeader={daysHeader}
                selectedYear={selectedYear}
                selectedMonth={selectedMonth}
                showDescriptor={showDescriptor}
                hasAdminEdit={Boolean(onAdminEditCell)}
                hasInspectCell={!isEditing && Boolean(onInspectCell)}
                hasDescriptorMenu={Boolean(onDescriptorContextMenu)}
                onInspectHistory={onInspectHistory}
                handleRowClick={handleRowClick}
              />
            ))}
            {bottomSpacerHeight > 0 && (
              <div aria-hidden="true" style={{ height: `${bottomSpacerHeight}px`, flexShrink: 0 }} />
            )}
          </div>
        </div>
      </div>

      {/* Built-in Enterprise Footer Legend & Summary Metrics Strip */}
      {showFooter && (
        <div className="@container px-3.5 py-3 sm:px-4 border-t theme-border theme-bg-sub flex flex-col items-center @[780px]:flex-row @[780px]:items-center justify-between gap-3 text-[11px] theme-text-secondary shrink-0 select-none">
          {/* Left: Unified Letter-Badge Legend */}
          <div className="flex items-center justify-center @[780px]:justify-start gap-3 flex-wrap text-center @[780px]:text-start">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className={`w-4 h-4 rounded-full ${ATTENDANCE_STATUSES.PRESENT.bgSoftClass} ${ATTENDANCE_STATUSES.PRESENT.textClass} flex items-center justify-center text-[9px] font-bold font-mono`}>
                {t('attendanceFooter.presentCode', 'P')}
              </span>
              <span>{t('attendanceFooter.present', 'Present')}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className={`w-4 h-4 rounded-full ${ATTENDANCE_STATUSES.ABSENT.bgSoftClass} ${ATTENDANCE_STATUSES.ABSENT.textClass} flex items-center justify-center text-[9px] font-bold font-mono`}>
                {t('attendanceFooter.absentCode', 'A')}
              </span>
              <span>{t('attendanceFooter.absent', 'Absent')}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className={`w-4 h-4 rounded-full ${ATTENDANCE_STATUSES.LATE.circleClass} flex items-center justify-center text-[9px] font-bold font-mono`}>
                {t('attendanceFooter.lateCode', 'L')}
              </span>
              <span>{t('attendanceFooter.late', 'Late')}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className={`w-4 h-4 rounded-full ${ATTENDANCE_STATUSES.ON_LEAVE.circleClass} flex items-center justify-center text-[9px] font-bold font-mono`}>
                {t('attendanceFooter.leaveCode', 'LV')}
              </span>
              <span>{t('attendanceFooter.leave', 'Leave')}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="opacity-40 font-mono text-xs">—</span>
              <span>{t('attendanceFooter.unmarked', 'Unmarked')}</span>
            </span>
          </div>

          {/* Right: Clean Summary Stat Pills + Fullscreen Control */}
          <div className="flex items-center justify-center @[780px]:justify-end gap-1.5 sm:gap-2 flex-wrap">
            {calculationBaselineDate && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl theme-bg-surface shadow-2xs text-[11px] theme-text-secondary">
                <span>
                  {calculationBaselineLabel && calculationBaselineLabel !== 'Calculated Since'
                    ? calculationBaselineLabel
                    : t('attendanceFooter.calculatedSince', 'Calculated Since')}
                  :
                </span>
                <strong className="theme-text-primary font-semibold tabular-nums">{calculationBaselineDate}</strong>
              </span>
            )}
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl theme-bg-surface shadow-2xs text-[11px] theme-text-secondary">
              <span>{countLabelDisplay}:</span>
              <strong className="theme-text-primary font-bold font-mono tabular-nums">
                {formatNumber(countDisplay, { useGrouping: false })}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl theme-bg-surface shadow-2xs text-[11px]">
              <span className={ATTENDANCE_STATUSES.PRESENT.textClass}>{t('attendanceFooter.presentCode', 'P')}</span>
              <strong className={`${ATTENDANCE_STATUSES.PRESENT.textClass} font-bold font-mono tabular-nums`}>
                {formatNumber(summaryMetrics.present, { useGrouping: false })}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl theme-bg-surface shadow-2xs text-[11px]">
              <span className={ATTENDANCE_STATUSES.LATE.textClass}>{t('attendanceFooter.lateCode', 'L')}</span>
              <strong className={`${ATTENDANCE_STATUSES.LATE.textClass} font-bold font-mono tabular-nums`}>
                {formatNumber(summaryMetrics.late, { useGrouping: false })}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl theme-bg-surface shadow-2xs text-[11px]">
              <span className={ATTENDANCE_STATUSES.ABSENT.textClass}>{t('attendanceFooter.absentCode', 'A')}</span>
              <strong className={`${ATTENDANCE_STATUSES.ABSENT.textClass} font-bold font-mono tabular-nums`}>
                {formatNumber(summaryMetrics.absent, { useGrouping: false })}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl theme-bg-accent-soft text-[11px]">
              <span className="theme-accent font-medium">{t('attendanceFooter.rate', 'Rate')}</span>
              <strong className="theme-accent font-bold font-mono tabular-nums">
                {formatNumber(summaryMetrics.rate, { useGrouping: false })}%
              </strong>
            </span>

            {onToggleFullscreen && (
              <FullscreenButton
                isFullscreen={isFullscreen}
                onToggle={onToggleFullscreen}
                className="ms-0.5"
              />
            )}
          </div>
        </div>
      )}

      {/* Right-Click Date Cell Context Menu (Attendance Details & Admin Override) */}
      <AttendanceCellContextMenu
        contextMenu={cellContextMenu}
        onClose={() => setCellContextMenu(null)}
        onInspectCell={onInspectCell}
        onAdminEditCell={onAdminEditCell}
      />
    </div>
  );
}

/**
 * Universal Standalone Today Button Component
 */
export interface TodayButtonProps {
  onToday?: () => void;
  isToday?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  title?: string;
}

export function TodayButton({
  onToday,
  isToday = false,
  size = 'md',
  className = '',
  title = "Jump to Today's date",
}: TodayButtonProps) {
  if (!onToday) return null;
  const paddingClass = size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-xs';
  const iconClass = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';

  return (
    <button
      type="button"
      onClick={onToday}
      className={`flex items-center gap-1.5 rounded-xl border font-semibold transition-all shadow-xs select-none ${paddingClass} ${
        isToday
          ? 'theme-bg-accent-soft theme-accent border-[var(--accent-main)]/40 cursor-default'
          : 'theme-bg-sub hover:theme-bg-elevated border theme-border theme-text-secondary hover:theme-text-primary cursor-pointer active:scale-95'
      } ${className}`}
      title={title}
      aria-label="Go to Today"
    >
      <CalendarIcon className={`${iconClass} shrink-0`} />
      <span>Today</span>
    </button>
  );
}

/**
 * Universal Attendance Date Stepper Controls Component
 */
export interface AttendanceDateStepperProps {
  stepLabels?: { prev: string; next: string };
  onStepBackward?: () => void;
  onStepForward?: () => void;
  onToday?: () => void;
  currentLabel?: string;
  currentTooltip?: string;
  isToday?: boolean;
  isAtMinBound?: boolean;
  isAtMaxBound?: boolean;
  minBoundTooltip?: string;
  maxBoundTooltip?: string;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function AttendanceDateStepper({
  stepLabels = { prev: 'Prev Month', next: 'Next Month' },
  onStepBackward,
  onStepForward,
  onToday,
  currentLabel = 'Today',
  currentTooltip = "Jump to Today's date",
  isToday = false,
  isAtMinBound = false,
  isAtMaxBound = false,
  minBoundTooltip = 'Reached start of active Academic Year',
  maxBoundTooltip = 'Reached end of active Academic Year',
  className = '',
  size = 'md',
}: AttendanceDateStepperProps) {
  const prevTitle = isAtMinBound ? minBoundTooltip : (stepLabels?.prev || 'Previous');
  const nextTitle = isAtMaxBound ? maxBoundTooltip : (stepLabels?.next || 'Next');
  const resolvedCurrentLabel = currentLabel || 'Today';
  const resolvedCurrentTooltip = currentTooltip || resolvedCurrentLabel;

  const paddingClass = size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-xs';
  const iconClass = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';

  const buttonSize = size === 'sm' ? 'sm' : 'md';

  return (
    <div className={`flex items-center gap-1.5 sm:gap-2 shrink-0 ${className}`}>
      <IconButton
        icon={(props) => <ChevronLeftIcon {...props} className={`${props.className || ''} rtl:rotate-180`} />}
        onClick={onStepBackward}
        disabled={isAtMinBound}
        size={buttonSize}
        variant="sub"
        shape="rounded"
        title={prevTitle}
        ariaLabel={prevTitle}
        className="theme-bg-sub shadow-xs"
      />

      {onToday && (
        <button
          type="button"
          onClick={onToday}
          className={`flex items-center gap-1.5 rounded-xl border-0 font-semibold transition-all shadow-xs select-none ${paddingClass} ${
            isToday
              ? 'theme-bg-accent-soft theme-accent cursor-default'
              : 'theme-bg-sub hover:theme-bg-elevated theme-text-secondary hover:theme-text-primary cursor-pointer active:scale-95'
          }`}
          title={resolvedCurrentTooltip}
          aria-label={resolvedCurrentTooltip}
        >
          <CalendarIcon className={`${iconClass} shrink-0`} />
          <span>{resolvedCurrentLabel}</span>
        </button>
      )}

      <IconButton
        icon={(props) => <ChevronRightIcon {...props} className={`${props.className || ''} rtl:rotate-180`} />}
        onClick={onStepForward}
        disabled={isAtMaxBound}
        size={buttonSize}
        variant="sub"
        shape="rounded"
        title={nextTitle}
        ariaLabel={nextTitle}
        className="theme-bg-sub shadow-xs"
      />
    </div>
  );
}

/**
 * Universal Take / Edit Attendance Mode Toggle Button Component
 */
export interface TakeAttendanceButtonProps {
  isEditing?: boolean;
  onToggle?: () => void;
  activeLabel?: string;
  inactiveLabel?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  title?: string;
  disabled?: boolean;
  [key: string]: any;
}

export function TakeAttendanceButton({
  isEditing = false,
  onToggle,
  activeLabel = 'Done Marking',
  inactiveLabel = 'Take Attendance',
  size = 'md',
  className = '',
  title,
  disabled = false,
  ...rest
}: TakeAttendanceButtonProps) {
  if (!onToggle) return null;

  const sizeClasses = {
    sm: 'px-3 py-1.5 text-xs gap-1.5 rounded-xl',
    md: 'px-3.5 sm:px-4 py-2 text-xs font-semibold gap-1.5 rounded-xl',
    lg: 'px-4 py-2.5 text-sm font-bold gap-2 rounded-xl',
  };

  const iconSizes = {
    sm: 'w-3.5 h-3.5',
    md: 'w-4 h-4',
    lg: 'w-4.5 h-4.5',
  };

  const defaultTitle = isEditing
    ? 'Finish taking attendance and exit editing mode'
    : 'Enter interactive attendance taking and editing mode';

  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      className={`inline-flex items-center justify-center transition-all cursor-pointer select-none shadow-xs active:scale-95 disabled:opacity-50 disabled:cursor-default ${
        isEditing
          ? 'theme-bg-accent theme-accent-text hover:opacity-90 ring-2 ring-[var(--accent-main)]/40 shadow-sm'
          : 'theme-bg-accent theme-accent-text hover:opacity-90'
      } ${sizeClasses[size] || sizeClasses.md} ${className}`}
      title={title || defaultTitle}
      aria-label={isEditing ? activeLabel : inactiveLabel}
      {...rest}
    >
      {isEditing ? (
        <>
          <FilledCheckCircleIcon className={`${iconSizes[size] || iconSizes.md} shrink-0 drop-shadow-xs`} />
          <span>{activeLabel}</span>
        </>
      ) : (
        <>
          <TimerIcon className={`${iconSizes[size] || iconSizes.md} shrink-0`} />
          <span>{inactiveLabel}</span>
        </>
      )}
    </button>
  );
}

export default memo(AttendanceTable);
