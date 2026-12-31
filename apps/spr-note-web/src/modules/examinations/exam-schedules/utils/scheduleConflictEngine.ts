import { resolveEffectiveExamStatus } from '../exam-details/utils/examLifecycleUtils';
import { Exam, ExamScheduleDay, ExamShift } from '../exam-details/types';
import { generateDateRange } from './examScheduleUtils';

export interface UnifiedConflictItem {
  type:
    | 'CLASS_DOUBLE_BOOKED'
    | 'EXAMINER_CLASH'
    | 'INVIGILATOR_CLASH'
    | 'ROOM_CLASH'
    | 'STUDY_GAP_VIOLATION'
    | 'OUT_OF_DEPT_WINDOW'
    | 'HEAVY_DAY_LOAD'
    | 'TEACHER_DOUBLE_DUTY'
    | 'ANTI_BIAS_WARNING';
  severity: 'danger' | 'warning' | 'info';
  title: string;
  message: string;
}

export interface UnifiedConflictResult {
  conflictMap: Map<string, UnifiedConflictItem[]>;
  totalConflictsCount: number;
  dangerCount: number;
  warningCount: number;
  hasAnyConflict: boolean;
  conflictsList: Array<{ itemId: string; item: any; conflicts: UnifiedConflictItem[] }>;
}

export interface DepartmentScheduleContext {
  departmentId: string;
  isCustom: boolean;
  startDate: string;
  endDate: string;
  shifts: ExamShift[];
  scheduleDays: ExamScheduleDay[];
  examDates: string[];
  studyGapDates: Set<string>;
}

export interface RoutineReadinessMetrics {
  totalScheduled: number;
  totalExpected: number;
  completionPct: number;
  conflictCount: number;
  missingExaminerCount: number;
  missingRoomCount: number;
  unscheduledCount: number;
}

export interface ScheduleLockState {
  isLocked: boolean;
  effectiveStatus: string;
  reasonKey: string;
  defaultReason: string;
}

/**
 * Canonical lifecycle lock check shared by Tab 2 (Subject Routine) and Tab 3 (Invigilation).
 * Routines and duty rosters lock automatically when effective status reaches PREVIEW/PUBLISHED/UNDER_REVIEW/CERTIFIED.
 */
export function getExamScheduleLockState(exam?: Partial<Exam> | null): ScheduleLockState {
  const effectiveStatus = resolveEffectiveExamStatus(exam);
  if (effectiveStatus === 'CERTIFIED') {
    return {
      isLocked: true,
      effectiveStatus,
      reasonKey: 'lockReasonCertified',
      defaultReason: 'This examination is certified and permanently locked against schedule edits.',
    };
  }
  if (effectiveStatus === 'PUBLISHED') {
    return {
      isLocked: true,
      effectiveStatus,
      reasonKey: 'lockReasonPublished',
      defaultReason: 'Results are published. Schedule and invigilation edits are read-only by default.',
    };
  }
  if (effectiveStatus === 'UNDER_REVIEW') {
    return {
      isLocked: true,
      effectiveStatus,
      reasonKey: 'lockReasonReview',
      defaultReason: 'This examination is under academic review. Edits require admin override.',
    };
  }
  return {
    isLocked: false,
    effectiveStatus,
    reasonKey: '',
    defaultReason: '',
  };
}

/**
 * Resolves the effective schedule context for a given department, seamlessly merging
 * per-department overrides (dates, shifts, scheduleDays, study gaps) over global exam defaults.
 */
export function resolveDepartmentScheduleContext(
  exam?: Exam | null,
  departmentId?: string | null
): DepartmentScheduleContext {
  const globalShifts: ExamShift[] =
    Array.isArray(exam?.shifts) && exam.shifts.length > 0
      ? exam.shifts
      : [
          {
            id: 'shift_1',
            name: 'Shift 1',
            startTime: exam?.defaultStartTime || '09:00 AM',
            endTime: exam?.defaultEndTime || '11:00 AM',
          },
        ];

  const globalDays: ExamScheduleDay[] = Array.isArray(exam?.scheduleDays)
    ? exam.scheduleDays
    : [];

  const targetDeptId = String(departmentId || '').trim();
  const deptOverride =
    exam?.isMultiDepartmentSchedule &&
    Array.isArray(exam?.departmentSchedules) &&
    targetDeptId &&
    targetDeptId !== 'ALL'
      ? exam.departmentSchedules.find(
          (ds) => ds?.enabled !== false && String(ds.departmentId).trim() === targetDeptId
        )
      : undefined;

  const startDate = deptOverride?.startDate || exam?.startDate || '';
  const endDate = deptOverride?.endDate || exam?.endDate || '';
  const shifts =
    deptOverride && Array.isArray(deptOverride.shifts) && deptOverride.shifts.length > 0
      ? deptOverride.shifts
      : globalShifts;
  const scheduleDays =
    deptOverride && Array.isArray(deptOverride.scheduleDays) && deptOverride.scheduleDays.length > 0
      ? deptOverride.scheduleDays
      : globalDays;

  const studyGapDates = new Set<string>();
  const examDatesFromDays: string[] = [];

  scheduleDays.forEach((d) => {
    if (!d?.date) return;
    if (d.type === 'PREPARATION_GAP' || d.type === 'EXAM_BREAK') {
      studyGapDates.add(d.date);
    } else {
      examDatesFromDays.push(d.date);
    }
  });

  const examDates =
    examDatesFromDays.length > 0
      ? examDatesFromDays
      : startDate && endDate
      ? generateDateRange(startDate, endDate).filter((dt) => !studyGapDates.has(dt))
      : [];

  return {
    departmentId: targetDeptId,
    isCustom: Boolean(deptOverride),
    startDate,
    endDate,
    shifts,
    scheduleDays,
    examDates,
    studyGapDates,
  };
}

/**
 * Shared pure conflict detector for Subject Routine rows (Tab 2).
 * Checks:
 * - Class double-booking (same date + shift)
 * - Examiner simultaneous clash (same date + shift)
 * - Invigilator simultaneous clash (same date + shift)
 * - Room / Hall clash across distinct classes (same date + shift + room)
 * - Study gap violation
 * - Outside department date window warning
 */
export function detectSharedRoutineConflicts(
  items: any[] = [],
  activeExam?: Exam | null
): UnifiedConflictResult {
  if (!Array.isArray(items) || items.length === 0) {
    return {
      conflictMap: new Map(),
      totalConflictsCount: 0,
      dangerCount: 0,
      warningCount: 0,
      hasAnyConflict: false,
      conflictsList: [],
    };
  }

  const conflictMap = new Map<string, UnifiedConflictItem[]>();
  const addConflict = (itemId: string, conflict: UnifiedConflictItem) => {
    const key = String(itemId);
    if (!conflictMap.has(key)) conflictMap.set(key, []);
    conflictMap.get(key)!.push(conflict);
  };

  const classSlotBuckets = new Map<string, any[]>();
  const examinerSlotBuckets = new Map<string, any[]>();
  const invigilatorSlotBuckets = new Map<string, any[]>();
  const roomSlotBuckets = new Map<string, any[]>();
  const classDayBuckets = new Map<string, any[]>();
  const deptContextCache = new Map<string, DepartmentScheduleContext>();

  const getDeptCtx = (deptId: string) => {
    if (!deptContextCache.has(deptId)) {
      deptContextCache.set(deptId, resolveDepartmentScheduleContext(activeExam, deptId));
    }
    return deptContextCache.get(deptId)!;
  };

  items.forEach((item) => {
    if (!item || !item.id) return;
    const date = String(item.examDate || item.date || '').split('T')[0];
    const shiftId = String(item.shiftId || 'shift_1');
    if (!date) return;

    const classId = String(item.classId || '').trim();
    if (classId) {
      const ck = `${date}___${shiftId}___${classId}`;
      if (!classSlotBuckets.has(ck)) classSlotBuckets.set(ck, []);
      classSlotBuckets.get(ck)!.push(item);

      const dk = `${date}___${classId}`;
      if (!classDayBuckets.has(dk)) classDayBuckets.set(dk, []);
      classDayBuckets.get(dk)!.push(item);
    }

    const examinerId = String(item.examinerId || item.evaluatorId || '').trim();
    if (examinerId && examinerId !== 'ALL' && examinerId !== 'UNASSIGNED') {
      const ek = `${date}___${shiftId}___${examinerId}`;
      if (!examinerSlotBuckets.has(ek)) examinerSlotBuckets.set(ek, []);
      examinerSlotBuckets.get(ek)!.push(item);
    }

    const invigilatorId = String(item.invigilatorId || item.teacherId || '').trim();
    if (invigilatorId && invigilatorId !== 'ALL' && invigilatorId !== 'UNASSIGNED') {
      const ik = `${date}___${shiftId}___${invigilatorId}`;
      if (!invigilatorSlotBuckets.has(ik)) invigilatorSlotBuckets.set(ik, []);
      invigilatorSlotBuckets.get(ik)!.push(item);
    }

    const roomNo = String(item.roomNo || '').trim().toLowerCase();
    if (roomNo) {
      const rk = `${date}___${shiftId}___${roomNo}`;
      if (!roomSlotBuckets.has(rk)) roomSlotBuckets.set(rk, []);
      roomSlotBuckets.get(rk)!.push(item);
    }

    if (activeExam) {
      const ctx = getDeptCtx(String(item.departmentId || 'ALL'));
      if (ctx.studyGapDates.has(date)) {
        addConflict(item.id, {
          type: 'STUDY_GAP_VIOLATION',
          severity: 'warning',
          title: 'Scheduled on Study Gap',
          message: `${item.subjectName || 'Subject'} is scheduled on a designated study gap (${date}).`,
        });
      }
      if (ctx.isCustom && ctx.startDate && ctx.endDate && (date < ctx.startDate || date > ctx.endDate)) {
        addConflict(item.id, {
          type: 'OUT_OF_DEPT_WINDOW',
          severity: 'warning',
          title: 'Outside Department Window',
          message: `${date} is outside this department's window (${ctx.startDate} - ${ctx.endDate}).`,
        });
      }
    }
  });

  classSlotBuckets.forEach((bucket) => {
    if (bucket.length > 1) {
      const names = bucket.map((b) => b.subjectName || 'Subject').join(', ');
      bucket.forEach((it) => {
        addConflict(String(it.id), {
          type: 'CLASS_DOUBLE_BOOKED',
          severity: 'danger',
          title: 'Class Double-Booked',
          message: `Class "${it.className || 'Class'}" has ${bucket.length} subjects in this slot: ${names}.`,
        });
      });
    }
  });

  examinerSlotBuckets.forEach((bucket) => {
    if (bucket.length > 1) {
      const classes = bucket.map((b) => b.className || 'Class').join(', ');
      bucket.forEach((it) => {
        addConflict(String(it.id), {
          type: 'EXAMINER_CLASH',
          severity: 'warning',
          title: 'Examiner Simultaneous Duty',
          message: `Examiner "${it.examinerName || 'Teacher'}" is assigned to multiple classes (${classes}).`,
        });
      });
    }
  });

  invigilatorSlotBuckets.forEach((bucket) => {
    if (bucket.length > 1) {
      const halls = bucket.map((b) => b.roomNo || b.className || 'Room').join(', ');
      bucket.forEach((it) => {
        addConflict(String(it.id), {
          type: 'INVIGILATOR_CLASH',
          severity: 'warning',
          title: 'Invigilator Simultaneous Duty',
          message: `Invigilator "${it.invigilatorName || 'Teacher'}" is scheduled in multiple rooms (${halls}).`,
        });
      });
    }
  });

  roomSlotBuckets.forEach((bucket) => {
    const uniqueSubjects = new Set(bucket.map((b) => String(b.subjectId || b.subjectName || b.id)));
    if (bucket.length > 1 && uniqueSubjects.size > 1) {
      const classes = Array.from(new Set(bucket.map((b) => b.className || 'Class'))).join(', ');
      bucket.forEach((it) => {
        addConflict(String(it.id), {
          type: 'ROOM_CLASH',
          severity: 'info',
          title: 'Shared Hall',
          message: `Room "${it.roomNo}" hosts multiple subjects simultaneously (${classes}).`,
        });
      });
    }
  });

  let dangerCount = 0;
  let warningCount = 0;
  const conflictsList: Array<{ itemId: string; item: any; conflicts: UnifiedConflictItem[] }> = [];
  conflictMap.forEach((conflicts, itemId) => {
    if (conflicts.some((c) => c.severity === 'danger')) dangerCount += 1;
    else if (conflicts.some((c) => c.severity === 'warning')) warningCount += 1;
    const item = items.find((it) => String(it.id) === String(itemId));
    conflictsList.push({ itemId, item, conflicts });
  });

  return {
    conflictMap,
    totalConflictsCount: conflictMap.size,
    dangerCount,
    warningCount,
    hasAnyConflict: conflictMap.size > 0,
    conflictsList,
  };
}

/**
 * Shared conflict detector for Invigilation Assignments (Tab 3).
 * Detects teacher double-booking in the same date + shift across multiple halls
 * and flags anti-bias warnings when a teacher invigilates their own subject/examiner paper.
 */
export function detectInvigilationConflicts(
  assignments: Array<{
    id: string;
    examDate: string;
    shiftId: string;
    roomNo: string;
    leadInvigilatorId?: string;
    leadInvigilatorName?: string;
    coInvigilators?: Array<{ teacherId: string; teacherName: string }>;
    examinerIds?: string[];
  }>
): Map<string, UnifiedConflictItem[]> {
  const conflictMap = new Map<string, UnifiedConflictItem[]>();
  const add = (id: string, conflict: UnifiedConflictItem) => {
    if (!conflictMap.has(id)) conflictMap.set(id, []);
    conflictMap.get(id)!.push(conflict);
  };

  const teacherSlotMap = new Map<string, typeof assignments>();

  assignments.forEach((a) => {
    if (!a?.examDate || !a?.shiftId) return;
    const assignedTeachers: Array<{ id: string; name: string }> = [];
    if (a.leadInvigilatorId) {
      assignedTeachers.push({
        id: String(a.leadInvigilatorId),
        name: a.leadInvigilatorName || 'Teacher',
      });
    }
    (a.coInvigilators || []).forEach((co) => {
      if (co?.teacherId) {
        assignedTeachers.push({
          id: String(co.teacherId),
          name: co.teacherName || 'Teacher',
        });
      }
    });

    // Anti-bias check
    const examinerSet = new Set((a.examinerIds || []).map(String));
    assignedTeachers.forEach((tr) => {
      if (examinerSet.has(tr.id)) {
        add(a.id, {
          type: 'ANTI_BIAS_WARNING',
          severity: 'warning',
          title: 'Anti-Bias Notice',
          message: `${tr.name} is the examiner for a subject scheduled in ${a.roomNo || 'this hall'}.`,
        });
      }

      const key = `${a.examDate}___${a.shiftId}___${tr.id}`;
      if (!teacherSlotMap.has(key)) teacherSlotMap.set(key, []);
      teacherSlotMap.get(key)!.push(a);
    });
  });

  teacherSlotMap.forEach((bucket, key) => {
    const uniqueAssignments = Array.from(new Set(bucket.map((b) => b.id)));
    if (uniqueAssignments.length > 1) {
      const rooms = bucket.map((b) => b.roomNo || 'Hall').join(', ');
      uniqueAssignments.forEach((id) => {
        const hasTeacher = bucket.find((b) => b.id === id);
        if (!hasTeacher) return;
        const teacherId = key.split('___')[2];
        const tName =
          String(hasTeacher.leadInvigilatorId) === teacherId
            ? hasTeacher.leadInvigilatorName
            : hasTeacher.coInvigilators?.find((c) => String(c.teacherId) === teacherId)?.teacherName;
        add(id, {
          type: 'TEACHER_DOUBLE_DUTY',
          severity: 'danger',
          title: 'Double Duty Conflict',
          message: `${tName || 'Teacher'} is assigned to multiple halls in this shift (${rooms}).`,
        });
      });
    }
  });

  return conflictMap;
}

/**
 * Pure canonical KPI calculator for Tab 2 (Subject Routine Readiness Strip).
 */
export function buildRoutineReadinessMetrics(
  rows: any[] = [],
  unscheduledCount: number = 0,
  conflictCount: number = 0
): RoutineReadinessMetrics {
  const totalScheduled = Array.isArray(rows) ? rows.length : 0;
  const totalExpected = totalScheduled + Math.max(0, unscheduledCount);
  const completionPct =
    totalExpected > 0 ? Math.round((totalScheduled / totalExpected) * 100) : totalScheduled > 0 ? 100 : 0;

  let missingExaminerCount = 0;
  let missingRoomCount = 0;

  (rows || []).forEach((r) => {
    const hasExaminer = Boolean(String(r?.examinerId || r?.evaluatorId || '').trim());
    const hasRoom = Boolean(String(r?.roomNo || '').trim());
    if (!hasExaminer) missingExaminerCount += 1;
    if (!hasRoom) missingRoomCount += 1;
  });

  return {
    totalScheduled,
    totalExpected,
    completionPct,
    conflictCount,
    missingExaminerCount,
    missingRoomCount,
    unscheduledCount,
  };
}
