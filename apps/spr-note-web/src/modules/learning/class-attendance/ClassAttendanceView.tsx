import React, { useState, useEffect, useCallback, useMemo, useRef, Suspense, lazy } from 'react';
import { useNavigate } from 'react-router-dom';
import { MatrixIcon, PlusIcon, TimerIcon } from '@/components/ui/Icons';
import {
  StudentAttendanceRegister,
  type AttendanceSlotItem,
} from '@/modules/attendance/shared';
import { getPeriodSlots } from '@/api/academy';
import { attendanceFilters, periodCategoriesStore } from '@/utils/localStore';
import { getLocalizedValue } from '@/i18n/localizedEntity';
import { useTenant } from '@/context/TenantContext';
import { useRightSidebar, useDrawerRegistration } from '@/context/RightSidebarContext';
import { useClassAttendanceTranslation } from './locales';
import type { ClassAttendanceViewProps } from './types';

const PeriodSlotForm = lazy(
  () => import('@/modules/academy/routine-curriculum/periods/PeriodSlotForm')
);

/**
 * Class Attendance Matrix View
 * Reuses the unified StudentAttendanceRegister engine with DB-backed
 * dynamic Period Slots (`Time & Period`), empty-state onboarding, and zero hardcodes.
 */
export default function ClassAttendanceView({
  departmentId: propDepartmentId,
  classId: propClassId,
  sectionId: propSectionId,
  groupId: propGroupId,
  hideHeader = false,
  onStudentClick,
}: ClassAttendanceViewProps & {
  departmentId?: string | number | null;
  sectionId?: string | number | null;
}): React.JSX.Element {
  const navigate = useNavigate();
  const { activeTenantId } = useTenant() as any;
  const { openDrawer, closeRightSidebar } = useRightSidebar() as any;
  const { t, language } = useClassAttendanceTranslation();

  const [periods, setPeriods] = useState<AttendanceSlotItem[]>([]);
  const [rawPeriodSlots, setRawPeriodSlots] = useState<any[]>([]);
  const [periodsLoaded, setPeriodsLoaded] = useState<boolean>(false);
  const registerReloadRef = useRef<(() => void) | null>(null);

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
          getLocalizedValue(s.period_name_i18n, language) || s.period_name || '';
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
          period_order: s.period_order,
          start_time: s.start_time ? String(s.start_time).slice(0, 5) : '',
          end_time: s.end_time ? String(s.end_time).slice(0, 5) : '',
          time: timeStr,
          student_class: s.student_class ? String(s.student_class) : null,
          student_class_name: s.student_class_name || '',
          section: s.section ? String(s.section) : null,
          section_name: s.section_name || '',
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
    loadPeriodsFromDb();

    const handlePeriodsChanged = () => {
      loadPeriodsFromDb();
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

  // Register inline Period Slot Creation Drawer so admins can configure a period directly
  useDrawerRegistration(
    'period_slot',
    () => ({
      title: t('addPeriodTitle', 'Add Period Slot'),
      subtitle: t(
        'addPeriodSubtitle',
        'Configure a daily class period slot before taking class attendance'
      ),
      category: t('title', 'Class Attendance'),
      icon: TimerIcon,
      size: 'md',
      content: (
        <Suspense fallback={null}>
          <PeriodSlotForm
            key={`attendance-add-period-${activeTenantId || 'default'}-${rawPeriodSlots.length}`}
            defaultClassId={propClassId || null}
            existingSlots={rawPeriodSlots}
            nextOrder={rawPeriodSlots.length + 1}
            onSaved={async () => {
              closeRightSidebar();
              await loadPeriodsFromDb();
              registerReloadRef.current?.();
            }}
            onCancel={closeRightSidebar}
          />
        </Suspense>
      ),
    }),
    [activeTenantId, propClassId, rawPeriodSlots, closeRightSidebar, loadPeriodsFromDb, t]
  );

  const loadSavedFilters = useCallback(
    (tid?: string | null) => attendanceFilters.getMonthlyFilters(tid),
    []
  );
  const saveFilters = useCallback(
    (tid: string | null | undefined, state: any) =>
      attendanceFilters.saveMonthlyFilters(tid, state),
    []
  );

  const extraActionMenuItems = useMemo(
    () => [
      {
        label: t('addPeriodAction', 'Add Period Slot'),
        icon: PlusIcon,
        onClick: () => openDrawer('period_slot', { mode: 'add' }),
      },
      {
        label: t('managePeriodsAction', 'Manage Periods & Routine'),
        icon: TimerIcon,
        onClick: () => navigate('/academy/periods?tab=periods'),
      },
    ],
    [openDrawer, navigate, t]
  );

  const emptySlotsConfig = useMemo(
    () => ({
      icon: TimerIcon,
      title: t('noPeriodsTitle', 'No Class Periods Configured'),
      description: t(
        'noPeriodsDesc',
        'Add at least one academic class period slot (e.g. 1st Period, Morning Session) before recording class attendance.'
      ),
      actionLabel: t('addPeriodAction', 'Add Period Slot'),
      onAction: () => openDrawer('period_slot', { mode: 'add' }),
    }),
    [openDrawer, t]
  );

  const handleRegisterRefresh = useCallback((fn: () => void) => {
    registerReloadRef.current = fn;
  }, []);

  return (
    <StudentAttendanceRegister
      mode="class"
      t={t}
      departmentId={propDepartmentId}
      classId={propClassId}
      sectionId={propSectionId}
      groupId={propGroupId}
      hideHeader={hideHeader}
      onStudentClick={onStudentClick}
      headerIcon={MatrixIcon}
      title={t('title', 'Class Attendance')}
      subtitle={t(
        'subtitle',
        'Time & Period attendance register for daily academic classes and student sections'
      )}
      descriptorLabel={t('descriptorLabel', 'Time & Period')}
      slotLabel={t('periodLabel', 'Period')}
      allSlotsLabel={t('allPeriods', 'All Periods (Daily Routine)')}
      showTeacherFilter={true}
      timelineDrawerKey="period-timeline"
      timelineTitle={t('periodTimelineTitle', 'Class Period Timeline')}
      adminOverrideTitle={t('adminOverrideTitle', 'Admin Period Override')}
      csvFilePrefix="class_attendance"
      emptyMessage={t('emptyMessage', 'No students found for the selected class filters.')}
      slots={periods}
      slotsLoaded={periodsLoaded}
      onSlotsDiscovered={handlePeriodsDiscovered}
      onReloadSlots={loadPeriodsFromDb}
      emptySlotsConfig={emptySlotsConfig}
      extraActionMenuItems={extraActionMenuItems}
      loadSavedFilters={loadSavedFilters}
      saveFilters={saveFilters}
      registerRefreshCallback={handleRegisterRefresh}
    />
  );
}
