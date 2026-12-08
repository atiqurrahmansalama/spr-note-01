/**
 * SPR Note — Academic Sessions Store
 * ===================================
 * Strictly tenant-scoped academic session store and offline sync reconciler.
 * Adheres to Rule 11 (Multi-Tenant Isolation & Zero Data Leakage).
 */

import { KEYS, readJSON, writeJSON } from '../coreStore';
import type { AcademicSessionItem } from './types';

const getScopedSessionKey = (tenantId?: string | null): string => {
  const resolved =
    tenantId && String(tenantId).trim() && String(tenantId).toUpperCase() !== 'ALL'
      ? String(tenantId).trim()
      : typeof localStorage !== 'undefined'
      ? localStorage.getItem('active_tenant_id') ||
        localStorage.getItem('spr_active_tenant_id') ||
        ''
      : '';
  return `spr_sessions_${resolved || 'default'}`;
};

export const sessions = {
  /**
   * Read strictly tenant-isolated sessions from local cache.
   * Never leaks legacy unscoped `KEYS.SESSIONS` across institutions.
   */
  getAll: (tenantId?: string | null): AcademicSessionItem[] => {
    const key = getScopedSessionKey(tenantId);
    const scoped = readJSON(key, null);
    if (scoped && Array.isArray(scoped)) return scoped;
    return [];
  },

  saveAll: (list: AcademicSessionItem[], tenantId?: string | null): AcademicSessionItem[] => {
    const key = getScopedSessionKey(tenantId);
    writeJSON(key, list);
    return list;
  },

  /** Add new session under active or specified tenant. Supports object or string. */
  add: (
    sessionData: string | Partial<AcademicSessionItem>,
    tenantId?: string | null
  ): { updated: AcademicSessionItem[]; newSession: AcademicSessionItem | null } => {
    const key = getScopedSessionKey(tenantId);
    const list = sessions.getAll(tenantId);
    const name = typeof sessionData === 'string' ? sessionData.trim() : (sessionData.name || '').trim();
    const rawCat = typeof sessionData === 'object' && (sessionData.category || sessionData.type)
      ? String(sessionData.category || sessionData.type).toUpperCase()
      : 'QURAN';
    const category: 'QURAN' | 'BOOK' = rawCat === 'BOOK' ? 'BOOK' : 'QURAN';

    const exists = list.some(
      (s) => s.name?.toLowerCase() === name?.toLowerCase()
    );
    if (!exists && name) {
      const newSession: AcademicSessionItem = {
        id:
          typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : String(Date.now()),
        name,
        category,
        type: category,
        description:
          typeof sessionData === 'object' ? String(sessionData.description || '').trim() : '',
        order_rank:
          typeof sessionData === 'object' && sessionData.order_rank !== undefined
            ? Number(sessionData.order_rank) || 0
            : list.length + 1,
        is_active:
          typeof sessionData === 'object' && sessionData.is_active !== undefined
            ? Boolean(sessionData.is_active)
            : true,
        _local: true,
      };
      const updated = [...list, newSession];
      writeJSON(key, updated);
      return { updated, newSession };
    }
    return { updated: list, newSession: null };
  },

  /** Delete session by ID or name under active or specified tenant. */
  remove: (idOrName: string, tenantId?: string | null): AcademicSessionItem[] => {
    const key = getScopedSessionKey(tenantId);
    const target = String(idOrName || '').trim();
    const targetLower = target.toLowerCase();
    const updated = sessions
      .getAll(tenantId)
      .filter(
        (s) =>
          String(s.id ?? '') !== target &&
          String(s.name || '').trim().toLowerCase() !== targetLower
      );
    writeJSON(key, updated);
    return updated;
  },
};

export function mergeSessions(
  apiSessions: AcademicSessionItem[],
  localSessions: AcademicSessionItem[],
  tenantId?: string | null
): AcademicSessionItem[] {
  const apiNames = new Set(
    (apiSessions || []).map((s) => String(s.name || '').trim().toLowerCase()).filter(Boolean)
  );
  const apiIds = new Set(
    (apiSessions || []).map((s) => String(s.id ?? '')).filter(Boolean)
  );

  // Only preserve genuine offline-created drafts (_local === true) not yet persisted to server;
  // server-deleted sessions must NEVER be resurrected as _local entries.
  const localOnly = (localSessions || [])
    .filter(
      (s) =>
        s &&
        s._local === true &&
        !apiNames.has(String(s.name || '').trim().toLowerCase()) &&
        !apiIds.has(String(s.id ?? ''))
    )
    .map((s) => ({
      ...s,
      category: s.category || (s.type === 'BOOK' ? 'BOOK' : 'QURAN'),
      type: s.type || s.category || 'QURAN',
      description: s.description || '',
      order_rank: typeof s.order_rank === 'number' ? s.order_rank : 0,
      is_active: s.is_active !== false,
      _local: true,
    }));

  const merged: AcademicSessionItem[] = [
    ...apiSessions.map((s) => {
      const copy = { ...s };
      delete copy._local;
      const cat = (copy.category || copy.type || 'QURAN').toUpperCase();
      copy.category = cat === 'BOOK' ? 'BOOK' : 'QURAN';
      copy.type = copy.category;
      copy.description = copy.description || '';
      copy.order_rank = typeof copy.order_rank === 'number' ? copy.order_rank : 0;
      copy.is_active = copy.is_active !== false;
      return copy;
    }),
    ...localOnly,
  ];

  const scopedKey = getScopedSessionKey(tenantId);
  writeJSON(scopedKey, merged);
  return merged;
}
