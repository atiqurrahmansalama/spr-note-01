import { generateDateRange } from '../../utils/examScheduleUtils';
import {
  AutoRosterConfig,
  CoInvigilatorEntry,
  InvigilationAssignment,
  ReserveTeacherEntry,
  TeacherLoadSlotSummary,
} from '../types';

export interface TeacherOption {
  id: string;
  name: string;
  departmentName?: string;
}

/**
 * Normalizes diverse teacher object shapes from staff/exam hooks into a clean array.
 */
export function normalizeTeacherPool(teachers: any[] = []): TeacherOption[] {
  const seen = new Set<string>();
  const result: TeacherOption[] = [];

  (teachers || []).forEach((t) => {
    const id = String(t?.id || t?.user_id || t?.staff_id || '').trim();
    if (!id || seen.has(id)) return;
    seen.add(id);
    const name = String(
      t?.name_en || t?.name || t?.full_name || t?.user_name || t?.label || 'Teacher'
    ).trim();
    const departmentName = String(
      t?.department_name || t?.departmentName || ''
    ).trim();
    result.push({ id, name, departmentName });
  });

  return result;
}

/**
 * Builds canonical room-based InvigilationAssignment slots by merging:
 * 1. Stored room-based assignments (preserving lead/co/status/notes/swap history)
 * 2. Scheduled subject routine rows grouped by (date + shiftId + roomNo)
 * 3. Active exam dates & shifts when no routine rows exist yet (excluding study gaps)
 */
export function buildMergedInvigilationSlots(
  activeExam: any,
  examShifts: any[],
  routineRows: any[],
  storedAssignments: InvigilationAssignment[],
  defaultRoomLabel: string = 'Main Hall'
): InvigilationAssignment[] {
  const slotMap = new Map<string, InvigilationAssignment>();
  const makeKey = (date: string, shiftId: string, roomNo: string) =>
    `${date}___${shiftId}___${roomNo.trim().toLowerCase()}`;

  // 1. Seed with stored assignments
  (storedAssignments || []).forEach((a) => {
    if (!a?.examDate || !a?.shiftId) return;
    const room = String(a.roomNo || defaultRoomLabel).trim();
    const key = makeKey(a.examDate, a.shiftId, room);
    slotMap.set(key, {
      ...a,
      roomNo: room,
      classes: Array.isArray(a.classes) ? [...a.classes] : [],
      subjects: Array.isArray(a.subjects) ? [...a.subjects] : [],
      examinerIds: Array.isArray(a.examinerIds) ? [...a.examinerIds] : [],
      coInvigilators: Array.isArray(a.coInvigilators) ? [...a.coInvigilators] : [],
      subjectCount: Number(a.subjectCount) || 0,
      status: a.status || 'ASSIGNED',
    });
  });

  // 2. Overlay subject routine rows grouped by date + shift + room
  (routineRows || []).forEach((r) => {
    if (!r?.examDate) return;
    const date = String(r.examDate).split('T')[0];
    const shiftId = String(r.shiftId || examShifts[0]?.id || 'shift_1');
    const room = String(r.roomNo || r.className || defaultRoomLabel).trim();
    const key = makeKey(date, shiftId, room);
    const matchedShift = (examShifts || []).find((s) => String(s.id) === shiftId) || {
      id: shiftId,
      name: r.shiftName || 'Shift 1',
      startTime: r.startTime || '09:00 AM',
      endTime: r.endTime || '11:00 AM',
    };

    let slot = slotMap.get(key);
    if (!slot) {
      // Check legacy dutyRoster fallback if available
      const legacyDuty = activeExam?.dutyRoster?.[`${date}___${shiftId}`];
      slot = {
        id: `INV-${date}-${shiftId}-${room.replace(/[^a-zA-Z0-9]/g, '_')}`,
        examId: String(activeExam?.id || ''),
        examDate: date,
        shiftId,
        shiftName: matchedShift.name,
        startTime: matchedShift.startTime,
        endTime: matchedShift.endTime,
        roomNo: room,
        classes: [],
        subjects: [],
        examinerIds: [],
        subjectCount: 0,
        leadInvigilatorId: String(r.invigilatorId || legacyDuty?.invigilatorId || ''),
        leadInvigilatorName: String(r.invigilatorName || legacyDuty?.invigilatorName || ''),
        coInvigilators: [],
        status: r.invigilatorId || legacyDuty?.invigilatorId ? 'ASSIGNED' : 'ASSIGNED',
        notes: r.notes || legacyDuty?.notes || '',
      };
      slotMap.set(key, slot);
    }

    slot.subjectCount += 1;
    if (r.className && !slot.classes.includes(r.className)) slot.classes.push(r.className);
    if (r.subjectName && !slot.subjects.includes(r.subjectName)) slot.subjects.push(r.subjectName);
    const examinerId = String(r.examinerId || r.evaluatorId || '').trim();
    if (examinerId && !slot.examinerIds.includes(examinerId)) {
      slot.examinerIds.push(examinerId);
    }
    if (!slot.leadInvigilatorId && r.invigilatorId) {
      slot.leadInvigilatorId = String(r.invigilatorId);
      slot.leadInvigilatorName = String(r.invigilatorName || 'Teacher');
    }
  });

  // 3. Seed empty slots from active exam scheduleDays/date range if a date has no halls yet
  const datesWithSlots = new Set(Array.from(slotMap.values()).map((s) => s.examDate));
  const examDays: Array<{ date: string; shiftCount?: number; type?: string }> = [];

  if (Array.isArray(activeExam?.scheduleDays) && activeExam.scheduleDays.length > 0) {
    activeExam.scheduleDays.forEach((d: any) => {
      if (d?.date && d.type !== 'PREPARATION_GAP' && d.type !== 'EXAM_BREAK') {
        examDays.push(d);
      }
    });
  } else if (activeExam?.startDate && activeExam?.endDate) {
    generateDateRange(activeExam.startDate, activeExam.endDate).forEach((dt) => {
      examDays.push({ date: dt, shiftCount: examShifts.length || 1 });
    });
  }

  examDays.forEach((d) => {
    if (datesWithSlots.has(d.date)) return;
    const count =
      typeof d.shiftCount === 'number'
        ? Math.max(1, Math.min(d.shiftCount, Math.max(1, examShifts.length)))
        : Math.max(1, examShifts.length);
    examShifts.slice(0, count).forEach((shift) => {
      const key = makeKey(d.date, shift.id, defaultRoomLabel);
      if (slotMap.has(key)) return;
      const legacyDuty = activeExam?.dutyRoster?.[`${d.date}___${shift.id}`];
      slotMap.set(key, {
        id: `INV-${d.date}-${shift.id}-main`,
        examId: String(activeExam?.id || ''),
        examDate: d.date,
        shiftId: shift.id,
        shiftName: shift.name,
        startTime: shift.startTime,
        endTime: shift.endTime,
        roomNo: defaultRoomLabel,
        classes: [],
        subjects: [],
        examinerIds: [],
        subjectCount: 0,
        leadInvigilatorId: String(legacyDuty?.invigilatorId || ''),
        leadInvigilatorName: String(legacyDuty?.invigilatorName || ''),
        coInvigilators: [],
        status: 'ASSIGNED',
        notes: legacyDuty?.notes || '',
      });
    });
  });

  return Array.from(slotMap.values()).sort((a, b) => {
    if (a.examDate !== b.examDate) return a.examDate.localeCompare(b.examDate);
    if (a.shiftId !== b.shiftId) return a.shiftId.localeCompare(b.shiftId);
    return a.roomNo.localeCompare(b.roomNo);
  });
}

/**
 * Computes per-teacher duty load, slot occupancy, and back-to-back shift fatigue warnings.
 */
export function buildTeacherDutyLoadSummaries(
  assignments: InvigilationAssignment[],
  teachers: TeacherOption[],
  orderedShiftIds: string[]
): {
  summaries: TeacherLoadSlotSummary[];
  fairnessScorePct: number;
  maxDuties: number;
} {
  const teacherMap = new Map<string, { name: string; count: number; slots: Set<string>; byDate: Map<string, Set<number>> }>();

  teachers.forEach((tr) => {
    teacherMap.set(tr.id, { name: tr.name, count: 0, slots: new Set(), byDate: new Map() });
  });

  const shiftOrder = new Map<string, number>();
  orderedShiftIds.forEach((id, idx) => shiftOrder.set(String(id), idx));

  const recordDuty = (teacherId: string, teacherName: string, a: InvigilationAssignment) => {
    if (!teacherId) return;
    if (!teacherMap.has(teacherId)) {
      teacherMap.set(teacherId, { name: teacherName || 'Teacher', count: 0, slots: new Set(), byDate: new Map() });
    }
    const entry = teacherMap.get(teacherId)!;
    entry.count += 1;
    entry.slots.add(`${a.examDate}___${a.shiftId}`);
    if (!entry.byDate.has(a.examDate)) entry.byDate.set(a.examDate, new Set());
    entry.byDate.get(a.examDate)!.add(shiftOrder.get(String(a.shiftId)) ?? 0);
  };

  assignments.forEach((a) => {
    if (a.status === 'ABSENT') return;
    if (a.leadInvigilatorId) recordDuty(a.leadInvigilatorId, a.leadInvigilatorName, a);
    (a.coInvigilators || []).forEach((co) => recordDuty(co.teacherId, co.teacherName, a));
  });

  let maxDuties = 0;
  let minDuties = Infinity;
  const rawList: Array<Omit<TeacherLoadSlotSummary, 'loadRatio'>> = [];

  teacherMap.forEach((val, teacherId) => {
    if (val.count > maxDuties) maxDuties = val.count;
    if (val.count < minDuties) minDuties = val.count;

    let hasBackToBackFatigue = false;
    val.byDate.forEach((shiftIndexes) => {
      const sorted = Array.from(shiftIndexes).sort((x, y) => x - y);
      for (let i = 1; i < sorted.length; i++) {
        if (sorted[i] - sorted[i - 1] === 1) {
          hasBackToBackFatigue = true;
        }
      }
    });

    rawList.push({
      teacherId,
      teacherName: val.name,
      totalDuties: val.count,
      slotKeys: val.slots,
      hasBackToBackFatigue,
    });
  });

  if (!isFinite(minDuties)) minDuties = 0;
  const fairnessScorePct =
    maxDuties <= 0 ? 100 : Math.max(0, Math.round(100 - ((maxDuties - minDuties) / maxDuties) * 55));

  const summaries: TeacherLoadSlotSummary[] = rawList
    .sort((a, b) => b.totalDuties - a.totalDuties || a.teacherName.localeCompare(b.teacherName))
    .map((item) => ({
      ...item,
      loadRatio: maxDuties > 0 ? item.totalDuties / maxDuties : 0,
    }));

  return { summaries, fairnessScorePct, maxDuties };
}

/**
 * Pure Anti-Bias Fair Auto-Roster Generator.
 * Assigns lead invigilator, optional co-invigilators, and a reserve teacher pool
 * balancing load evenly while preventing double-booking and respecting examiner anti-bias rules.
 */
export function generateFairInvigilationRoster(
  assignments: InvigilationAssignment[],
  teachers: TeacherOption[],
  config: AutoRosterConfig
): {
  assignments: InvigilationAssignment[];
  reservePool: ReserveTeacherEntry[];
  updatedCount: number;
} {
  if (teachers.length === 0) {
    return { assignments, reservePool: [], updatedCount: 0 };
  }

  const dutyCounts = new Map<string, number>();
  const busyInSlot = new Map<string, Set<string>>();
  teachers.forEach((tr) => dutyCounts.set(tr.id, 0));

  const markBusy = (teacherId: string, slotKey: string) => {
    if (!teacherId) return;
    dutyCounts.set(teacherId, (dutyCounts.get(teacherId) || 0) + 1);
    if (!busyInSlot.has(slotKey)) busyInSlot.set(slotKey, new Set());
    busyInSlot.get(slotKey)!.add(teacherId);
  };

  // Pre-count kept assignments when fillEmptyOnly is true
  if (config.fillEmptyOnly) {
    assignments.forEach((a) => {
      const slotKey = `${a.examDate}___${a.shiftId}`;
      if (a.leadInvigilatorId) markBusy(a.leadInvigilatorId, slotKey);
      (a.coInvigilators || []).forEach((co) => markBusy(co.teacherId, slotKey));
    });
  }

  const pickBestTeacher = (
    slotKey: string,
    examinerIds: Set<string>,
    excludeIds: Set<string>
  ): TeacherOption | null => {
    const busy = busyInSlot.get(slotKey) || new Set<string>();
    const candidates = teachers.filter((tr) => {
      if (busy.has(tr.id) || excludeIds.has(tr.id)) return false;
      if ((dutyCounts.get(tr.id) || 0) >= config.maxDutiesPerTeacher) return false;
      if (config.antiBiasEnabled && examinerIds.has(tr.id)) return false;
      return true;
    });

    const pool =
      candidates.length > 0
        ? candidates
        : // Relax anti-bias if strictly impossible, while still preventing same-shift double booking
          teachers.filter((tr) => !busy.has(tr.id) && !excludeIds.has(tr.id));

    if (pool.length === 0) return null;
    pool.sort((a, b) => (dutyCounts.get(a.id) || 0) - (dutyCounts.get(b.id) || 0));
    return pool[0];
  };

  let updatedCount = 0;
  const nextAssignments = assignments.map((a) => {
    const slotKey = `${a.examDate}___${a.shiftId}`;
    const examinerIds = new Set((a.examinerIds || []).map(String));

    if (config.fillEmptyOnly && a.leadInvigilatorId) {
      return a;
    }

    const excludeIds = new Set<string>();
    const lead = pickBestTeacher(slotKey, examinerIds, excludeIds);
    let nextLeadId = a.leadInvigilatorId;
    let nextLeadName = a.leadInvigilatorName;

    if (lead) {
      nextLeadId = lead.id;
      nextLeadName = lead.name;
      markBusy(lead.id, slotKey);
      excludeIds.add(lead.id);
      updatedCount += 1;
    }

    const nextCo: CoInvigilatorEntry[] = [];
    const targetCo = Math.max(0, config.coInvigilatorsPerHall);
    for (let i = 0; i < targetCo; i++) {
      const co = pickBestTeacher(slotKey, examinerIds, excludeIds);
      if (!co) break;
      nextCo.push({ teacherId: co.id, teacherName: co.name });
      markBusy(co.id, slotKey);
      excludeIds.add(co.id);
    }

    return {
      ...a,
      leadInvigilatorId: nextLeadId,
      leadInvigilatorName: nextLeadName,
      coInvigilators: nextCo,
      status: a.status === 'ABSENT' ? 'ASSIGNED' : a.status || 'ASSIGNED',
      updatedAt: new Date().toISOString(),
    };
  });

  // Select least-loaded teachers as Reserve Pool
  const sortedForReserve = [...teachers].sort(
    (a, b) => (dutyCounts.get(a.id) || 0) - (dutyCounts.get(b.id) || 0)
  );
  const reservePool: ReserveTeacherEntry[] = sortedForReserve
    .slice(0, Math.max(0, Math.min(config.reserveCount, teachers.length)))
    .map((tr) => ({
      teacherId: tr.id,
      teacherName: tr.name,
      departmentName: tr.departmentName,
    }));

  return { assignments: nextAssignments, reservePool, updatedCount };
}
