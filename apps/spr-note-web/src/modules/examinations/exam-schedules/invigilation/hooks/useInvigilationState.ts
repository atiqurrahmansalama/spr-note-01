import { useState, useEffect, useMemo, useCallback } from 'react';
import { useToast } from '../../../../../context/ToastContext';
import { examStore } from '@/stores/examStore';
import useExamData from '../../../hooks/useExamData';
import { useExamSchedulesTranslation } from '../../../locales';
import {
  detectInvigilationConflicts,
  getExamScheduleLockState,
} from '../../utils/scheduleConflictEngine';
import {
  AutoRosterConfig,
  DutyAttendanceStatus,
  InvigilationAssignment,
  ReserveTeacherEntry,
} from '../types';
import {
  buildMergedInvigilationSlots,
  buildTeacherDutyLoadSummaries,
  generateFairInvigilationRoster,
  normalizeTeacherPool,
} from '../utils/invigilationRosterEngine';

/**
 * useInvigilationState
 * Headless state orchestrator for the enterprise Invigilation Schedule module.
 * Unifies room-based multi-invigilator assignments, reserve pool swaps, conflict detection,
 * anti-bias fair auto-roster generation, and lifecycle lock enforcement.
 */
export default function useInvigilationState(initialExamId?: string | null) {
  const { t, formatNumber } = useExamSchedulesTranslation();
  const { showToast } = useToast();
  const { tenantId, exams = [], teachers: rawTeachers = [] } = useExamData();

  const [selectedExamId, setSelectedExamId] = useState<string>(() => {
    if (initialExamId) return String(initialExamId);
    return exams.length > 0 ? String(exams[0].id) : '';
  });
  const [overrideUnlocked, setOverrideUnlocked] = useState(false);

  useEffect(() => {
    if (initialExamId) {
      setSelectedExamId(String(initialExamId));
    } else if (
      (!selectedExamId || !exams.some((e: any) => String(e.id) === String(selectedExamId))) &&
      exams.length > 0
    ) {
      setSelectedExamId(String(exams[0].id));
    }
  }, [initialExamId, exams, selectedExamId]);

  useEffect(() => {
    setOverrideUnlocked(false);
  }, [selectedExamId]);

  const activeExam = useMemo(
    () => exams.find((e: any) => String(e.id) === String(selectedExamId)) || exams[0] || null,
    [exams, selectedExamId]
  );

  const examOptions = useMemo(
    () =>
      exams.map((e: any) => ({
        value: String(e.id),
        label:
          typeof e.name === 'string'
            ? e.name
            : e.name?.en || Object.values(e.name || {})[0] || 'Examination',
      })),
    [exams]
  );

  const teacherPool = useMemo(() => normalizeTeacherPool(rawTeachers), [rawTeachers]);

  const examShifts = useMemo(() => {
    if (Array.isArray(activeExam?.shifts) && activeExam.shifts.length > 0) {
      return activeExam.shifts;
    }
    return [
      {
        id: 'shift_1',
        name: 'Shift 1',
        startTime: activeExam?.defaultStartTime || '09:00 AM',
        endTime: activeExam?.defaultEndTime || '11:00 AM',
      },
    ];
  }, [activeExam]);

  const [routineRows, setRoutineRows] = useState<any[]>([]);
  const [storedAssignments, setStoredAssignments] = useState<InvigilationAssignment[]>([]);
  const [reservePool, setReservePool] = useState<ReserveTeacherEntry[]>([]);

  const reloadData = useCallback(() => {
    if (!selectedExamId) {
      setRoutineRows([]);
      setStoredAssignments([]);
      setReservePool([]);
      return;
    }
    setRoutineRows(examStore.getExamSubjects(tenantId, selectedExamId) || []);
    setStoredAssignments(examStore.getInvigilationAssignments(tenantId, selectedExamId) || []);
    setReservePool(examStore.getReservePool(tenantId, selectedExamId) || []);
  }, [tenantId, selectedExamId]);

  useEffect(() => {
    reloadData();
  }, [reloadData]);

  useEffect(() => {
    const handler = () => reloadData();
    window.addEventListener('spr_exam_subjects_updated', handler);
    window.addEventListener('spr_exams_updated', handler);
    window.addEventListener('spr_exam_invigilation_updated', handler);
    return () => {
      window.removeEventListener('spr_exam_subjects_updated', handler);
      window.removeEventListener('spr_exams_updated', handler);
      window.removeEventListener('spr_exam_invigilation_updated', handler);
    };
  }, [reloadData]);

  const assignments = useMemo(
    () =>
      buildMergedInvigilationSlots(
        activeExam,
        examShifts,
        routineRows,
        storedAssignments,
        t('invigNoRoomFallback', 'Main Hall')
      ),
    [activeExam, examShifts, routineRows, storedAssignments, t]
  );

  const conflictMap = useMemo(() => detectInvigilationConflicts(assignments), [assignments]);

  const lockState = useMemo(() => getExamScheduleLockState(activeExam), [activeExam]);
  const isEditingLocked = lockState.isLocked && !overrideUnlocked;

  const loadAnalytics = useMemo(
    () =>
      buildTeacherDutyLoadSummaries(
        assignments,
        teacherPool,
        examShifts.map((s: any) => String(s.id))
      ),
    [assignments, teacherPool, examShifts]
  );

  const kpis = useMemo(() => {
    const total = assignments.length;
    const assigned = assignments.filter((a) => Boolean(a.leadInvigilatorId)).length;
    return {
      total,
      assigned,
      unassigned: Math.max(0, total - assigned),
      conflicts: conflictMap.size,
      reserveCount: reservePool.length,
    };
  }, [assignments, conflictMap, reservePool.length]);

  const persistAssignments = useCallback(
    (nextList: InvigilationAssignment[]) => {
      if (!selectedExamId) return;
      const saved = examStore.saveInvigilationAssignments(tenantId, selectedExamId, nextList);
      setStoredAssignments(saved);
    },
    [tenantId, selectedExamId]
  );

  const upsertAssignment = useCallback(
    (item: InvigilationAssignment) => {
      const idx = assignments.findIndex((a) => String(a.id) === String(item.id));
      const nextList =
        idx >= 0
          ? assignments.map((a, i) => (i === idx ? { ...item, updatedAt: new Date().toISOString() } : a))
          : [...assignments, { ...item, examId: selectedExamId, updatedAt: new Date().toISOString() }];
      persistAssignments(nextList);
      showToast(t('invigSavedToast', 'Invigilation assignment saved.'), 'success');
    },
    [assignments, persistAssignments, selectedExamId, showToast, t]
  );

  const deleteAssignment = useCallback(
    (id: string) => {
      const nextList = storedAssignments.filter((a) => String(a.id) !== String(id));
      persistAssignments(nextList);
      showToast(t('invigDeletedToast', 'Invigilation assignment removed.'), 'success');
    },
    [storedAssignments, persistAssignments, showToast, t]
  );

  const updateDutyStatus = useCallback(
    (id: string, status: DutyAttendanceStatus) => {
      const nextList = assignments.map((a) =>
        String(a.id) === String(id) ? { ...a, status, updatedAt: new Date().toISOString() } : a
      );
      persistAssignments(nextList);
    },
    [assignments, persistAssignments]
  );

  const swapInvigilator = useCallback(
    (assignmentId: string, toTeacherId: string, toTeacherName: string, reason: string) => {
      const nextList = assignments.map((a) => {
        if (String(a.id) !== String(assignmentId)) return a;
        return {
          ...a,
          replacedFrom: {
            fromTeacherId: a.leadInvigilatorId,
            fromTeacherName: a.leadInvigilatorName,
            toTeacherId,
            toTeacherName,
            reason,
            swappedAt: new Date().toISOString(),
          },
          leadInvigilatorId: toTeacherId,
          leadInvigilatorName: toTeacherName,
          status: 'REPLACED' as DutyAttendanceStatus,
          updatedAt: new Date().toISOString(),
        };
      });
      persistAssignments(nextList);
      showToast(t('invigSwappedToast', 'Replacement invigilator assigned successfully.'), 'success');
    },
    [assignments, persistAssignments, showToast, t]
  );

  const saveReserveList = useCallback(
    (nextPool: ReserveTeacherEntry[]) => {
      if (!selectedExamId) return;
      const saved = examStore.saveReservePool(tenantId, selectedExamId, nextPool);
      setReservePool(saved);
    },
    [tenantId, selectedExamId]
  );

  const runAutoRoster = useCallback(
    (config: AutoRosterConfig) => {
      const result = generateFairInvigilationRoster(assignments, teacherPool, config);
      persistAssignments(result.assignments);
      if (result.reservePool.length > 0) {
        saveReserveList(result.reservePool);
      }
      showToast(
        t('invigAutoSuccessToast', 'Fair roster generated for {count} hall slots.', {
          count: formatNumber(result.updatedCount, { useGrouping: false }),
        }),
        'success'
      );
    },
    [assignments, teacherPool, persistAssignments, saveReserveList, showToast, t, formatNumber]
  );

  return {
    tenantId,
    exams,
    selectedExamId,
    setSelectedExamId,
    activeExam,
    examOptions,
    examShifts,
    teacherPool,
    assignments,
    reservePool,
    conflictMap,
    lockState,
    isEditingLocked,
    overrideUnlocked,
    setOverrideUnlocked,
    loadAnalytics,
    kpis,
    upsertAssignment,
    deleteAssignment,
    updateDutyStatus,
    swapInvigilator,
    saveReserveList,
    runAutoRoster,
  };
}
