/**
 * Examinations Hall Logistics — Canonical Eligibility Gate Engine
 * ================================================================
 * Single source of truth for Admit Card issuance eligibility checks:
 * - Fee clearance rule (due balance check)
 * - Attendance threshold rule (minimum % required)
 * - Roll / Registration lock check
 * - Tenant-scoped admin override persistence with audit metadata
 */

import type {
  EligibilityEvaluation,
  EligibilityPolicy,
  EligibilityStatus,
} from '../types';

export const DEFAULT_ELIGIBILITY_POLICY: EligibilityPolicy = {
  requireFeeClearance: true,
  requireAttendanceThreshold: true,
  minAttendancePercent: 75,
  requireRollAssigned: true,
};

export interface EligibilityOverrideEntry {
  studentId: string;
  examId: string;
  reason: string;
  overriddenAt: string;
  overriddenBy: string;
}

function getOverrideStorageKey(tenantId?: string | null): string {
  const safeTenant = String(tenantId || 'default').trim() || 'default';
  return `spr_exam_eligibility_overrides_${safeTenant}_v1`;
}

function getPolicyStorageKey(tenantId?: string | null): string {
  const safeTenant = String(tenantId || 'default').trim() || 'default';
  return `spr_exam_eligibility_policy_${safeTenant}_v1`;
}

export function loadEligibilityPolicy(tenantId?: string | null): EligibilityPolicy {
  if (typeof window === 'undefined') return DEFAULT_ELIGIBILITY_POLICY;
  try {
    const raw = window.localStorage.getItem(getPolicyStorageKey(tenantId));
    if (!raw) return DEFAULT_ELIGIBILITY_POLICY;
    const parsed = JSON.parse(raw);
    return {
      requireFeeClearance:
        parsed.requireFeeClearance !== undefined
          ? Boolean(parsed.requireFeeClearance)
          : DEFAULT_ELIGIBILITY_POLICY.requireFeeClearance,
      requireAttendanceThreshold:
        parsed.requireAttendanceThreshold !== undefined
          ? Boolean(parsed.requireAttendanceThreshold)
          : DEFAULT_ELIGIBILITY_POLICY.requireAttendanceThreshold,
      minAttendancePercent:
        typeof parsed.minAttendancePercent === 'number' && !isNaN(parsed.minAttendancePercent)
          ? Math.max(0, Math.min(100, parsed.minAttendancePercent))
          : DEFAULT_ELIGIBILITY_POLICY.minAttendancePercent,
      requireRollAssigned:
        parsed.requireRollAssigned !== undefined
          ? Boolean(parsed.requireRollAssigned)
          : DEFAULT_ELIGIBILITY_POLICY.requireRollAssigned,
    };
  } catch {
    return DEFAULT_ELIGIBILITY_POLICY;
  }
}

export function saveEligibilityPolicy(
  tenantId: string | null | undefined,
  policy: EligibilityPolicy
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getPolicyStorageKey(tenantId), JSON.stringify(policy));
  } catch {
    // ignore storage quota errors
  }
}

export function loadEligibilityOverrides(
  tenantId?: string | null
): Record<string, EligibilityOverrideEntry> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(getOverrideStorageKey(tenantId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function toggleEligibilityOverride(
  tenantId: string | null | undefined,
  examId: string | number,
  studentId: string | number,
  actorName = 'Administrator',
  reason = 'Manual administrative clearance'
): Record<string, EligibilityOverrideEntry> {
  const current = loadEligibilityOverrides(tenantId);
  const key = `${String(examId)}::${String(studentId)}`;
  const next = { ...current };
  if (next[key]) {
    delete next[key];
  } else {
    next[key] = {
      studentId: String(studentId),
      examId: String(examId),
      reason,
      overriddenAt: new Date().toISOString(),
      overriddenBy: actorName,
    };
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(getOverrideStorageKey(tenantId), JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

/**
 * Pure deterministic evaluator for one examinee against the active policy.
 */
export function evaluateExamineeEligibility(
  student: any,
  examId: string | number,
  policy: EligibilityPolicy,
  overrides: Record<string, EligibilityOverrideEntry> = {}
): EligibilityEvaluation {
  const studentId = String(student?.id ?? '');
  const overrideKey = `${String(examId)}::${studentId}`;
  const overrideEntry = overrides[overrideKey];

  const reasons: string[] = [];

  // 1. Fee Clearance evaluation (reads canonical due fields if present)
  const rawDue =
    student?.due_amount ??
    student?.fee_due ??
    student?.outstanding_balance ??
    student?.balance_due;
  const dueAmount = rawDue !== undefined && rawDue !== null ? Number(rawDue) : 0;
  const feeCleared =
    student?.fee_cleared !== undefined
      ? Boolean(student.fee_cleared)
      : isNaN(dueAmount)
      ? true
      : dueAmount <= 0;

  if (policy.requireFeeClearance && !feeCleared) {
    reasons.push('FEE_DUE');
  }

  // 2. Attendance Threshold evaluation
  const rawAtt =
    student?.attendance_percent ??
    student?.attendance_rate ??
    student?.attendance_percentage;
  const attendancePercent =
    rawAtt !== undefined && rawAtt !== null && !isNaN(Number(rawAtt))
      ? Math.max(0, Math.min(100, Number(rawAtt)))
      : null;

  if (
    policy.requireAttendanceThreshold &&
    attendancePercent !== null &&
    attendancePercent < policy.minAttendancePercent
  ) {
    reasons.push('LOW_ATTENDANCE');
  }

  // 3. Roll Assignment check
  const rollVal = String(student?.roll_number ?? student?.roll ?? '').trim();
  const hasRoll = Boolean(rollVal && rollVal !== '0');
  if (policy.requireRollAssigned && !hasRoll) {
    reasons.push('NO_ROLL');
  }

  let status: EligibilityStatus = 'ELIGIBLE';
  if (reasons.length > 0) {
    status = overrideEntry ? 'OVERRIDE' : 'WITHHELD';
  }

  return {
    status,
    reasons,
    feeDue: isNaN(dueAmount) ? 0 : Math.max(0, dueAmount),
    attendancePercent,
    hasRoll,
    overrideBy: overrideEntry?.overriddenBy,
    overrideAt: overrideEntry?.overriddenAt,
    overrideReason: overrideEntry?.reason,
  };
}
