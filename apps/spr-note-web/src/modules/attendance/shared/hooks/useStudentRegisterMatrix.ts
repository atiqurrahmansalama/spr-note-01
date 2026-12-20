import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  getMonthlyAttendanceMatrix,
  getStudentAttendance,
  getAttendanceSlots,
} from '@/api/attendance';
import { attendanceRepository, getPendingMutations } from '@/offline';
import { periodCategoriesStore } from '@/utils/localStore';
import { getOrdinalPeriodLabel } from '@/stores/academic/routinePeriodStore';
import { getAttendanceCellTimingState } from '@/utils/attendanceTimingEngine';
import { useTranslation } from '@/i18n';
import { getLocalizedValue } from '@/i18n/localizedEntity';
import {
  getPendingAttendanceMarks,
  flushPendingAttendanceMarks,
  type PendingAttendanceMarkEntry,
} from '../utils/pendingMarksBuffer';
import type { AttendanceSlotItem, StudentRegisterMode } from '../types';

export interface UseStudentRegisterMatrixParams {
  mode: StudentRegisterMode;
  activeTenantId?: string | null;
  metadataLoaded: boolean;
  slotsLoaded?: boolean;
  requireConfiguredSlots?: boolean;
  hasPropScope?: boolean;
  departmentId: string;
  classId: string;
  sectionId: string;
  groupId: string;
  slotId: string;
  teacherId?: string;
  academicYearName?: string | null;
  academicYearStart?: string;
  academicYearEnd?: string;
  selectedYear: number;
  selectedMonth: number;
  startDate: string;
  endDate: string;
  enrichedDateManagerHeaders: any[];
  slots: AttendanceSlotItem[];
  timingPolicy: any;
  isAdmin: boolean;
  onSlotsDiscovered?: (discoveredSlots: AttendanceSlotItem[]) => void;
  onError?: () => void;
}

export function resolveStudentAttendanceStatus(rec: any): string {
  if (!rec) return '';
  if (typeof rec === 'string') return rec;
  return rec.status || '';
}

export function resolveRowSlotId(row: any): string {
  return String(
    row?.checkpoint_id || row?.session_slot_id || row?.period_slot_id || 'main'
  );
}

/**
 * Canonical Class Period slot label formatter for Class Attendance views (FilterBox & Time & Period column).
 * Always formats as ordinal period slots ("1st Period", "2nd Period", "3rd Period", ...) using `periodOrder`
 * when available, or extracting ordinal tokens from `rawName`.
 */
export function formatClassPeriodShortName(
  rawName?: string | null,
  periodOrder?: number | null
): string {
  const numericOrder = Number(periodOrder);
  if (periodOrder !== undefined && periodOrder !== null && Number.isFinite(numericOrder) && numericOrder > 0) {
    return getOrdinalPeriodLabel(numericOrder);
  }
  const cleaned = String(rawName || '').trim();
  if (cleaned) {
    const ordinalMatch = cleaned.match(/^(\d+(?:st|nd|rd|th)?\s*Period|Period\s*\d+)\b/i);
    if (ordinalMatch) {
      return getOrdinalPeriodLabel(ordinalMatch[1]);
    }
    if (cleaned.includes(':')) {
      const head = cleaned.split(':')[0].trim();
      if (head) return head;
    }
    return cleaned;
  }
  return 'Period';
}

function recalculateTotals(dailyStatuses: Record<string, any>) {
  let present = 0;
  let late = 0;
  let absent = 0;
  let leave = 0;

  Object.values(dailyStatuses || {}).forEach((cell) => {
    const st = typeof cell === 'object' ? cell?.status : cell;
    if (st === 'PRESENT') present += 1;
    else if (st === 'LATE') late += 1;
    else if (st === 'ABSENT') absent += 1;
    else if (st === 'ON_LEAVE' || st === 'LEAVE') leave += 1;
  });

  const totalUnits = present + late + absent + leave;
  const rate = totalUnits > 0 ? Math.round(((present + late) / totalUnits) * 100) : 0;
  return { present, late, absent, leave, rate };
}

/**
 * Ensures stale cached payloads or non-residential payloads never leak Class Periods
 * into Residential Attendance rows.
 */
function normalizeResidentialMatrixPayload(
  payload: any,
  activeSlots: AttendanceSlotItem[],
  fallbackAttendanceList: any[] = []
) {
  if (!payload || Array.isArray(payload.checkpoints)) {
    return payload;
  }

  const srcRows = Array.isArray(payload.students_matrix) ? payload.students_matrix : [];
  const seen = new Set<string>();
  const uniqueStudents: any[] = [];
  srcRows.forEach((st: any) => {
    const sid = st.student_id || st.id;
    if (sid !== undefined && sid !== null && !seen.has(String(sid))) {
      seen.add(String(sid));
      uniqueStudents.push(st);
    }
  });

  if (activeSlots.length === 0) {
    return { ...payload, checkpoints: [], periods: [], students_matrix: [] };
  }

  const attByStudentSlot = new Map<string, Record<string, string>>();
  fallbackAttendanceList.forEach((rec: any) => {
    const sid = rec?.student ?? rec?.student_id;
    const sId = rec?.session_slot ?? rec?.session_slot_id;
    const dateVal = rec?.date ? String(rec.date).slice(0, 10) : '';
    const statusVal = rec?.status || '';
    if (sid === undefined || sid === null || !sId || !dateVal || !statusVal) return;
    const k = `${sid}_${sId}`;
    if (!attByStudentSlot.has(k)) attByStudentSlot.set(k, {});
    attByStudentSlot.get(k)![dateVal] = statusVal;
  });

  const rebuilt: any[] = [];
  uniqueStudents.forEach((st, stIdx) => {
    const sid = st.student_id || st.id;
    activeSlots.forEach((chk, cIdx) => {
      const fallbackMap = attByStudentSlot.get(`${sid}_${chk.id}`) || {};
      const existingSameChk =
        String(st.checkpoint_id || st.session_slot_id || '') === String(chk.id)
          ? st.daily_statuses || {}
          : {};
      const mergedDaily = { ...existingSameChk, ...fallbackMap };
      rebuilt.push({
        row_key: `${sid}_${chk.id}`,
        serial_number: stIdx + 1,
        student_id: sid,
        name: st.name || st.name_en || 'Student',
        roll_number: st.roll_number,
        admission_date: st.admission_date,
        department_id: st.department_id,
        department_name: st.department_name || '',
        class_id: st.class_id,
        class_name: st.class_name || '',
        section_id: st.section_id,
        section_name: st.section_name || '',
        group_id: st.group_id,
        group_name: st.group_name || '',
        checkpoint_id: chk.id,
        session_slot_id: chk.id,
        checkpoint_name: chk.name,
        period_name: chk.name,
        checkpoint_time: chk.time,
        time: chk.time,
        effective_from: chk.effective_from || null,
        effective_to: chk.effective_to || null,
        history_log: chk.history_log || [],
        is_deleted: Boolean(chk.is_deleted),
        checkpoint_count: activeSlots.length,
        checkpoint_index: cIdx,
        daily_statuses: mergedDaily,
        totals:
          Object.keys(mergedDaily).length > 0
            ? recalculateTotals(mergedDaily)
            : { present: 0, late: 0, absent: 0, on_leave: 0, attendance_rate: 0 },
      });
    });
  });

  return {
    ...payload,
    checkpoints: activeSlots,
    periods: [],
    students_matrix: rebuilt,
  };
}

/**
 * Overlays queued offline Outbox mutations and in-flight synchronous pending marks
 * onto any matrix payload so switching dates or refreshing never drops un-synced marks.
 */
function applyPendingMarksOverlay(
  payload: any,
  outboxMutations: any[],
  localPendingMap: Record<string, PendingAttendanceMarkEntry>
) {
  if (!payload || !Array.isArray(payload.students_matrix)) return payload;

  const cellOverrides = new Map<string, string>();

  outboxMutations.forEach((m: any) => {
    if (m?.module !== 'attendance' || !String(m?.endpoint || '').includes('bulk-mark')) return;
    const p = m.payload;
    if (!p?.date || !Array.isArray(p.records)) return;
    p.records.forEach((rec: any) => {
      const sId = rec?.session_slot_id || p.session_slot_id || rec?.period_slot_id || p.period_slot_id || 'main';
      if (rec?.student_id !== undefined) {
        const cleanStatus =
          String(rec.status || '').toUpperCase() === 'UNMARKED' ? '' : rec.status || '';
        cellOverrides.set(`${rec.student_id}_${sId}_${p.date}`, cleanStatus);
      }
    });
  });

  Object.values(localPendingMap || {})
    .sort((a, b) => Number(a.updatedAt || 0) - Number(b.updatedAt || 0))
    .forEach((entry) => {
      if (!entry?.studentId || !entry?.date) return;
      const cleanStatus =
        String(entry.status || '').toUpperCase() === 'UNMARKED' ? '' : entry.status || '';
      cellOverrides.set(`${entry.studentId}_${entry.slotId || 'main'}_${entry.date}`, cleanStatus);
    });

  if (cellOverrides.size === 0) return payload;

  const validDates = new Set<string>(
    Array.isArray(payload.days_header) ? payload.days_header.map((d: any) => String(d.date)) : []
  );

  // Index by student_slot -> Map<dateStr, status> for O(1) lookup per row
  const indexedOverrides = new Map<string, Map<string, string>>();
  cellOverrides.forEach((overrideStatus, overrideKey) => {
    const lastSep = overrideKey.lastIndexOf('_');
    if (lastSep <= 0) return;
    const rowKey = overrideKey.slice(0, lastSep);
    const dStr = overrideKey.slice(lastSep + 1);
    if (validDates.size > 0 && !validDates.has(dStr)) return;
    let dateMap = indexedOverrides.get(rowKey);
    if (!dateMap) {
      dateMap = new Map<string, string>();
      indexedOverrides.set(rowKey, dateMap);
    }
    dateMap.set(dStr, overrideStatus);
  });

  let anyRowUpdated = false;
  const patchedRows = payload.students_matrix.map((row: any) => {
    const rSid = row.student_id || row.id;
    const rCid = resolveRowSlotId(row);
    if (!rSid) return row;

    const dateOverrides = indexedOverrides.get(`${rSid}_${rCid}`);
    if (!dateOverrides || dateOverrides.size === 0) return row;

    const nextDaily: Record<string, any> = { ...(row.daily_statuses || {}) };
    dateOverrides.forEach((overrideStatus, dStr) => {
      nextDaily[dStr] = overrideStatus;
    });
    anyRowUpdated = true;
    const totals = recalculateTotals(nextDaily);
    return {
      ...row,
      daily_statuses: nextDaily,
      totals: {
        ...(row.totals || {}),
        present: totals.present,
        late: totals.late,
        absent: totals.absent,
        on_leave: totals.leave,
        attendance_rate: totals.rate,
      },
    };
  });

  if (!anyRowUpdated) return payload;
  return { ...payload, students_matrix: patchedRows };
}

/**
 * Shared DB-backed Matrix Engine for both Residential Attendance (`mode='residential'`)
 * and Class Attendance (`mode='class'`).
 * Provides 0ms IndexedDB cache, keepalive mark recovery, O(S*D) precomputed timing windows,
 * and O(1) targeted optimistic row updates.
 */
export function useStudentRegisterMatrix({
  mode,
  activeTenantId,
  metadataLoaded,
  slotsLoaded = true,
  requireConfiguredSlots = false,
  hasPropScope = false,
  departmentId,
  classId,
  sectionId,
  groupId,
  slotId,
  teacherId = 'ALL',
  academicYearName = '',
  academicYearStart = '',
  academicYearEnd = '',
  selectedYear,
  selectedMonth,
  startDate,
  endDate,
  enrichedDateManagerHeaders,
  slots,
  timingPolicy,
  isAdmin,
  onSlotsDiscovered,
  onError,
}: UseStudentRegisterMatrixParams) {
  const { language } = useTranslation('common');
  const [matrixData, setMatrixData] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const activeRequestIdRef = useRef<number>(0);
  const lastCacheKeyRef = useRef<string>('');
  const persistCacheTimerRef = useRef<number | null>(null);
  const matrixDataRef = useRef<any>(null);
  matrixDataRef.current = matrixData;
  const slotsRef = useRef<AttendanceSlotItem[]>(slots);
  slotsRef.current = slots;

  const slotsLoadedRef = useRef<boolean>(slotsLoaded);
  slotsLoadedRef.current = slotsLoaded;

  useEffect(() => {
    return () => {
      if (persistCacheTimerRef.current !== null) {
        window.clearTimeout(persistCacheTimerRef.current);
      }
    };
  }, []);

  const matrixCacheKey = useMemo(() => {
    const prefix = mode === 'residential' ? 'res_db_matrix' : 'cls_db_matrix';
    return `${prefix}_${activeTenantId || 'default'}_${academicYearName || 'active'}_${departmentId}_${classId}_${sectionId}_${groupId}_${slotId}_${teacherId}_${selectedYear}_${selectedMonth}_${startDate}_${endDate}`;
  }, [
    mode,
    activeTenantId,
    academicYearName,
    departmentId,
    classId,
    sectionId,
    groupId,
    slotId,
    teacherId,
    selectedYear,
    selectedMonth,
    startDate,
    endDate,
  ]);

  const loadMatrix = useCallback(async () => {
    if (!metadataLoaded && !hasPropScope) {
      return;
    }

    // When configured slots are required (Class Period / Residential Checkpoint) and
    // slot discovery has already confirmed 0 active slots, skip fetching the matrix
    // so the user cleanly sees the "No Periods/Checkpoints Configured" empty state
    // without a spurious "Failed to load register" toast.
    if (requireConfiguredSlots && slotsLoaded && slotsRef.current.length === 0) {
      setIsLoading(false);
      setMatrixData((prev: any) =>
        prev
          ? {
              ...prev,
              students_matrix: [],
              periods: [],
              checkpoints: [],
            }
          : {
              days_header: enrichedDateManagerHeaders || [],
              students_matrix: [],
              periods: [],
              checkpoints: [],
              total_students: 0,
            }
      );
      return;
    }

    const requestId = ++activeRequestIdRef.current;
    const isScopeOrDateSwitch = lastCacheKeyRef.current !== matrixCacheKey;
    lastCacheKeyRef.current = matrixCacheKey;

    const readPendingOverlay = async () => {
      const [outboxList, localPending] = await Promise.all([
        getPendingMutations(activeTenantId || undefined).catch(() => []),
        Promise.resolve(getPendingAttendanceMarks(mode, activeTenantId)),
      ]);
      return { outboxList, localPending };
    };

    const isCacheShapeValid = (cached: any) => {
      if (!cached) return false;
      return mode === 'residential'
        ? Array.isArray(cached.checkpoints)
        : Array.isArray(cached.students_matrix);
    };

    if (!matrixDataRef.current || isScopeOrDateSwitch) {
      try {
        const [cached, overlay] = await Promise.all([
          attendanceRepository.get(matrixCacheKey) as Promise<any>,
          readPendingOverlay(),
        ]);
        if (isCacheShapeValid(cached) && requestId === activeRequestIdRef.current) {
          const mergedCached = applyPendingMarksOverlay(
            cached,
            overlay.outboxList,
            overlay.localPending
          );
          setMatrixData(mergedCached);
          const discovered =
            mode === 'residential' ? mergedCached.checkpoints : mergedCached.periods;
          if (Array.isArray(discovered) && discovered.length > 0) {
            onSlotsDiscovered?.(discovered);
          }
          setIsLoading(false);
        } else if (requestId === activeRequestIdRef.current) {
          setIsLoading(true);
        }
      } catch {
        if (requestId === activeRequestIdRef.current) {
          setIsLoading(true);
        }
      }
    }

    try {
      await flushPendingAttendanceMarks(mode, activeTenantId).catch(() => {});

      const excludedCategories =
        mode === 'class'
          ? periodCategoriesStore.getAttendanceExcludedCategoryCodes(activeTenantId)
          : [];

      const params: Record<string, any> = {
        ...(mode === 'residential' ? { mode: 'residential' } : {}),
        institution_id: activeTenantId || undefined,
        academic_year: academicYearName || undefined,
        ay_start: academicYearStart || undefined,
        ay_end: academicYearEnd || undefined,
        department_id: departmentId && departmentId !== 'ALL' ? departmentId : undefined,
        class_id: classId && classId !== 'ALL' ? classId : undefined,
        section_id: sectionId && sectionId !== 'ALL' ? sectionId : undefined,
        group_id: groupId && groupId !== 'ALL' ? groupId : undefined,
        ...(mode === 'residential'
          ? { session_slot_id: slotId && slotId !== 'ALL' ? slotId : undefined }
          : {
              period_slot_id: slotId && slotId !== 'ALL' ? slotId : undefined,
              teacher_id: teacherId && teacherId !== 'ALL' ? teacherId : undefined,
              excluded_slot_types:
                excludedCategories.length > 0 ? excludedCategories.join(',') : undefined,
            }),
      };

      if (startDate && endDate) {
        params.start_date = startDate;
        params.end_date = endDate;
      } else {
        params.year = selectedYear;
        params.month = selectedMonth;
      }

      const [rawRes, overlay] = await Promise.all([
        getMonthlyAttendanceMatrix(params),
        readPendingOverlay(),
      ]);

      let normalized = rawRes;
      if (mode === 'residential') {
        let fallbackSlots = slotsRef.current;
        let fallbackAttList: any[] = [];

        if (rawRes && !Array.isArray(rawRes.checkpoints)) {
          const [slotsRes, attRes] = await Promise.all([
            fallbackSlots.length === 0
              ? getAttendanceSlots({ slot_type: 'RESIDENTIAL_PRAYER', page_size: 200 }).catch(
                  () => []
                )
              : Promise.resolve(null),
            getStudentAttendance({ page_size: 2000 }).catch(() => []),
          ]);
          if (slotsRes) {
            const rawSlots = Array.isArray(slotsRes) ? slotsRes : slotsRes?.results || [];
            fallbackSlots = rawSlots.map((s: any) => ({
              id: String(s.id),
              name: s.name,
              time: s.start_time ? String(s.start_time).slice(0, 5) : '',
              effective_from: s.effective_from || undefined,
              effective_to: s.effective_to || undefined,
              history_log: s.history_log || [],
              is_deleted: Boolean(s.is_deleted),
            }));
          }
          fallbackAttList = Array.isArray(attRes) ? attRes : attRes?.results || [];
        }

        normalized = normalizeResidentialMatrixPayload(rawRes, fallbackSlots, fallbackAttList);
      }

      const res = applyPendingMarksOverlay(normalized, overlay.outboxList, overlay.localPending);

      if (requestId === activeRequestIdRef.current) {
        setMatrixData(res);
        const discovered = mode === 'residential' ? res?.checkpoints : res?.periods;
        if (Array.isArray(discovered) && (mode !== 'residential' || discovered.length > 0)) {
          onSlotsDiscovered?.(discovered);
        }
        setIsLoading(false);
        attendanceRepository
          .saveOptimistic({ id: matrixCacheKey, ...res }, 'UPDATE', '', { skipOutbox: true })
          .catch(() => {});
      }
    } catch {
      if (requestId === activeRequestIdRef.current) {
        if (!matrixDataRef.current || isScopeOrDateSwitch) {
          try {
            const [cached, overlay] = await Promise.all([
              attendanceRepository.get(matrixCacheKey) as Promise<any>,
              readPendingOverlay(),
            ]);
            if (isCacheShapeValid(cached) && requestId === activeRequestIdRef.current) {
              const mergedCached = applyPendingMarksOverlay(
                cached,
                overlay.outboxList,
                overlay.localPending
              );
              setMatrixData(mergedCached);
              return;
            }
          } catch {}
          if (!(requireConfiguredSlots && slotsLoadedRef.current && slotsRef.current.length === 0)) {
            onError?.();
          }
        }
      }
    } finally {
      if (requestId === activeRequestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [
    mode,
    metadataLoaded,
    slotsLoaded,
    requireConfiguredSlots,
    hasPropScope,
    activeTenantId,
    departmentId,
    classId,
    sectionId,
    groupId,
    slotId,
    teacherId,
    academicYearName,
    academicYearStart,
    academicYearEnd,
    selectedYear,
    selectedMonth,
    startDate,
    endDate,
    matrixCacheKey,
    onSlotsDiscovered,
    onError,
  ]);

  useEffect(() => {
    loadMatrix();
  }, [loadMatrix]);

  const prevSlotsLenRef = useRef<number>(slots.length);
  useEffect(() => {
    const prevLen = prevSlotsLenRef.current;
    prevSlotsLenRef.current = slots.length;
    if (requireConfiguredSlots && prevLen === 0 && slots.length > 0) {
      loadMatrix();
    }
  }, [requireConfiguredSlots, slots.length, loadMatrix]);

  useEffect(() => {
    const handleSyncOrOnline = () => {
      loadMatrix();
    };
    window.addEventListener('spr_universal_sync_completed', handleSyncOrOnline);
    window.addEventListener('online', handleSyncOrOnline);
    return () => {
      window.removeEventListener('spr_universal_sync_completed', handleSyncOrOnline);
      window.removeEventListener('online', handleSyncOrOnline);
    };
  }, [loadMatrix]);

  useEffect(() => {
    setMatrixData(null);
  }, [activeTenantId]);

  const daysHeader = useMemo(() => {
    const baseHeaders = matrixData?.days_header?.length
      ? matrixData.days_header
      : enrichedDateManagerHeaders || [];
    if (!baseHeaders.length) return [];

    const calMap = new Map<string, any>();
    (enrichedDateManagerHeaders || []).forEach((h: any) => {
      if (h?.date) calMap.set(h.date, h);
    });

    return baseHeaders.map((d: any) => {
      const dateStr =
        d.date ||
        `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`;
      const cal = calMap.get(dateStr);

      if (mode === 'residential') {
        return {
          ...d,
          date: dateStr,
          is_holiday: false,
          is_disabled: false,
          holiday_title: cal ? cal.holiday_title || '' : d.holiday_title || '',
          calendar_event: cal ? cal.calendar_event || null : null,
          event_title: cal ? cal.event_title : d.event_title,
          event_color: cal ? cal.event_color : d.event_color,
          event_colors: cal ? cal.event_colors || null : d.event_colors || null,
        };
      }

      const isHoliday = Boolean(cal?.is_holiday || d.is_holiday);
      const isDisabled = Boolean(cal?.is_disabled || d.is_disabled || isHoliday);
      return {
        ...d,
        date: dateStr,
        is_holiday: isHoliday,
        is_disabled: isDisabled,
        holiday_title: cal?.holiday_title || d.holiday_title || '',
        calendar_event: cal ? cal.calendar_event || null : d.calendar_event || null,
        event_title: cal ? cal.event_title : d.event_title,
        event_color: cal ? cal.event_color : d.event_color,
        event_colors: cal ? cal.event_colors || null : d.event_colors || null,
      };
    });
  }, [mode, matrixData?.days_header, enrichedDateManagerHeaders, selectedYear, selectedMonth]);

  // Precompute timing windows ONCE per (slot, date) pair instead of per student cell
  const timingWindowMap = useMemo(() => {
    const cache = new Map<string, any>();
    const nowDate = new Date();
    const list: any[] =
      slots.length > 0
        ? slots
        : (mode === 'residential' ? matrixData?.checkpoints : matrixData?.periods) || [];
    const effectiveList = list.length > 0 ? list : [{ id: 'main', time: '', start_time: '' }];
    const engineModule = mode === 'residential' ? 'RESIDENTIAL' : 'CLASS';

    daysHeader.forEach((d: any) => {
      const dateStr = d.date;
      effectiveList.forEach((sl: any) => {
        cache.set(
          `${sl.id}_${dateStr}`,
          getAttendanceCellTimingState({
            moduleType: engineModule,
            targetDate: dateStr,
            startTime: sl.time || sl.start_time || '',
            policy: timingPolicy,
            isAdmin,
            currentStatus: '',
            nowDate,
          })
        );
      });
    });

    return cache;
  }, [mode, daysHeader, slots, matrixData?.checkpoints, matrixData?.periods, timingPolicy, isAdmin]);

  const transformedRowCacheRef = useRef<{
    timingMap: Map<string, any> | null;
    mode: StudentRegisterMode | null;
    language: string;
    map: WeakMap<object, any>;
  }>({
    timingMap: null,
    mode: null,
    language: 'en',
    map: new WeakMap(),
  });

  const rawRows = useMemo(() => {
    const serverRows = matrixData?.students_matrix || [];
    if (!serverRows.length) return [];

    // Strict client-side slot filter so stale cached data or multi-slot responses
    // never show unrelated periods when a specific Period/Checkpoint is active
    let effectiveRows = serverRows;
    if (slotId && slotId !== 'ALL') {
      const selectedSlotIds = slotId
        .split(',')
        .map((x) => x.trim())
        .filter((x) => x && x !== 'ALL');
      if (selectedSlotIds.length > 0) {
        const selectedSlotSet = new Set(selectedSlotIds);
        const targetNormNames = new Set(
          selectedSlotIds
            .map((sid) => {
              const targetSlotObj = (slots || []).find((s) => String(s.id) === sid);
              if (!targetSlotObj) return '';
              return mode === 'class'
                ? formatClassPeriodShortName(
                    targetSlotObj.name,
                    targetSlotObj.order ?? targetSlotObj.period_order
                  ).toLowerCase()
                : targetSlotObj.name?.trim().toLowerCase() || '';
            })
            .filter(Boolean)
        );

        effectiveRows = serverRows.filter((row: any) => {
          const rSlotId = resolveRowSlotId(row);
          if (selectedSlotSet.has(rSlotId)) return true;
          if (mode === 'class' && targetNormNames.size > 0) {
            const rowNormName = formatClassPeriodShortName(row.period_name, row.period_order).toLowerCase();
            return targetNormNames.has(rowNormName);
          }
          return false;
        });
      }
    }

    if (
      transformedRowCacheRef.current.timingMap !== timingWindowMap ||
      transformedRowCacheRef.current.mode !== mode ||
      transformedRowCacheRef.current.language !== language
    ) {
      transformedRowCacheRef.current = {
        timingMap: timingWindowMap,
        mode,
        language,
        map: new WeakMap(),
      };
    }
    const rowCache = transformedRowCacheRef.current.map;

    // Compute distinct student sequential serial numbers, row span counts, & slot order lookup once
    const studentSeqMap = new Map<string, number>();
    const studentRowCountMap = new Map<string, number>();
    let seqCounter = 0;
    const slotOrderMap = new Map<string, number>();
    [...(slots || []), ...(matrixData?.periods || [])].forEach((sl: any) => {
      const ord = Number(sl?.order ?? sl?.period_order);
      if (sl?.id !== undefined && Number.isFinite(ord) && ord > 0) {
        slotOrderMap.set(String(sl.id), ord);
      }
    });
    effectiveRows.forEach((row: any) => {
      const sKey = String(row.student_id || row.id);
      if (!studentSeqMap.has(sKey)) {
        seqCounter += 1;
        studentSeqMap.set(sKey, seqCounter);
      }
      studentRowCountMap.set(sKey, (studentRowCountMap.get(sKey) || 0) + 1);
    });

    return effectiveRows.map((row: any) => {
      const sKey = String(row.student_id || row.id);
      const serialNum = row.serial_number ?? studentSeqMap.get(sKey);
      const studentRowSpan = studentRowCountMap.get(sKey) || 1;

      const cached = rowCache.get(row);
      if (
        cached &&
        cached.serial_number === serialNum &&
        cached.period_count === studentRowSpan &&
        cached.checkpoint_count === studentRowSpan
      ) {
        return cached;
      }

      const sSlotId = resolveRowSlotId(row);
      const dailyStatuses: Record<string, any> = {};
      const srcDaily = row.daily_statuses || {};

      Object.keys(srcDaily).forEach((dateStr) => {
        const val = srcDaily[dateStr];
        const rawStatus = resolveStudentAttendanceStatus(val);
        const timing = timingWindowMap.get(`${sSlotId}_${dateStr}`);
        const locked =
          rawStatus === 'NOT_APPLICABLE' ? true : timing ? !timing.isEditable : false;

        if (typeof val === 'object' && val !== null) {
          dailyStatuses[dateStr] = {
            ...val,
            status: rawStatus || timing?.displayStatus || '',
            locked,
          };
        } else {
          dailyStatuses[dateStr] = {
            status:
              rawStatus && rawStatus !== 'NOT_APPLICABLE'
                ? rawStatus
                : rawStatus === 'NOT_APPLICABLE'
                ? 'NOT_APPLICABLE'
                : timing?.displayStatus || '',
            locked,
          };
        }
      });

      const resolvedPeriodName =
        mode === 'class'
          ? getLocalizedValue(row.period_name_i18n, language) || row.period_name
          : row.period_name;
      const resolvedPeriodOrder = row.period_order ?? slotOrderMap.get(sSlotId) ?? null;

      const transformed = {
        ...row,
        id: row.student_id || row.id,
        serial_number: serialNum,
        group_name: row.section_name || row.group_name || row.class_name,
        period_count: studentRowSpan,
        checkpoint_count: studentRowSpan,
        ...(mode === 'class' && (resolvedPeriodOrder || resolvedPeriodName)
          ? { period_name: formatClassPeriodShortName(resolvedPeriodName, resolvedPeriodOrder) }
          : {}),
        daily_statuses: dailyStatuses,
        totals: row.totals?.present !== undefined ? row.totals : recalculateTotals(dailyStatuses),
      };
      rowCache.set(row, transformed);
      return transformed;
    });
  }, [matrixData?.students_matrix, timingWindowMap, mode, slotId, slots, language]);

  // Fast O(1) optimistic update on the single clicked (studentId, slotId, dateStr) row
  const updateCellOptimistically = useCallback(
    (
      studentId: string | number,
      targetSlotId: string | number,
      dateStr: string,
      nextStatus: string
    ) => {
      setMatrixData((prev: any) => {
        if (!prev?.students_matrix) return prev;
        const targetSlotKey = String(targetSlotId || 'main');

        const updatedMatrix = prev.students_matrix.map((row: any) => {
          const rSid = row.student_id || row.id;
          const rCid = resolveRowSlotId(row);
          if (String(rSid) === String(studentId) && rCid === targetSlotKey) {
            const nextDaily = {
              ...(row.daily_statuses || {}),
              [dateStr]: nextStatus,
            };
            const totals = recalculateTotals(nextDaily);
            return {
              ...row,
              daily_statuses: nextDaily,
              totals: {
                present: totals.present,
                late: totals.late,
                absent: totals.absent,
                on_leave: totals.leave,
                attendance_rate: totals.rate,
              },
            };
          }
          return row;
        });

        const nextState = { ...prev, students_matrix: updatedMatrix };
        matrixDataRef.current = nextState;
        if (persistCacheTimerRef.current !== null) {
          window.clearTimeout(persistCacheTimerRef.current);
        }
        persistCacheTimerRef.current = window.setTimeout(() => {
          persistCacheTimerRef.current = null;
          const latest = matrixDataRef.current;
          if (!latest) return;
          attendanceRepository
            .saveOptimistic({ id: matrixCacheKey, ...latest }, 'UPDATE', '', { skipOutbox: true })
            .catch(() => {});
        }, 2000);
        return nextState;
      });
    },
    [matrixCacheKey]
  );

  return {
    matrixData,
    daysHeader,
    rows: rawRows,
    totalStudents: matrixData?.total_students ?? 0,
    isLoading,
    loadMatrix,
    updateCellOptimistically,
  };
}
