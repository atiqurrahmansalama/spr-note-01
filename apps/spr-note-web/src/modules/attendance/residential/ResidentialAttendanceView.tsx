import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { TimerIcon } from '@/components/ui/Icons';
import CheckpointForm from '../CheckpointForm';
import {
  StudentAttendanceRegister,
  type AttendanceSlotItem,
} from '@/modules/attendance/shared';
import {
  getAttendanceSlots,
  createAttendanceSlot,
  updateAttendanceSlot,
} from '@/api/attendance';
import { enqueueMutation } from '@/offline';
import { attendanceFilters } from '@/utils/localStore';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { useRightSidebar, useDrawerRegistration } from '@/context/RightSidebarContext';
import { useResidentialTranslation } from './locales';
import type { ResidentialAttendanceViewProps, ResidentialCheckpoint } from './types';

/**
 * Residential Attendance Register View
 * Built on the shared StudentAttendanceRegister engine with DB-backed
 * RESIDENTIAL_PRAYER roll-call checkpoints.
 */
export default function ResidentialAttendanceView({
  departmentId: propDepartmentId,
  classId: propClassId,
  sectionId: propSectionId,
  groupId: propGroupId,
  hideHeader = false,
  onStudentClick,
}: ResidentialAttendanceViewProps): React.JSX.Element {
  const { showToast } = useToast() as any;
  const { activeTenantId } = useTenant() as any;
  const { openDrawer, closeRightSidebar } = useRightSidebar() as any;
  const { t } = useResidentialTranslation();

  const [checkpoints, setCheckpoints] = useState<ResidentialCheckpoint[]>([]);
  const [checkpointsLoaded, setCheckpointsLoaded] = useState<boolean>(false);
  const registerReloadRef = useRef<(() => void) | null>(null);
  const checkpointsRef = useRef<ResidentialCheckpoint[]>([]);
  checkpointsRef.current = checkpoints;

  const loadCheckpointsFromDb = useCallback(async () => {
    try {
      const data = await getAttendanceSlots({ slot_type: 'RESIDENTIAL_PRAYER', page_size: 200 });
      const rawList = Array.isArray(data) ? data : data?.results || [];
      const activeList = rawList.filter((s: any) => !s.is_deleted && s.is_active !== false);
      const mapped: ResidentialCheckpoint[] = activeList.map((s: any) => ({
        id: String(s.id),
        name: s.name,
        time: s.start_time ? String(s.start_time).slice(0, 5) : '',
        effective_from: s.effective_from || undefined,
        effective_to: s.effective_to || undefined,
        history_log: s.history_log || [],
        is_deleted: Boolean(s.is_deleted),
      }));
      setCheckpoints(mapped);
    } catch {
      setCheckpoints([]);
    } finally {
      setCheckpointsLoaded(true);
    }
  }, []);

  useEffect(() => {
    setCheckpoints([]);
    setCheckpointsLoaded(false);
    loadCheckpointsFromDb();
  }, [activeTenantId, loadCheckpointsFromDb]);

  const handleCheckpointsDiscovered = useCallback((discovered: AttendanceSlotItem[]) => {
    setCheckpoints((prev) =>
      prev.length === 0 && discovered.length > 0 ? (discovered as ResidentialCheckpoint[]) : prev
    );
    setCheckpointsLoaded(true);
  }, []);

  // DB-backed Checkpoint Add / Edit Drawer
  useDrawerRegistration(
    'checkpoint',
    (params: any) => {
      const mode = params.get('mode') || 'add';
      const chkId = params.get('id');
      const currentCheckpoints = checkpointsRef.current;
      const foundChk = chkId ? currentCheckpoints.find((c) => String(c.id) === String(chkId)) : null;

      return {
        title:
          mode === 'add'
            ? t('addCheckpointTitle', 'Add Residential Checkpoint')
            : `${t('editCheckpointTitle', 'Edit Checkpoint')}: ${foundChk?.name || ''}`,
        category: t('title', 'Residential Attendance'),
        size: 'md',
        content: (
          <CheckpointForm
            editingCheckpoint={foundChk}
            onSaved={async (chkData: any) => {
              const apiPayload = {
                name: chkData.name,
                slot_type: 'RESIDENTIAL_PRAYER',
                start_time: chkData.time || '05:30',
                effective_from: chkData.effective_from || undefined,
                history_log: chkData.history_log || [],
                order_rank: foundChk ? undefined : currentCheckpoints.length + 1,
                is_active: true,
              };

              try {
                if (foundChk) {
                  await updateAttendanceSlot(foundChk.id, apiPayload);
                  showToast(`Checkpoint "${chkData.name}" updated.`, 'success');
                } else {
                  await createAttendanceSlot(apiPayload);
                  showToast(`Checkpoint "${chkData.name}" created.`, 'success');
                }
                closeRightSidebar();
                await loadCheckpointsFromDb();
                registerReloadRef.current?.();
              } catch (err: any) {
                if (!navigator.onLine) {
                  await enqueueMutation({
                    module: 'attendance',
                    action: foundChk ? 'UPDATE' : 'CREATE',
                    endpoint: foundChk
                      ? `/api/v1/attendance/slots/${foundChk.id}/`
                      : '/api/v1/attendance/slots/',
                    payload: apiPayload,
                  });
                  closeRightSidebar();
                  showToast(
                    t('offlineSaved', 'Saved offline. Will sync automatically when connected.'),
                    'info'
                  );
                } else {
                  showToast(
                    err?.response?.data?.detail || 'Failed to save residential checkpoint.',
                    'error'
                  );
                }
              }
            }}
            onCancel={closeRightSidebar}
          />
        ),
      };
    },
    [closeRightSidebar, loadCheckpointsFromDb, showToast, t]
  );

  const handleRegisterRefresh = useCallback((fn: () => void) => {
    registerReloadRef.current = fn;
  }, []);

  const loadSavedFilters = useCallback(
    (tid?: string | null) => attendanceFilters.getResidentialFilters(tid),
    []
  );
  const saveFilters = useCallback(
    (tid: string | null | undefined, state: any) =>
      attendanceFilters.saveResidentialFilters(tid, state),
    []
  );

  const extraActionMenuItems = useMemo(
    () => [
      {
        label: t('addCheckpoint', 'Add Checkpoint'),
        icon: TimerIcon,
        onClick: () => openDrawer('checkpoint', { mode: 'add' }),
      },
    ],
    [openDrawer, t]
  );

  const emptySlotsConfig = useMemo(
    () => ({
      icon: TimerIcon,
      title: t('noCheckpointsTitle', 'No Residential Checkpoints Configured'),
      description: t(
        'noCheckpointsDesc',
        'Create daily residential roll-call checkpoints (such as Fajr Wakeup, Maghrib Roll Call, or Night Bed Check) to start recording boarding attendance.'
      ),
      actionLabel: t('addCheckpoint', 'Add Checkpoint'),
      onAction: () => openDrawer('checkpoint', { mode: 'add' }),
    }),
    [openDrawer, t]
  );

  return (
    <StudentAttendanceRegister
      mode="residential"
      t={t}
      departmentId={propDepartmentId}
      classId={propClassId}
      sectionId={propSectionId}
      groupId={propGroupId}
      hideHeader={hideHeader}
      onStudentClick={onStudentClick}
      headerIcon={TimerIcon}
      title={t('title', 'Residential Attendance')}
      subtitle={t(
        'subtitle',
        'Time & Checkpoint roll-call attendance register for boarding and dormitory students'
      )}
      descriptorLabel={t('descriptorLabel', 'Time & Checkpoint')}
      slotLabel={t('checkpointLabel', 'Checkpoint')}
      allSlotsLabel={t('allCheckpoints', 'All Checkpoints (Daily Roll Call)')}
      showTeacherFilter={false}
      timelineDrawerKey="checkpoint-timeline"
      timelineTitle={t('checkpointTimelineTitle', 'Residential Checkpoint Timeline')}
      adminOverrideTitle={t('adminOverrideTitle', 'Admin Checkpoint Override')}
      csvFilePrefix="residential_attendance"
      emptyMessage={t('emptyMessage', 'No students found for the selected residential filters.')}
      slots={checkpoints}
      slotsLoaded={checkpointsLoaded}
      onSlotsDiscovered={handleCheckpointsDiscovered}
      onReloadSlots={loadCheckpointsFromDb}
      emptySlotsConfig={emptySlotsConfig}
      extraActionMenuItems={extraActionMenuItems}
      loadSavedFilters={loadSavedFilters}
      saveFilters={saveFilters}
      registerRefreshCallback={handleRegisterRefresh}
    />
  );
}
