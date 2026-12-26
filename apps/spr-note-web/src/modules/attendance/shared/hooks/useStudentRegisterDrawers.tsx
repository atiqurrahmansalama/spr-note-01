import React, { useCallback, useRef, Suspense, lazy } from 'react';
import { ClockIcon, TimelineIcon, QrCodeIcon, InfoIcon } from '@/components/ui/Icons';
import AttendanceCellDetailsDrawer from '../components/AttendanceCellDetailsDrawer';
import AttendanceRegisterDetailsDrawer, {
  type RegisterScopeBadgeItem,
} from '../components/AttendanceRegisterDetailsDrawer';
import { useAttendanceRegisterDetailsTranslation } from '../components/register-details/locales';
import { useQrAttendanceTranslation } from '@/modules/attendance/qr-scanner/locales';
import type { DayHeaderItem } from '../components/AttendanceTable';
import AdminAttendanceDrawer from '../components/AdminAttendanceDrawer';
import ScheduleTimelineDrawer from '@/components/common/ScheduleTimelineDrawer';
import { useRightSidebar, useDrawerRegistration } from '@/context/RightSidebarContext';
import { formatClassPeriodShortName } from './useStudentRegisterMatrix';
import type { AttendanceSlotItem, StudentRegisterMode } from '../types';

const QrQuickScanDrawer = lazy(() =>
  import('@/modules/attendance/qr-scanner').then((m) => ({
    default: m.QrQuickScanDrawer,
  }))
);

export interface UseStudentRegisterDrawersParams {
  mode: StudentRegisterMode;
  title: string;
  slotLabel: string;
  timelineDrawerKey: string;
  timelineTitle: string;
  adminOverrideTitle: string;
  activeSlots: AttendanceSlotItem[];
  rows: any[];
  daysHeader?: DayHeaderItem[];
  activeTenantId?: string | null;
  activeAcademicYear?: { name?: string; startDate?: string; endDate?: string } | null;
  minDate?: string;
  maxDate?: string;
  gregorianTitle?: string;
  hijriTitle?: string;
  timingPolicy?: Record<string, any> | null;
  pendingSyncCount?: number;
  registerScopeSummary?: RegisterScopeBadgeItem[];
  isAdmin?: boolean;
  isHijriEnabled?: boolean;
  totalStudents: number;
  selectedSlotId: string;
  selectedClassId: string;
  filteredAllowedStudentIds: string[];
  entityRollMap?: Record<string, string | number> | null;
  qrScopeLabel?: string;
  resolveDefaultTargetDate: () => string;
  persistCellMark: (
    studentId: string | number,
    targetSlotId: string | number,
    dateStr: string,
    nextStatus: string,
    extra?: { in_time?: string; remarks?: string }
  ) => Promise<void>;
  handleBulkMarkSlot: (
    slotId: string,
    dateStr: string,
    nextStatus: string,
    extra?: { in_time?: string; remarks?: string }
  ) => Promise<void>;
  updateCellOptimistically: (
    studentId: string | number,
    slotId: string | number,
    dateStr: string,
    nextStatus: string
  ) => void;
  loadMatrix: () => void;
  showToast: (msg: string, type?: string) => void;
  t: (key: string, fallback: string, params?: Record<string, any>) => string;
}

/**
 * Registers URL-synced drawers (`timelineDrawerKey`, `admin-attendance-override`,
 * and `qr-attendance`) and exposes clean drawer launcher callbacks.
 */
export function useStudentRegisterDrawers({
  mode,
  title,
  slotLabel,
  timelineDrawerKey,
  timelineTitle,
  adminOverrideTitle,
  activeSlots,
  rows,
  daysHeader = [],
  activeTenantId = null,
  activeAcademicYear = null,
  minDate = '',
  maxDate = '',
  gregorianTitle = '',
  hijriTitle = '',
  timingPolicy = null,
  pendingSyncCount = 0,
  registerScopeSummary = [],
  isAdmin = false,
  isHijriEnabled = false,
  totalStudents,
  selectedSlotId,
  selectedClassId,
  filteredAllowedStudentIds,
  entityRollMap = null,
  qrScopeLabel = '',
  resolveDefaultTargetDate,
  persistCellMark,
  handleBulkMarkSlot,
  updateCellOptimistically,
  loadMatrix,
  showToast,
  t,
}: UseStudentRegisterDrawersParams) {
  const { openDrawer, closeDrawer } = useRightSidebar() as any;
  const { t: tDetails } = useAttendanceRegisterDetailsTranslation();
  const { t: tQr } = useQrAttendanceTranslation();
  const rowsRef = useRef<any[]>(rows);
  rowsRef.current = rows;
  const activeSlotsRef = useRef<AttendanceSlotItem[]>(activeSlots);
  activeSlotsRef.current = activeSlots;
  const allowedIdsRef = useRef<string[]>(filteredAllowedStudentIds);
  allowedIdsRef.current = filteredAllowedStudentIds;
  const entityRollMapRef = useRef<Record<string, string | number> | null>(entityRollMap);
  entityRollMapRef.current = entityRollMap;
  const qrScopeLabelRef = useRef<string>(qrScopeLabel);
  qrScopeLabelRef.current = qrScopeLabel;
  const daysHeaderRef = useRef<DayHeaderItem[]>(daysHeader);
  daysHeaderRef.current = daysHeader;

  // 1. URL-synced Slot Timeline Drawer (`checkpoint-timeline` or `period-timeline`)
  useDrawerRegistration(
    timelineDrawerKey,
    (params: any) => {
      const targetId = params.get('id') || params.get('slotId');
      const currentSlots = activeSlotsRef.current || [];
      const currentRows = rowsRef.current || [];
      const matchedSlot = targetId
        ? currentSlots.find((s) => String(s.id) === String(targetId))
        : null;
      const matchedRow = targetId
        ? currentRows.find(
            (r: any) =>
              String(r.checkpoint_id || r.session_slot_id || r.period_slot_id) === String(targetId)
          )
        : null;

      const resolvedItem = matchedSlot
        ? {
            ...matchedSlot,
            checkpoint_name: matchedSlot.name,
            period_name: matchedSlot.name,
            time: matchedSlot.time || matchedSlot.start_time,
            descriptorLabel: slotLabel,
          }
        : matchedRow
        ? {
            ...matchedRow,
            descriptorLabel: slotLabel,
          }
        : null;

      const itemTitle =
        resolvedItem?.checkpoint_name || resolvedItem?.period_name || resolvedItem?.name || slotLabel;
      const itemTime =
        resolvedItem?.time || resolvedItem?.checkpoint_time || resolvedItem?.start_time || '';

      return {
        title: timelineTitle,
        subtitle: resolvedItem ? `${itemTitle}${itemTime ? ` • ${itemTime}` : ''}` : title,
        category: title,
        icon: TimelineIcon,
        width: 520,
        content: resolvedItem ? (
          <ScheduleTimelineDrawer key={String(targetId || 'timeline')} item={resolvedItem} />
        ) : null,
      };
    },
    [slotLabel, timelineTitle, title]
  );

  // 2. URL-synced Admin Attendance / Bulk Period Override Drawer
  useDrawerRegistration(
    'admin-attendance-override',
    (params: any) => {
      const currentSlots = activeSlotsRef.current || [];
      const currentRows = rowsRef.current || [];
      const scope = params.get('scope') === 'bulk' ? 'bulk' : 'cell';
      const resolvedSlotId = String(params.get('slotId') || 'main');
      const targetStudentId = String(params.get('studentId') || '');
      const dateStr = params.get('date') || resolveDefaultTargetDate();
      const initialStatusParam = params.get('status') || 'PRESENT';

      const slotObj = currentSlots.find((s) => String(s.id) === resolvedSlotId);
      const matchedRow =
        scope === 'cell' && targetStudentId
          ? currentRows.find(
              (r: any) =>
                String(r.id || r.student_id) === targetStudentId &&
                String(r.checkpoint_id || r.session_slot_id || r.period_slot_id || 'main') ===
                  resolvedSlotId
            ) || currentRows.find((r: any) => String(r.id || r.student_id) === targetStudentId)
          : currentRows.find(
              (r: any) =>
                String(r.checkpoint_id || r.session_slot_id || r.period_slot_id || 'main') ===
                resolvedSlotId
            );

      const slotStartTime =
        slotObj?.time ||
        slotObj?.start_time ||
        matchedRow?.checkpoint_time ||
        matchedRow?.start_time ||
        '08:00';
      const rawSlotName =
        slotObj?.name || matchedRow?.checkpoint_name || matchedRow?.period_name || slotLabel;
      const slotDisplayName =
        mode === 'class'
          ? formatClassPeriodShortName(rawSlotName, slotObj?.order ?? matchedRow?.period_order)
          : rawSlotName;

      const scopedStudentCount = new Set(
        currentRows
          .filter(
            (r: any) =>
              resolvedSlotId === 'ALL' ||
              String(r.checkpoint_id || r.session_slot_id || r.period_slot_id || 'main') ===
                resolvedSlotId
          )
          .map((r: any) => String(r.id || r.student_id || ''))
          .filter(Boolean)
      ).size;

      const existingStatus =
        scope === 'cell'
          ? matchedRow?.daily_statuses?.[dateStr]?.status || initialStatusParam
          : initialStatusParam;

      return {
        title:
          scope === 'bulk'
            ? t('bulkPeriodOverrideTitle', 'Bulk Period Attendance Override')
            : adminOverrideTitle,
        subtitle:
          scope === 'bulk'
            ? `${slotLabel}: ${slotDisplayName} • ${scopedStudentCount || totalStudents || 0} ${t('studentsLabel', 'Students')}`
            : `${matchedRow?.name || 'Student'} • ${dateStr}`,
        category: title,
        icon: ClockIcon,
        width: 500,
        content: (
          <AdminAttendanceDrawer
            key={`${scope}-${resolvedSlotId}-${targetStudentId}-${dateStr}`}
            scope={scope}
            personName={
              scope === 'bulk'
                ? slotDisplayName
                : matchedRow?.name || `Student #${targetStudentId}`
            }
            personSubtitle={
              scope === 'bulk'
                ? `${title} • ${scopedStudentCount || totalStudents || 0} ${t('filteredStudentsLabel', 'Filtered Students')}`
                : `${t('rollLabel', 'Roll')}: ${matchedRow?.serial_number ?? matchedRow?.roll_number ?? '—'} • ${slotLabel}: ${slotDisplayName}`
            }
            studentCount={scopedStudentCount || totalStudents || 0}
            dateStr={dateStr}
            scheduledStartTime={slotStartTime}
            initialStatus={existingStatus || 'PRESENT'}
            initialInTime={matchedRow?.daily_statuses?.[dateStr]?.in_time || slotStartTime}
            initialRemarks={matchedRow?.daily_statuses?.[dateStr]?.remarks || ''}
            onClose={closeDrawer}
            onSave={async (formData) => {
              closeDrawer();
              const effectiveDate = formData.dateStr || dateStr;
              if (scope === 'bulk') {
                await handleBulkMarkSlot(resolvedSlotId, effectiveDate, formData.status, {
                  in_time: formData.in_time,
                  remarks: formData.remarks,
                });
                return;
              }
              const resolvedId = matchedRow?.id || matchedRow?.student_id || targetStudentId;
              if (resolvedId) {
                await persistCellMark(resolvedId, resolvedSlotId, effectiveDate, formData.status, {
                  in_time: formData.in_time,
                  remarks: formData.remarks,
                });
                showToast(
                  t('attendanceUpdatedToast', 'Attendance updated for {{name}}', {
                    name: matchedRow?.name || 'Student',
                  }),
                  'success'
                );
              }
            }}
          />
        ),
      };
    },
    [
      slotLabel,
      mode,
      totalStudents,
      adminOverrideTitle,
      title,
      resolveDefaultTargetDate,
      closeDrawer,
      handleBulkMarkSlot,
      persistCellMark,
      showToast,
      t,
    ]
  );

  // 2b. URL-synced Attendance Cell Details Drawer (`?drawer=attendance-cell-details&studentId=...&slotId=...&date=...`)
  useDrawerRegistration(
    'attendance-cell-details',
    (params: any) => {
      const currentSlots = activeSlotsRef.current || [];
      const currentRows = rowsRef.current || [];
      const resolvedSlotId = String(params.get('slotId') || 'main');
      const targetStudentId = String(params.get('studentId') || '');
      const dateStr = params.get('date') || resolveDefaultTargetDate();

      const slotObj = currentSlots.find((s) => String(s.id) === resolvedSlotId);
      const matchedRow =
        currentRows.find(
          (r: any) =>
            String(r.id || r.student_id) === targetStudentId &&
            String(r.checkpoint_id || r.session_slot_id || r.period_slot_id || 'main') ===
              resolvedSlotId
        ) || currentRows.find((r: any) => String(r.id || r.student_id) === targetStudentId);

      if (!matchedRow) return null;

      const slotStartTime =
        slotObj?.time ||
        slotObj?.start_time ||
        matchedRow?.checkpoint_time ||
        matchedRow?.start_time ||
        '';
      const slotEndTime = slotObj?.end_time || matchedRow?.end_time || '';
      const rawSlotName =
        slotObj?.name || matchedRow?.checkpoint_name || matchedRow?.period_name || slotLabel;
      const slotDisplayName =
        mode === 'class'
          ? formatClassPeriodShortName(rawSlotName, slotObj?.order ?? matchedRow?.period_order)
          : rawSlotName;
      const dayHeader = (daysHeaderRef.current || []).find((d) => d.date === dateStr) || null;
      const currentStatus =
        typeof matchedRow?.daily_statuses?.[dateStr] === 'object'
          ? matchedRow?.daily_statuses?.[dateStr]?.status
          : matchedRow?.daily_statuses?.[dateStr];

      return {
        title: t('attendanceDetailsTitle', 'Attendance Details'),
        subtitle: `${matchedRow?.name || 'Student'} • ${dateStr}`,
        category: title,
        icon: InfoIcon,
        width: 480,
        content: (
          <AttendanceCellDetailsDrawer
            key={`stu-details-${targetStudentId}-${resolvedSlotId}-${dateStr}`}
            row={matchedRow}
            dateStr={dateStr}
            daysHeader={daysHeaderRef.current || []}
            dayHeader={dayHeader}
            personName={matchedRow?.name || matchedRow?.student_name || `Student #${targetStudentId}`}
            personId={matchedRow?.serial_number ?? matchedRow?.roll_number}
            personSubtitle={`${slotLabel}: ${slotDisplayName}`}
            scheduledStartTime={slotStartTime}
            scheduledEndTime={slotEndTime}
            isHijriEnabled={isHijriEnabled}
            onOpenOverride={
              isAdmin
                ? () =>
                    openDrawer('admin-attendance-override', {
                      scope: 'cell',
                      studentId: targetStudentId,
                      slotId: resolvedSlotId,
                      date: dateStr,
                      ...(currentStatus ? { status: currentStatus } : {}),
                    })
                : undefined
            }
            onClose={closeDrawer}
          />
        ),
      };
    },
    [mode, slotLabel, title, isAdmin, isHijriEnabled, resolveDefaultTargetDate, openDrawer, closeDrawer, t]
  );

  // 2c. Attendance Register Overview / Details Drawer (3-dot ActionMenu)
  useDrawerRegistration(
    'attendance-register-details',
    () => ({
      title: tDetails('drawerTitle', 'Attendance Details'),
      category: title,
      icon: InfoIcon,
      width: 480,
      content: (
        <AttendanceRegisterDetailsDrawer
          moduleKind={mode === 'residential' ? 'RESIDENTIAL' : 'CLASS'}
          activeTenantId={activeTenantId}
          activeAcademicYear={activeAcademicYear}
          minDate={minDate}
          maxDate={maxDate}
          gregorianTitle={gregorianTitle}
          hijriTitle={hijriTitle}
          isHijriEnabled={isHijriEnabled}
          daysHeader={daysHeaderRef.current || []}
          rows={rowsRef.current || []}
          totalCount={totalStudents}
          slotsCount={activeSlotsRef.current?.length ?? 0}
          scopeItems={registerScopeSummary}
          timingPolicy={timingPolicy}
          pendingSyncCount={pendingSyncCount}
          onClose={closeDrawer}
        />
      ),
    }),
    [
      tDetails,
      title,
      mode,
      activeTenantId,
      activeAcademicYear,
      minDate,
      maxDate,
      gregorianTitle,
      hijriTitle,
      isHijriEnabled,
      totalStudents,
      registerScopeSummary,
      timingPolicy,
      pendingSyncCount,
      closeDrawer,
    ]
  );

  // 3. URL-synced QR Check-In Drawer (`?drawer=qr-attendance&mode=...`)
  useDrawerRegistration(
    'qr-attendance',
    (params: any) => {
      const currentRows = rowsRef.current || [];
      const qrMode =
        params.get('mode') === 'RESIDENTIAL'
          ? 'RESIDENTIAL'
          : mode === 'residential'
          ? 'RESIDENTIAL'
          : 'CLASS';
      const paramSlotId =
        params.get('slotId') || (selectedSlotId !== 'ALL' ? selectedSlotId : '');
      const paramClassId =
        params.get('classId') || (selectedClassId !== 'ALL' ? selectedClassId : '');

      // Compute live unique attended student IDs for today within active scope & slot
      const todayIso = new Date().toISOString().slice(0, 10);
      const attendedStatusSet = new Set(['PRESENT', 'LATE', 'HALF_DAY', 'EARLY_LEAVE']);
      const attendedStudentIdSet = new Set<string>();
      currentRows.forEach((r: any) => {
        const sid = String(r.student_id || r.id || '');
        if (!sid) return;
        const rowSlotId = String(
          r.checkpoint_id || r.session_slot_id || r.period_slot_id || ''
        );
        if (paramSlotId && rowSlotId && rowSlotId !== String(paramSlotId)) return;
        const cellVal = r.daily_statuses?.[todayIso];
        const statusStr = String(
          typeof cellVal === 'object' && cellVal !== null ? cellVal.status || '' : cellVal || ''
        ).toUpperCase();
        if (attendedStatusSet.has(statusStr)) {
          attendedStudentIdSet.add(sid);
        }
      });
      const attendedEntityIds = Array.from(attendedStudentIdSet);

      const currentAllowedIds = allowedIdsRef.current || [];
      return {
        title: tQr('openQrTerminal', 'QR Check-In'),
        subtitle:
          qrMode === 'RESIDENTIAL'
            ? t('residentialQrSubtitle', 'Scan student QR IDs for residential roll call')
            : t('classQrSubtitle', 'Scan student QR IDs for class register check-in'),
        category: title,
        icon: QrCodeIcon,
        width: 520,
        content: (
          <Suspense fallback={null}>
            <QrQuickScanDrawer
              key={`qr-${qrMode}-${paramSlotId || 'all'}-${paramClassId || 'all'}`}
              mode={qrMode}
              periodSlotId={qrMode === 'CLASS' && paramSlotId ? paramSlotId : null}
              sessionSlotId={qrMode === 'RESIDENTIAL' && paramSlotId ? paramSlotId : null}
              classId={paramClassId || null}
              entityScope="STUDENT"
              allowedEntityIds={currentAllowedIds}
              attendedEntityIds={attendedEntityIds}
              totalEligibleCount={currentAllowedIds.length}
              entityRollMap={entityRollMapRef.current}
              scopeLabel={qrScopeLabelRef.current}
              onScanProcessed={(outcome) => {
                if (
                  outcome.success &&
                  (outcome.status === 'MARKED' || outcome.status === 'OFFLINE_QUEUED') &&
                  outcome.person?.id
                ) {
                  const punchDate = (outcome.punch_time || new Date().toISOString()).slice(0, 10);
                  const resolvedSlot =
                    (qrMode === 'RESIDENTIAL'
                      ? outcome.session_slot_id
                      : outcome.period_slot_id) ||
                    paramSlotId ||
                    null;
                  if (resolvedSlot) {
                    updateCellOptimistically(
                      outcome.person.id,
                      resolvedSlot,
                      punchDate,
                      outcome.attendance_status || 'PRESENT'
                    );
                  } else {
                    const matchedRow = (rowsRef.current || []).find(
                      (r: any) => String(r.student_id || r.id) === String(outcome.person?.id)
                    );
                    if (matchedRow) {
                      updateCellOptimistically(
                        outcome.person.id,
                        matchedRow.checkpoint_id ||
                          matchedRow.session_slot_id ||
                          matchedRow.period_slot_id ||
                          'main',
                        punchDate,
                        outcome.attendance_status || 'PRESENT'
                      );
                    }
                  }
                  if (!outcome.offline_queued) {
                    loadMatrix();
                  }
                }
              }}
            />
          </Suspense>
        ),
      };
    },
    [
      mode,
      selectedSlotId,
      selectedClassId,
      title,
      updateCellOptimistically,
      loadMatrix,
      t,
    ]
  );

  const handleOpenQrCheckIn = useCallback(() => {
    openDrawer('qr-attendance', {
      mode: mode === 'residential' ? 'RESIDENTIAL' : 'CLASS',
      ...(selectedSlotId !== 'ALL' ? { slotId: selectedSlotId } : {}),
      ...(selectedClassId !== 'ALL' ? { classId: selectedClassId } : {}),
    });
  }, [openDrawer, mode, selectedSlotId, selectedClassId]);

  const handleAdminEditCell = useCallback(
    (
      row: any,
      dateStr: string,
      currentStatus: string | undefined,
      targetSlotId: string | number | undefined
    ) => {
      const rowDates = [row?.effective_from, row?.admission_date]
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

      const resolvedSlotId = String(
        targetSlotId || row.checkpoint_id || row.session_slot_id || row.period_slot_id || 'main'
      );
      openDrawer('admin-attendance-override', {
        scope: 'cell',
        studentId: String(row.id || row.student_id || ''),
        slotId: resolvedSlotId,
        date: dateStr,
        ...(currentStatus ? { status: currentStatus } : {}),
      });
    },
    [openDrawer, showToast, t]
  );

  const handleOpenBulkOverride = useCallback(
    (slotId: string, dateStr: string) => {
      openDrawer('admin-attendance-override', {
        scope: 'bulk',
        slotId,
        date: dateStr,
      });
    },
    [openDrawer]
  );

  const handleOpenSlotTimeline = useCallback(
    (slotId: string) => {
      openDrawer(timelineDrawerKey, { id: String(slotId) });
    },
    [openDrawer, timelineDrawerKey]
  );

  const handleInspectCell = useCallback(
    (
      row: any,
      dateStr: string,
      _currentStatus?: string,
      targetSlotId?: string | number
    ) => {
      const resolvedSlotId = String(
        targetSlotId || row.checkpoint_id || row.session_slot_id || row.period_slot_id || 'main'
      );
      openDrawer('attendance-cell-details', {
        studentId: String(row.id || row.student_id || ''),
        slotId: resolvedSlotId,
        date: dateStr,
      });
    },
    [openDrawer]
  );

  const handleOpenRegisterDetails = useCallback(() => {
    openDrawer('attendance-register-details');
  }, [openDrawer]);

  return {
    handleOpenQrCheckIn,
    handleAdminEditCell,
    handleInspectCell,
    handleOpenBulkOverride,
    handleOpenSlotTimeline,
    handleOpenRegisterDetails,
  };
}
