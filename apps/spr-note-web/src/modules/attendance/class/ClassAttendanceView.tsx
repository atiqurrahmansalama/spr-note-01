import React, { useCallback, useMemo, useRef, Suspense, lazy } from 'react';
import { useNavigate } from 'react-router-dom';
import { MatrixIcon, PlusIcon, TimerIcon } from '@/components/ui/Icons';
import {
  StudentAttendanceRegister,
  useConfiguredClassPeriodSlots,
} from '@/modules/attendance/shared';
import { attendanceFilters } from '@/utils/localStore';
import { useTenant } from '@/context/TenantContext';
import { useRightSidebar, useDrawerRegistration } from '@/context/RightSidebarContext';
import { useClassAttendanceTranslation } from './locales';
import type { ClassAttendanceViewProps } from './types';

const PeriodSlotForm = lazy(
  () => import('@/modules/academy/routine-curriculum/periods/PeriodSlotForm')
);

/**
 * Class Attendance Matrix View
 * Reuses the unified StudentAttendanceRegister engine and shared useConfiguredClassPeriodSlots
 * hook with DB-backed dynamic Period Slots (`Time & Period`), empty-state onboarding, and zero hardcodes.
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
  const registerReloadRef = useRef<(() => void) | null>(null);

  const {
    periods,
    rawPeriodSlots,
    periodsLoaded,
    loadPeriodsFromDb,
    handlePeriodsDiscovered,
  } = useConfiguredClassPeriodSlots(activeTenantId, language);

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
