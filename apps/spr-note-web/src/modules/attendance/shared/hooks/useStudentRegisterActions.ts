import { useState, useCallback, useRef } from 'react';
import { bulkMarkStudentAttendance } from '@/api/attendance';
import { enqueueMutation } from '@/offline';
import {
  getAttendanceCellTimingState,
  cycleStatusWithinAllowed,
} from '@/utils/attendanceTimingEngine';
import {
  recordPendingAttendanceMark,
  clearPendingAttendanceMark,
} from '../utils/pendingMarksBuffer';
import { formatClassPeriodShortName } from './useStudentRegisterMatrix';
import type { PeriodSlotContextMenuData } from '../components/PeriodSlotContextMenu';
import type { AttendanceSlotItem, StudentRegisterMode } from '../types';

export interface UseStudentRegisterActionsParams {
  mode: StudentRegisterMode;
  activeTenantId?: string | null;
  isAdmin: boolean;
  minDate?: string;
  maxDate?: string;
  daysHeader: any[];
  rows: any[];
  activeSlots: AttendanceSlotItem[];
  slotLabel: string;
  totalStudents: number;
  engineModuleType: 'CLASS' | 'RESIDENTIAL';
  timingPolicy: any;
  updateCellOptimistically: (
    studentId: string | number,
    slotId: string | number,
    dateStr: string,
    nextStatus: string
  ) => void;
  refreshPendingOutbox: () => void;
  showToast: (msg: string, type?: string) => void;
  t: (key: string, fallback: string, params?: Record<string, any>) => string;
}

/**
 * Encapsulates single-cell toggle, bulk period marking, offline persistence,
 * and Time & Period context-menu coordination for StudentAttendanceRegister.
 */
export function useStudentRegisterActions({
  mode,
  activeTenantId,
  isAdmin,
  minDate,
  maxDate,
  daysHeader,
  rows,
  activeSlots,
  slotLabel,
  totalStudents,
  engineModuleType,
  timingPolicy,
  updateCellOptimistically,
  refreshPendingOutbox,
  showToast,
  t,
}: UseStudentRegisterActionsParams) {
  const [periodContextMenu, setPeriodContextMenu] =
    useState<PeriodSlotContextMenuData | null>(null);
  const rowsRef = useRef<any[]>(rows);
  rowsRef.current = rows;
  const activeSlotsRef = useRef<AttendanceSlotItem[]>(activeSlots);
  activeSlotsRef.current = activeSlots;

  const resolveDefaultTargetDate = useCallback((): string => {
    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    if (Array.isArray(daysHeader) && daysHeader.length > 0) {
      const todayHeader = daysHeader.find((d: any) => d.date === todayIso);
      if (todayHeader) return todayIso;
      const firstActive = daysHeader.find((d: any) => !d.is_disabled);
      return firstActive?.date || daysHeader[0]?.date || todayIso;
    }
    return todayIso;
  }, [daysHeader]);

  const persistCellMark = useCallback(
    async (
      studentId: string | number,
      targetSlotId: string | number,
      dateStr: string,
      nextStatus: string,
      extra?: { in_time?: string; remarks?: string }
    ) => {
      const normalizedSlotId = String(targetSlotId || 'main');
      updateCellOptimistically(studentId, normalizedSlotId, dateStr, nextStatus);

      const numericStudentId = Number(studentId);
      const resolvedStudentId = !Number.isNaN(numericStudentId) ? numericStudentId : studentId;
      const isDefaultClassSlot =
        mode === 'class' &&
        (!normalizedSlotId || normalizedSlotId === 'main' || normalizedSlotId === 'DEFAULT');

      const payload =
        mode === 'residential'
          ? {
              date: dateStr,
              override_holiday: true,
              session_slot_id: normalizedSlotId,
              records: [
                {
                  student_id: resolvedStudentId,
                  session_slot_id: normalizedSlotId,
                  status: nextStatus || 'UNMARKED',
                  in_time: extra?.in_time || undefined,
                  remarks: extra?.remarks || '',
                },
              ],
            }
          : {
              date: dateStr,
              ...(isDefaultClassSlot ? {} : { period_slot_id: normalizedSlotId }),
              records: [
                {
                  student_id: resolvedStudentId,
                  ...(isDefaultClassSlot ? {} : { period_slot_id: normalizedSlotId }),
                  status: nextStatus || 'UNMARKED',
                  in_time: extra?.in_time || undefined,
                  remarks: extra?.remarks || '',
                },
              ],
            };

      const markKey = recordPendingAttendanceMark(mode, activeTenantId, {
        studentId: String(studentId),
        slotId: normalizedSlotId,
        date: dateStr,
        status: nextStatus || 'UNMARKED',
        payload,
      });
      const markTimestamp = Date.now();

      try {
        if (navigator.onLine) {
          await bulkMarkStudentAttendance(payload);
          clearPendingAttendanceMark(mode, activeTenantId, markKey, markTimestamp);
        } else {
          throw new Error('Offline');
        }
      } catch {
        try {
          await enqueueMutation({
            module: 'attendance',
            tenantId: activeTenantId && activeTenantId !== 'ALL' ? String(activeTenantId) : undefined,
            action: 'CREATE',
            endpoint: '/api/v1/attendance/students/bulk-mark/',
            payload,
            metadata: { studentId, slotId: normalizedSlotId, date: dateStr, status: nextStatus },
          });
          clearPendingAttendanceMark(mode, activeTenantId, markKey, markTimestamp);
          showToast(
            t('offlineSaved', 'Attendance recorded offline. Will sync automatically when connected.'),
            'info'
          );
          refreshPendingOutbox();
        } catch {
          // Retained in pendingMarksBuffer for automatic recovery
        }
      }
    },
    [mode, activeTenantId, updateCellOptimistically, refreshPendingOutbox, showToast, t]
  );

  const handleToggleCell = useCallback(
    (
      studentId: string | number,
      dateStr: string,
      currentStatus: string | undefined,
      targetSlotId: string | number | undefined
    ) => {
      const normalizedSlotId = String(targetSlotId || 'main');
      const matchedRow = rowsRef.current.find(
        (r: any) =>
          String(r.id || r.student_id) === String(studentId) &&
          String(r.checkpoint_id || r.session_slot_id || r.period_slot_id || 'main') ===
            normalizedSlotId
      );
      const rowDates = [matchedRow?.effective_from, matchedRow?.admission_date]
        .filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))
        .sort();
      const rowActivationDate = rowDates.length > 0 ? rowDates[rowDates.length - 1] : '';

      if (
        currentStatus === 'NOT_APPLICABLE' ||
        (rowActivationDate && dateStr < rowActivationDate)
      ) {
        showToast(
          rowActivationDate
            ? t(
                'attendanceNotStartedError',
                'Attendance cannot be marked before {{date}} (activation/admission start date).',
                { date: rowActivationDate }
              )
            : t(
                'attendanceNotStartedGenericError',
                'Attendance tracking had not started on {{date}}. Marking is disabled.',
                { date: dateStr }
              ),
          'error'
        );
        return;
      }

      if (!isAdmin && ((minDate && dateStr < minDate) || (maxDate && dateStr > maxDate))) {
        showToast(
          t('outsideAcademicYear', 'Attendance cannot be marked outside the active Academic Year.'),
          'warning'
        );
        return;
      }

      const dayMeta = daysHeader.find((d: any) => d.date === dateStr);
      if (dayMeta?.is_disabled) {
        showToast(
          t('attendanceDisabledDate', 'Attendance is disabled for {{date}} ({{reason}}).', {
            date: dateStr,
            reason: dayMeta.holiday_title || t('restrictedEvent', 'Restricted Event'),
          }),
          'warning'
        );
        return;
      }

      const slotObj = activeSlots.find((s) => String(s.id) === normalizedSlotId);
      const timingState = getAttendanceCellTimingState({
        moduleType: engineModuleType,
        targetDate: dateStr,
        startTime: slotObj?.time || slotObj?.start_time || '',
        policy: timingPolicy,
        isAdmin,
        currentStatus: currentStatus || '',
      });

      if (!timingState.isEditable) {
        showToast(
          timingState.tooltip ||
            t('editWindowRestricted', 'Attendance marking is locked outside the configured policy window.'),
          'warning'
        );
        return;
      }

      const nextStatus = cycleStatusWithinAllowed(currentStatus, timingState.allowedStatuses);
      persistCellMark(studentId, normalizedSlotId, dateStr, nextStatus);
    },
    [
      isAdmin,
      minDate,
      maxDate,
      daysHeader,
      activeSlots,
      engineModuleType,
      timingPolicy,
      persistCellMark,
      showToast,
      t,
    ]
  );

  const handleBulkMarkSlot = useCallback(
    async (
      slotId: string,
      dateStr: string,
      nextStatus: string,
      extra?: { in_time?: string; remarks?: string }
    ) => {
      const normalizedSlotId = String(slotId || 'main');
      if (!isAdmin && ((minDate && dateStr < minDate) || (maxDate && dateStr > maxDate))) {
        showToast(
          t('outsideAcademicYear', 'Attendance cannot be marked outside the active Academic Year.'),
          'warning'
        );
        return;
      }

      const dayMeta = daysHeader.find((d: any) => d.date === dateStr);
      if (!isAdmin && dayMeta?.is_disabled) {
        showToast(
          t('attendanceDisabledDate', 'Attendance is disabled for {{date}} ({{reason}}).', {
            date: dateStr,
            reason: dayMeta.holiday_title || t('restrictedEvent', 'Restricted Event'),
          }),
          'warning'
        );
        return;
      }

      const currentRows = rowsRef.current || [];
      const scopedRows = currentRows.filter((r: any) => {
        if (!normalizedSlotId || normalizedSlotId === 'ALL') return true;
        const rowSlot = String(r.checkpoint_id || r.session_slot_id || r.period_slot_id || 'main');
        return rowSlot === normalizedSlotId;
      });
      const candidateRows = scopedRows.length > 0 ? scopedRows : currentRows;

      // Enforce activation/effective_from & student admission_date bounds on bulk mark
      const slotMeta = activeSlotsRef.current.find((s) => String(s.id) === normalizedSlotId);
      const slotStart = slotMeta?.effective_from || candidateRows[0]?.effective_from || '';
      if (slotStart && dateStr < slotStart) {
        showToast(
          t(
            'attendanceNotStartedError',
            'Attendance cannot be marked before {{date}} (activation/admission start date).',
            { date: slotStart }
          ),
          'error'
        );
        return;
      }

      const eligibleCandidateRows = candidateRows.filter((r: any) => {
        const adm = r.admission_date || '';
        const eff = r.effective_from || '';
        const bound = [adm, eff].filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort().pop() || '';
        return !bound || dateStr >= bound;
      });

      const distinctStudentIds = Array.from(
        new Set<string>(
          eligibleCandidateRows.map((r: any) => String(r.id || r.student_id || '')).filter(Boolean)
        )
      );

      if (distinctStudentIds.length === 0) {
        showToast(
          t(
            'attendanceNotStartedGenericError',
            'No active students eligible for attendance on {{date}} (check admission/start dates).',
            { date: dateStr }
          ),
          'error'
        );
        return;
      }

      distinctStudentIds.forEach((sid) => {
        updateCellOptimistically(sid, normalizedSlotId, dateStr, nextStatus);
      });

      const isDefaultClassSlot =
        mode === 'class' &&
        (!normalizedSlotId || normalizedSlotId === 'main' || normalizedSlotId === 'DEFAULT');

      const records = distinctStudentIds.map((sid) => {
        const numericId = Number(sid);
        const resolvedId = !Number.isNaN(numericId) ? numericId : sid;
        return {
          student_id: resolvedId,
          ...(mode === 'residential'
            ? { session_slot_id: normalizedSlotId }
            : isDefaultClassSlot
            ? {}
            : { period_slot_id: normalizedSlotId }),
          status: nextStatus || 'UNMARKED',
          in_time: extra?.in_time || undefined,
          remarks: extra?.remarks || '',
        };
      });

      const payload =
        mode === 'residential'
          ? {
              date: dateStr,
              override_holiday: true,
              session_slot_id: normalizedSlotId,
              records,
            }
          : {
              date: dateStr,
              ...(isDefaultClassSlot ? {} : { period_slot_id: normalizedSlotId }),
              ...(isAdmin ? { override_holiday: true } : {}),
              records,
            };

      try {
        if (navigator.onLine) {
          await bulkMarkStudentAttendance(payload);
        } else {
          throw new Error('Offline');
        }
        showToast(
          t('bulkAttendanceUpdatedToast', 'Marked {{count}} students as {{status}} for {{date}}', {
            count: distinctStudentIds.length,
            status: nextStatus,
            date: dateStr,
          }),
          'success'
        );
      } catch {
        try {
          await enqueueMutation({
            module: 'attendance',
            tenantId: activeTenantId && activeTenantId !== 'ALL' ? String(activeTenantId) : undefined,
            action: 'CREATE',
            endpoint: '/api/v1/attendance/students/bulk-mark/',
            payload,
            metadata: {
              scope: 'bulk',
              slotId: normalizedSlotId,
              date: dateStr,
              status: nextStatus,
              count: distinctStudentIds.length,
            },
          });
          showToast(
            t('offlineSaved', 'Attendance recorded offline. Will sync automatically when connected.'),
            'info'
          );
          refreshPendingOutbox();
        } catch {
          showToast(t('saveFailed', 'Could not save bulk attendance changes.'), 'error');
        }
      }
    },
    [
      isAdmin,
      minDate,
      maxDate,
      daysHeader,
      updateCellOptimistically,
      mode,
      showToast,
      t,
      refreshPendingOutbox,
    ]
  );

  const handleDescriptorContextMenu = useCallback(
    (row: any, e: React.MouseEvent) => {
      if (!row) return;
      const resolvedSlotId = String(
        row.checkpoint_id || row.session_slot_id || row.period_slot_id || 'main'
      );
      const slotObj = (activeSlotsRef.current || []).find((s) => String(s.id) === resolvedSlotId);
      const rawSlotName = slotObj?.name || row.checkpoint_name || row.period_name || slotLabel;
      const slotDisplayName =
        mode === 'class'
          ? formatClassPeriodShortName(rawSlotName, slotObj?.order ?? row.period_order)
          : rawSlotName;

      const matchingStudents = new Set(
        (rowsRef.current || [])
          .filter(
            (r: any) =>
              String(r.checkpoint_id || r.session_slot_id || r.period_slot_id || 'main') ===
              resolvedSlotId
          )
          .map((r: any) => String(r.id || r.student_id || ''))
          .filter(Boolean)
      );

      setPeriodContextMenu({
        x: e.clientX,
        y: e.clientY,
        row,
        slotId: resolvedSlotId,
        slotDisplayName,
        defaultDate: resolveDefaultTargetDate(),
        studentCount: matchingStudents.size || totalStudents || 0,
      });
    },
    [slotLabel, mode, resolveDefaultTargetDate, totalStudents]
  );

  return {
    periodContextMenu,
    setPeriodContextMenu,
    resolveDefaultTargetDate,
    persistCellMark,
    handleToggleCell,
    handleBulkMarkSlot,
    handleDescriptorContextMenu,
  };
}
