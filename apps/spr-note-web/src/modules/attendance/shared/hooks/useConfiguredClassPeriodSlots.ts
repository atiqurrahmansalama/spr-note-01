import { useState, useEffect, useCallback } from 'react';
import { getPeriodSlots } from '@/api/academy';
import { periodCategoriesStore } from '@/utils/localStore';
import type { LanguageCode } from '@/i18n';
import { getLocalizedValue } from '@/i18n/localizedEntity';
import type { AttendanceSlotItem } from '../types';

export interface UseConfiguredClassPeriodSlotsResult {
  periods: AttendanceSlotItem[];
  rawPeriodSlots: any[];
  periodsLoaded: boolean;
  loadPeriodsFromDb: () => Promise<void>;
  handlePeriodsDiscovered: (discovered: AttendanceSlotItem[]) => void;
}

/**
 * Shared DB-backed Class Period Slots loader reused by both Class Attendance
 * and Teacher Class Conduction so slot filtering, tracking exclusions, and live
 * updates stay 100% synchronized from a single source of truth.
 */
export function useConfiguredClassPeriodSlots(
  activeTenantId?: string | null,
  language: LanguageCode | string = 'en'
): UseConfiguredClassPeriodSlotsResult {
  const [periods, setPeriods] = useState<AttendanceSlotItem[]>([]);
  const [rawPeriodSlots, setRawPeriodSlots] = useState<any[]>([]);
  const [periodsLoaded, setPeriodsLoaded] = useState<boolean>(false);

  const loadPeriodsFromDb = useCallback(async () => {
    try {
      const data = await getPeriodSlots({
        page_size: 200,
        all: true,
        ...(activeTenantId && activeTenantId !== 'ALL' ? { institution: activeTenantId } : {}),
      });
      const rawList = Array.isArray(data) ? data : data?.results || [];
      const activeList = rawList.filter((s: any) => !s.is_deleted && s.is_active !== false);
      setRawPeriodSlots(activeList);

      const trackedSlots = activeList.filter((s: any) =>
        periodCategoriesStore.isAttendanceTrackedForSlot(activeTenantId, s)
      );

      const mapped: AttendanceSlotItem[] = trackedSlots.map((s: any) => {
        const localizedName =
          getLocalizedValue(s.period_name_i18n, language as LanguageCode) || s.period_name || '';
        const timeStr =
          s.start_time && s.end_time
            ? `${String(s.start_time).slice(0, 5)} – ${String(s.end_time).slice(0, 5)}`
            : s.start_time
              ? String(s.start_time).slice(0, 5)
              : '';
        return {
          id: String(s.id),
          name: localizedName,
          period_name: localizedName,
          order: s.period_order,
          period_order: s.period_order,
          start_time: s.start_time ? String(s.start_time).slice(0, 5) : '',
          end_time: s.end_time ? String(s.end_time).slice(0, 5) : '',
          time: timeStr,
          student_class: s.student_class ? String(s.student_class) : null,
          student_class_name: s.student_class_name || '',
          section: s.section ? String(s.section) : null,
          section_name: s.section_name || '',
          teacher_id: s.teacher ? String(s.teacher) : s.teacher_id ? String(s.teacher_id) : null,
          effective_from: s.effective_from || undefined,
          effective_to: s.effective_to || undefined,
          is_deleted: Boolean(s.is_deleted),
        };
      });
      setPeriods(mapped);
    } catch {
      setPeriods([]);
      setRawPeriodSlots([]);
    } finally {
      setPeriodsLoaded(true);
    }
  }, [activeTenantId, language]);

  useEffect(() => {
    setPeriods([]);
    setRawPeriodSlots([]);
    setPeriodsLoaded(false);
    void loadPeriodsFromDb();

    const handlePeriodsChanged = () => {
      void loadPeriodsFromDb();
    };
    window.addEventListener('spr_period_slots_updated', handlePeriodsChanged);
    window.addEventListener('spr_period_categories_updated', handlePeriodsChanged);
    return () => {
      window.removeEventListener('spr_period_slots_updated', handlePeriodsChanged);
      window.removeEventListener('spr_period_categories_updated', handlePeriodsChanged);
    };
  }, [activeTenantId, loadPeriodsFromDb]);

  const handlePeriodsDiscovered = useCallback((discovered: AttendanceSlotItem[]) => {
    setPeriods((prev) =>
      prev.length === 0 && discovered.length > 0 ? discovered : prev
    );
    setPeriodsLoaded(true);
  }, []);

  return {
    periods,
    rawPeriodSlots,
    periodsLoaded,
    loadPeriodsFromDb,
    handlePeriodsDiscovered,
  };
}
