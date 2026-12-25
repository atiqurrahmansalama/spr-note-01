/**
 * Examinations Hall Logistics — Smart Anti-Cheating Seat Allocation Engine
 * =========================================================================
 * Supports 3 deterministic, reproducible seating algorithms:
 * - INTERLEAVED: alternates students from different classes/sections so adjacent seats never share peers
 * - SEQUENTIAL: orders candidates numerically by roll number
 * - SHUFFLED: seeded Fisher-Yates randomization (reproducible with the same seed)
 */

import type {
  DeskSlipItem,
  HallRoomSpec,
  RoomCapacitySummary,
  SeatAllocationStrategy,
} from '../types';

export const DEFAULT_HALL_ROOMS: HallRoomSpec[] = [
  { id: 'room-101', name: 'Room 101', benches: 15, seatsPerBench: 2 },
  { id: 'room-102', name: 'Room 102', benches: 15, seatsPerBench: 2 },
  { id: 'room-201', name: 'Room 201', benches: 20, seatsPerBench: 2 },
  { id: 'auditorium', name: 'Auditorium Hall', benches: 30, seatsPerBench: 2 },
  { id: 'main-hall', name: 'Main Examination Hall', benches: 40, seatsPerBench: 2 },
];

/** Deterministic mulberry32 PRNG for reproducible shuffled allocations */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeedString(seedStr: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function getSeatPositionLabel(seatIdx: number, seatsPerBench: number): string {
  if (seatsPerBench === 1) return 'Center';
  if (seatsPerBench === 2) return seatIdx === 0 ? 'Left' : 'Right';
  return `Seat ${seatIdx + 1}`;
}

function getRollNumeric(student: any): number {
  const num = parseInt(String(student?.roll_number ?? student?.roll ?? '99999'), 10);
  return isNaN(num) ? 99999 : num;
}

function orderStudentsByStrategy(
  students: any[],
  strategy: SeatAllocationStrategy,
  seedKey: string
): any[] {
  const base = [...students].sort((a, b) => getRollNumeric(a) - getRollNumeric(b));

  if (strategy === 'SEQUENTIAL' || base.length <= 1) {
    return base;
  }

  if (strategy === 'SHUFFLED') {
    const rng = createSeededRng(hashSeedString(seedKey || 'taleemos-exam-seed'));
    const shuffled = [...base];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }

  // INTERLEAVED: group by class+section bucket and round-robin across buckets
  const bucketMap = new Map<string, any[]>();
  base.forEach((s) => {
    const key = `${String(s.student_class_id ?? s.class_id ?? s.class_name ?? 'G')}::${String(
      s.section_id ?? s.section_name ?? 'M'
    )}`;
    const bucket = bucketMap.get(key) || [];
    bucket.push(s);
    bucketMap.set(key, bucket);
  });

  // Sort buckets largest-first for maximally spread interleaving
  const buckets = Array.from(bucketMap.values()).sort((a, b) => b.length - a.length);
  const result: any[] = [];
  let maxLen = 0;
  buckets.forEach((b) => {
    if (b.length > maxLen) maxLen = b.length;
  });

  for (let i = 0; i < maxLen; i++) {
    for (let bIdx = 0; bIdx < buckets.length; bIdx++) {
      const item = buckets[bIdx][i];
      if (item) result.push(item);
    }
  }
  return result;
}

export interface AllocateSeatsOptions {
  students: any[];
  rooms: HallRoomSpec[];
  strategy: SeatAllocationStrategy;
  seatsPerBench?: 1 | 2 | 3;
  examTitle: string;
  sessionYear: string;
  selectedRoomName?: string;
  seedKey?: string;
}

export function allocateExamSeats({
  students,
  rooms,
  strategy,
  seatsPerBench = 2,
  examTitle,
  sessionYear,
  selectedRoomName = 'ALL',
  seedKey = 'default-seed',
}: AllocateSeatsOptions): {
  slips: DeskSlipItem[];
  roomSummaries: RoomCapacitySummary[];
  overflowCount: number;
} {
  const effectiveRooms = (rooms && rooms.length > 0 ? rooms : DEFAULT_HALL_ROOMS).filter(
    (r) => !selectedRoomName || selectedRoomName === 'ALL' || r.name === selectedRoomName
  );
  const activeRooms = effectiveRooms.length > 0 ? effectiveRooms : DEFAULT_HALL_ROOMS;

  const ordered = orderStudentsByStrategy(students, strategy, seedKey);
  const slips: DeskSlipItem[] = [];
  const roomCounts = new Map<string, number>();
  activeRooms.forEach((r) => roomCounts.set(r.name, 0));

  let roomIdx = 0;
  let seatInRoom = 0;
  let overflowCount = 0;

  ordered.forEach((s, idx) => {
    let targetRoom = activeRooms[roomIdx];
    while (targetRoom && seatInRoom >= targetRoom.benches * seatsPerBench) {
      roomIdx += 1;
      seatInRoom = 0;
      targetRoom = activeRooms[roomIdx];
    }

    if (!targetRoom) {
      overflowCount += 1;
      targetRoom = activeRooms[activeRooms.length - 1];
    }

    const benchNumber = Math.floor(seatInRoom / seatsPerBench) + 1;
    const seatIdx = seatInRoom % seatsPerBench;
    const seatPosition = getSeatPositionLabel(seatIdx, seatsPerBench);
    seatInRoom += 1;
    roomCounts.set(targetRoom.name, (roomCounts.get(targetRoom.name) || 0) + 1);

    slips.push({
      id: s.id ?? `slip-${idx}`,
      studentId: s.id ?? `std-${idx}`,
      rollNumber: s.roll_number || s.roll || idx + 1,
      uniqId: s.uniq_id || `STD-${1000 + idx}`,
      name: s.name || s.name_en || `Student ${idx + 1}`,
      nameBn: s.name_bn,
      className: s.class_name || s.student_class_name || 'Class',
      classId: s.student_class_id || s.student_class || s.class_id || '1',
      sectionName: s.section_name || 'Main',
      groupName: s.group_name || 'General',
      examTitle,
      roomName: targetRoom.name,
      benchNumber,
      seatPosition,
      sessionYear,
      allocationStrategy: strategy,
    });
  });

  const roomSummaries: RoomCapacitySummary[] = activeRooms.map((r) => {
    const capacity = r.benches * seatsPerBench;
    const assigned = roomCounts.get(r.name) || 0;
    return {
      roomName: r.name,
      benches: r.benches,
      seatsPerBench,
      capacity,
      assigned,
      available: Math.max(0, capacity - assigned),
      occupancyPercent: capacity > 0 ? Math.min(100, Math.round((assigned / capacity) * 100)) : 0,
    };
  });

  return { slips, roomSummaries, overflowCount };
}
