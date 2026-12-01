import {
  buildPendingMarkKey,
  getPendingAttendanceMarks,
  recordPendingAttendanceMark,
  clearPendingAttendanceMark,
  flushPendingAttendanceMarks,
  type PendingAttendanceMarkEntry,
} from '@/modules/attendance/shared';

export { buildPendingMarkKey };

export type PendingResidentialMarkEntry = PendingAttendanceMarkEntry;

export function getPendingResidentialMarks(tenantId?: string | null) {
  return getPendingAttendanceMarks('residential', tenantId);
}

export function recordPendingResidentialMark(
  tenantId: string | null | undefined,
  entry: {
    studentId: string;
    checkpointId: string;
    date: string;
    status: string;
    payload: Record<string, any>;
  }
): string {
  return recordPendingAttendanceMark('residential', tenantId, {
    studentId: entry.studentId,
    slotId: entry.checkpointId,
    date: entry.date,
    status: entry.status,
    payload: entry.payload,
  });
}

export function clearPendingResidentialMark(
  tenantId: string | null | undefined,
  key: string,
  expectedUpdatedAt?: number
): void {
  clearPendingAttendanceMark('residential', tenantId, key, expectedUpdatedAt);
}

export async function flushPendingResidentialMarks(
  tenantId?: string | null,
  options: { keepalive?: boolean; minAgeMs?: number } = {}
): Promise<number> {
  return flushPendingAttendanceMarks('residential', tenantId, options);
}
