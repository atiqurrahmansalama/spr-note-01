import { API_BASE_URL } from '@/config/api';
import { bulkMarkStudentAttendance } from '@/api/attendance';
import { auth as authStore } from '@/utils/localStore';
import type { StudentRegisterMode } from '../types';

export interface PendingAttendanceMarkEntry {
  key: string;
  studentId: string;
  slotId: string;
  date: string;
  status: string;
  payload: Record<string, any>;
  updatedAt: number;
}

const MAX_BUFFER_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const pendingMemoryCache = new Map<string, Record<string, PendingAttendanceMarkEntry>>();

function getStorageKey(moduleKey: StudentRegisterMode, tenantId?: string | null): string {
  const safeTenant =
    tenantId && tenantId !== 'ALL' && tenantId !== 'null' ? String(tenantId) : 'default';
  if (moduleKey === 'residential') {
    return `spr_res_pending_marks_${safeTenant}_v1`;
  }
  return `spr_att_${moduleKey}_pending_marks_${safeTenant}_v1`;
}

export function buildPendingMarkKey(
  studentId: string | number,
  slotId: string | number,
  dateStr: string
): string {
  return `${String(studentId)}__${String(slotId || 'main')}__${String(dateStr)}`;
}

/**
 * Synchronously reads in-flight attendance marks buffered in tenant+module-scoped localStorage.
 */
export function getPendingAttendanceMarks(
  moduleKey: StudentRegisterMode,
  tenantId?: string | null
): Record<string, PendingAttendanceMarkEntry> {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return {};
  }
  const storageKey = getStorageKey(moduleKey, tenantId);
  const cached = pendingMemoryCache.get(storageKey);
  if (cached) {
    return cached;
  }
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) {
      pendingMemoryCache.set(storageKey, {});
      return {};
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      pendingMemoryCache.set(storageKey, {});
      return {};
    }

    const now = Date.now();
    const cleaned: Record<string, PendingAttendanceMarkEntry> = {};
    let changed = false;

    Object.entries(parsed).forEach(([k, val]: [string, any]) => {
      if (val && typeof val === 'object' && now - Number(val.updatedAt || 0) <= MAX_BUFFER_AGE_MS) {
        cleaned[k] = {
          ...val,
          slotId: String(val.slotId || val.checkpointId || val.periodSlotId || 'main'),
        } as PendingAttendanceMarkEntry;
      } else {
        changed = true;
      }
    });

    if (changed) {
      localStorage.setItem(storageKey, JSON.stringify(cleaned));
    }
    pendingMemoryCache.set(storageKey, cleaned);
    return cleaned;
  } catch {
    return {};
  }
}

export function recordPendingAttendanceMark(
  moduleKey: StudentRegisterMode,
  tenantId: string | null | undefined,
  entry: Omit<PendingAttendanceMarkEntry, 'key' | 'updatedAt'>
): string {
  const key = buildPendingMarkKey(entry.studentId, entry.slotId, entry.date);
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return key;
  }
  try {
    const storageKey = getStorageKey(moduleKey, tenantId);
    const map = { ...getPendingAttendanceMarks(moduleKey, tenantId) };
    map[key] = {
      ...entry,
      key,
      updatedAt: Date.now(),
    };
    pendingMemoryCache.set(storageKey, map);
    localStorage.setItem(storageKey, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors cleanly
  }
  return key;
}

export function clearPendingAttendanceMark(
  moduleKey: StudentRegisterMode,
  tenantId: string | null | undefined,
  key: string,
  expectedUpdatedAt?: number
): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    const storageKey = getStorageKey(moduleKey, tenantId);
    const map = { ...getPendingAttendanceMarks(moduleKey, tenantId) };
    const existing = map[key];
    if (!existing) return;
    if (expectedUpdatedAt && existing.updatedAt > expectedUpdatedAt) {
      return;
    }
    delete map[key];
    pendingMemoryCache.set(storageKey, map);
    if (Object.keys(map).length === 0) {
      localStorage.removeItem(storageKey);
    } else {
      localStorage.setItem(storageKey, JSON.stringify(map));
    }
  } catch {
    // Ignore storage errors
  }
}

/**
 * Replays any buffered marks (e.g., XHRs aborted mid-flight by a fast F5 refresh).
 * When keepalive=true (pagehide/unload), uses fetch with keepalive so the request survives unload.
 */
export async function flushPendingAttendanceMarks(
  moduleKey: StudentRegisterMode,
  tenantId?: string | null,
  options: { keepalive?: boolean; minAgeMs?: number } = {}
): Promise<number> {
  const map = getPendingAttendanceMarks(moduleKey, tenantId);
  const now = Date.now();
  const minAgeMs = options.keepalive ? 0 : (options.minAgeMs ?? 1200);
  const entries = Object.values(map).filter((e) => now - Number(e.updatedAt || 0) >= minAgeMs);
  if (entries.length === 0) return 0;

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return 0;
  }

  if (options.keepalive) {
    const base = API_BASE_URL ? API_BASE_URL.replace(/\/+$/, '') : '';
    const url = `${base}/api/v1/attendance/students/bulk-mark/`;
    const token = authStore.getAccessToken();
    const activeTenant =
      (tenantId && tenantId !== 'ALL' && tenantId !== 'null' ? String(tenantId) : '') ||
      (typeof localStorage !== 'undefined' ? localStorage.getItem('active_tenant_id') || '' : '');

    entries.forEach((entry) => {
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        if (token) headers.Authorization = `Bearer ${token}`;
        if (activeTenant && activeTenant !== 'ALL' && activeTenant !== 'null') {
          headers['X-Tenant-ID'] = activeTenant;
        }
        fetch(url, {
          method: 'POST',
          headers,
          body: JSON.stringify(entry.payload),
          keepalive: true,
        })
          .then((res) => {
            if (res.ok) {
              clearPendingAttendanceMark(moduleKey, tenantId, entry.key, entry.updatedAt);
            }
          })
          .catch(() => {});
      } catch {
        // Leave in localStorage for recovery on next mount
      }
    });
    return entries.length;
  }

  let flushed = 0;
  for (const entry of entries) {
    try {
      await bulkMarkStudentAttendance(entry.payload);
      clearPendingAttendanceMark(moduleKey, tenantId, entry.key, entry.updatedAt);
      flushed += 1;
    } catch {
      // Retain in buffer if network is unreachable
    }
  }
  return flushed;
}
