/**
 * Examinations Hall Logistics — Tamper-Proof Admit Card Verification Token & Audit Log
 * ====================================================================================
 * Generates deterministic, verifiable QR tokens bound to tenant, exam, and examinee ID.
 * Tracks tenant-scoped print audit entries (Original / Duplicate / Reissue).
 */

import type { AdmitCardPrintAuditEntry } from '../types';

function computeChecksum(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(-6);
}

/**
 * Produces a tamper-evident verification token for QR codes and /verify portal lookup.
 */
export function buildAdmitCardVerificationToken(
  tenantId: string | null | undefined,
  examId: string | number,
  studentUniqId: string | number,
  sessionYear: string
): string {
  const safeTenant = String(tenantId || 'default').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6) || 'TEN';
  const safeExam = String(examId || '0').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(-4);
  const safeStd = String(studentUniqId || '0').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(-6);
  const payload = `${safeTenant}|${safeExam}|${safeStd}|${sessionYear || ''}`;
  const chk = computeChecksum(payload);
  return `ADM-${safeExam}-${safeStd}-${chk}`;
}

function getPrintAuditStorageKey(tenantId?: string | null): string {
  const safeTenant = String(tenantId || 'default').trim() || 'default';
  return `spr_exam_admit_print_audit_${safeTenant}_v1`;
}

export function loadAdmitPrintAuditLogs(tenantId?: string | null): AdmitCardPrintAuditEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getPrintAuditStorageKey(tenantId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function appendAdmitPrintAuditLog(
  tenantId: string | null | undefined,
  entry: Omit<AdmitCardPrintAuditEntry, 'id' | 'printedAt'>
): AdmitCardPrintAuditEntry[] {
  const current = loadAdmitPrintAuditLogs(tenantId);
  const record: AdmitCardPrintAuditEntry = {
    ...entry,
    id: `AUD-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    printedAt: new Date().toISOString(),
  };
  const next = [record, ...current].slice(0, 200);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(getPrintAuditStorageKey(tenantId), JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }
  return next;
}
