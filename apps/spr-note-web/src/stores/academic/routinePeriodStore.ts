/**
 * SPR Note — Routine & Academic Period Store
 * ===========================================
 * Configurable Period Categories, Ordinal Period Sequences, and Attendance Flags.
 */

import { readJSON, writeJSON } from '../coreStore';
import type { PeriodCategory, PeriodSequence } from './types';

export const DEFAULT_PERIOD_CATEGORIES: PeriodCategory[] = [];

export function getOrdinalPeriodLabel(numOrStr?: string | number | null): string {
  if (!numOrStr) return '1st Period';
  if (typeof numOrStr === 'string') {
    const trimmed = numOrStr.trim();
    if (/^\d+(st|nd|rd|th)\s+period$/i.test(trimmed)) {
      return trimmed;
    }
    // UUID / Hash protection: do NOT parse UUIDs as numbers!
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}/i.test(trimmed) || trimmed.length > 20) {
      return '1st Period';
    }
    const match = trimmed.match(
      /^(?:period[_\-\s]*|slot[_\-\s]*|p)?(\d+)(?:st|nd|rd|th)?(?:\s*period)?$/i
    );
    if (match && match[1]) {
      const n = parseInt(match[1], 10);
      const s = ['th', 'st', 'nd', 'rd'];
      const v = n % 100;
      const suffix = s[(v - 20) % 10] || s[v] || s[0];
      return `${n}${suffix} Period`;
    }
    const anyMatch = trimmed.match(/\b(\d+)(?:st|nd|rd|th)?\b/);
    if (anyMatch && anyMatch[1]) {
      const n = parseInt(anyMatch[1], 10);
      if (n > 0 && n <= 50) {
        const s = ['th', 'st', 'nd', 'rd'];
        const v = n % 100;
        const suffix = s[(v - 20) % 10] || s[v] || s[0];
        return `${n}${suffix} Period`;
      }
    }
  }
  const n = typeof numOrStr === 'number' ? numOrStr : parseInt(numOrStr, 10) || 1;
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  const suffix = s[(v - 20) % 10] || s[v] || s[0];
  return `${n}${suffix} Period`;
}

export const DEFAULT_PERIOD_SEQUENCES: PeriodSequence[] = [];

export const periodCategoriesStore = {
  getCategories: (tenantId?: string | null): PeriodCategory[] => {
    const key = `spr_period_categories_${tenantId || 'default'}`;
    const stored = readJSON(key, null);
    if (!stored || !Array.isArray(stored)) {
      return [];
    }
    return [...stored].sort((a: any, b: any) => (Number(a.order) || 99) - (Number(b.order) || 99));
  },

  saveCategories: (tenantId: string | null | undefined, categories: PeriodCategory[]): PeriodCategory[] => {
    const key = `spr_period_categories_${tenantId || 'default'}`;
    writeJSON(key, categories);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('spr_period_categories_updated', { detail: categories }));
    }
    return categories;
  },

  addCategory: (tenantId: string | null | undefined, catData: Partial<PeriodCategory>): PeriodCategory => {
    const list = periodCategoriesStore.getCategories(tenantId);
    const rawCodeBase = String(catData.code || catData.name || '')
      .toUpperCase()
      .replace(/[^A-Z0-9_]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 26);
    const codeSeed = rawCodeBase.length >= 2 ? rawCodeBase : `CAT_${Date.now().toString(36).toUpperCase()}`;
    let uniqueCode = codeSeed;
    let suffix = 2;
    while (list.some((c) => c.code === uniqueCode)) {
      uniqueCode = `${codeSeed.slice(0, 24)}_${suffix}`;
      suffix += 1;
    }

    const baseId = catData.id || `cat_${uniqueCode.toLowerCase()}_${Date.now().toString(36)}`;
    const uniqueId = list.some((c) => c.id === baseId)
      ? `${baseId}_${Math.random().toString(36).slice(2, 6)}`
      : baseId;

    const newCategory: PeriodCategory = {
      ...catData,
      id: uniqueId,
      code: uniqueCode,
      name: String(catData.name || uniqueCode).trim(),
      ...(catData.name_i18n ? { name_i18n: catData.name_i18n } : {}),
      badge: String(catData.badge || catData.name || uniqueCode).trim(),
      description: String(catData.description || '').trim(),
      ...(catData.description_i18n ? { description_i18n: catData.description_i18n } : {}),
      affects_class_attendance:
        catData.affects_class_attendance !== undefined
          ? Boolean(catData.affects_class_attendance)
          : true,
      order: catData.order !== undefined && Number(catData.order) > 0 ? Number(catData.order) : list.length + 1,
      is_active: catData.is_active !== undefined ? Boolean(catData.is_active) : true,
      createdAt: new Date().toISOString(),
    };
    const updated = [...list, newCategory].sort(
      (a: any, b: any) => (Number(a.order) || 99) - (Number(b.order) || 99)
    );
    periodCategoriesStore.saveCategories(tenantId, updated);
    return newCategory;
  },

  updateCategory: (
    tenantId: string | null | undefined,
    id: string,
    updatedData: Partial<PeriodCategory>
  ): PeriodCategory[] => {
    const list = periodCategoriesStore.getCategories(tenantId);
    const updated = list
      .map((c) =>
        c.id === id || c.code === id
          ? {
              ...c,
              ...updatedData,
              id: c.id,
              code: c.code,
              updatedAt: new Date().toISOString(),
            }
          : c
      )
      .sort((a: any, b: any) => (Number(a.order) || 99) - (Number(b.order) || 99));
    periodCategoriesStore.saveCategories(tenantId, updated);
    return updated;
  },

  deleteCategory: (tenantId: string | null | undefined, id: string): PeriodCategory[] => {
    const list = periodCategoriesStore.getCategories(tenantId);
    const updated = list.filter((c) => c.id !== id && c.code !== id);
    periodCategoriesStore.saveCategories(tenantId, updated);
    return updated;
  },

  isAttendanceTrackedForSlot: (tenantId: string | null | undefined, slotOrTypeCode: any): boolean => {
    if (!slotOrTypeCode) return true;
    const typeCode =
      typeof slotOrTypeCode === 'string'
        ? slotOrTypeCode
        : slotOrTypeCode.slot_type || slotOrTypeCode.code || slotOrTypeCode.id;
    if (!typeCode) return true;
    const categories = periodCategoriesStore.getCategories(tenantId);
    const found = categories.find((c) => c.code === typeCode || c.id === typeCode);
    if (found) {
      return found.affects_class_attendance !== false;
    }
    return true;
  },

  getAttendanceTrackedCategoryCodes: (tenantId?: string | null): string[] => {
    const categories = periodCategoriesStore.getCategories(tenantId);
    return categories
      .filter((c) => c.affects_class_attendance !== false)
      .map((c) => c.code || c.id);
  },

  getAttendanceExcludedCategoryCodes: (tenantId?: string | null): string[] => {
    const categories = periodCategoriesStore.getCategories(tenantId);
    return categories
      .filter((c) => c.affects_class_attendance === false)
      .map((c) => c.code || c.id);
  },
};

export const periodSequencesStore = {
  getSequences: (tenantId?: string | null): PeriodSequence[] => {
    const key = `spr_period_sequences_${tenantId || 'default'}`;
    const stored = readJSON(key, null);
    if (!stored || !Array.isArray(stored)) {
      return [];
    }
    return [...stored].sort((a, b) => (Number(a.order) || 99) - (Number(b.order) || 99));
  },

  saveSequences: (tenantId: string | null | undefined, sequences: PeriodSequence[]): PeriodSequence[] => {
    const key = `spr_period_sequences_${tenantId || 'default'}`;
    const safe = Array.isArray(sequences) ? sequences : [];
    writeJSON(key, safe);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('spr_period_sequences_updated', { detail: safe }));
    }
    return safe;
  },

  addSequence: (tenantId: string | null | undefined, seqData: Partial<PeriodSequence>): PeriodSequence => {
    const list = periodSequencesStore.getSequences(tenantId);
    const orderNum = parseInt(String(seqData.order), 10) || list.length + 1;
    const ordinal = getOrdinalPeriodLabel(orderNum);
    const label = seqData.name || seqData.badge || ordinal;
    const newSeq: PeriodSequence = {
      ...seqData,
      id: seqData.id || `period_seq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      order: orderNum,
      name: label,
      badge: seqData.badge || label,
      code: (seqData.code || `PERIOD_${orderNum}`)
        .toUpperCase()
        .replace(/[^A-Z0-9_]/g, '_')
        .slice(0, 30),
      description: seqData.description || '',
      is_active: seqData.is_active !== undefined ? Boolean(seqData.is_active) : true,
      createdAt: new Date().toISOString(),
    };
    const updated = [...list, newSeq].sort((a, b) => (Number(a.order) || 99) - (Number(b.order) || 99));
    periodSequencesStore.saveSequences(tenantId, updated);
    return newSeq;
  },

  updateSequence: (
    tenantId: string | null | undefined,
    id: string | number,
    updatedData: Partial<PeriodSequence>
  ): PeriodSequence[] => {
    const list = periodSequencesStore.getSequences(tenantId);
    const updated = list
      .map((s) =>
        s.id === id || s.code === id || String(s.order) === String(id)
          ? {
              ...s,
              ...updatedData,
              order:
                updatedData.order !== undefined
                  ? parseInt(String(updatedData.order), 10) || s.order
                  : s.order,
              name: updatedData.name || s.name,
              badge: updatedData.badge || updatedData.name || s.badge,
              updatedAt: new Date().toISOString(),
            }
          : s
      )
      .sort((a, b) => (Number(a.order) || 99) - (Number(b.order) || 99));
    periodSequencesStore.saveSequences(tenantId, updated);
    return updated;
  },

  deleteSequence: (tenantId: string | null | undefined, id: string | number): PeriodSequence[] => {
    const list = periodSequencesStore.getSequences(tenantId);
    const updated = list.filter(
      (s) => s.id !== id && s.code !== id && String(s.order) !== String(id)
    );
    periodSequencesStore.saveSequences(tenantId, updated);
    return updated;
  },

  getOptions: (
    tenantId?: string | null
  ): Array<{ value: string; label: string; description: string; order: number }> => {
    const list = periodSequencesStore.getSequences(tenantId);
    return list
      .filter((s) => s.is_active !== false)
      .map((s) => ({
        value: String(s.order),
        label: s.name || s.badge || getOrdinalPeriodLabel(s.order),
        description: s.description || '',
        order: s.order,
      }));
  },

  getLabelForOrder: (tenantId: string | null | undefined, orderNum: string | number): string => {
    const list = periodSequencesStore.getSequences(tenantId);
    const found = list.find(
      (s) => String(s.order) === String(orderNum) || s.id === orderNum || s.code === orderNum
    );
    return found ? found.name || found.badge : getOrdinalPeriodLabel(orderNum);
  },
};
