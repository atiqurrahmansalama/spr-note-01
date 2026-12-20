import React, { useState, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { DrawerContainer } from '@/components/layout';
import { SkeletonBlock } from '@/components/ui/ModuleSkeletons';
import { DutyIcon, AttendanceIcon } from '@/components/ui/Icons';
import { useRightSidebar, useDrawerRegistration } from '@/context/RightSidebarContext';
import { useToast } from '@/context/ToastContext';
import { fetchWithAuth } from '@/utils/authService';
import {
  getTeacherAssignments,
  getStaffDuties,
  getStaffAttendance,
} from '@/api/staff';
import { OfficialDutyDrawerForm } from '@/modules/academy/calendar-events/components';
import {
  StaffDutiesTab,
  StaffAttendanceTab,
  type TeacherAssignmentItem,
  type GeneralDutyItem,
  type InstitutionalDutySummaryItem,
} from '../../profile/tabs';
import type { StaffAttendanceRecord } from '@/types/staff';
import type { StaffMember } from '../../types';

export interface UseRosterSideDrawersOptions {
  canAssignDuties?: boolean;
  onUpdated?: () => void;
}

export function useRosterSideDrawers({
  canAssignDuties = true,
  onUpdated,
}: UseRosterSideDrawersOptions = {}) {
  const navigate = useNavigate();
  const { showToast } = useToast() as any;
  const { openDrawer, closeDrawer } = useRightSidebar() as any;

  const [activeStaff, setActiveStaff] = useState<StaffMember | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [assignments, setAssignments] = useState<TeacherAssignmentItem[]>([]);
  const [duties, setDuties] = useState<GeneralDutyItem[]>([]);
  const [institutionalDuties, setInstitutionalDuties] = useState<InstitutionalDutySummaryItem[]>([]);
  const [attendanceLogs, setAttendanceLogs] = useState<StaffAttendanceRecord[]>([]);

  const stateRef = useRef({
    staff: activeStaff,
    loading,
    assignments,
    duties,
    institutionalDuties,
    attendanceLogs,
  });
  stateRef.current = {
    staff: activeStaff,
    loading,
    assignments,
    duties,
    institutionalDuties,
    attendanceLogs,
  };

  const loadDutiesBundle = useCallback(async (staff: StaffMember) => {
    setLoading(true);
    const staffCanonicalId = staff.id;
    const rawUser = (staff as any).user_id || (staff as any).user;
    const staffUserId =
      rawUser && typeof rawUser === 'object' ? rawUser.id : rawUser;

    try {
      const [assignRes, dutyRes, instDutyRes] = await Promise.allSettled([
        staff.staff_type === 'TEACHING'
          ? getTeacherAssignments({ teacher: staffCanonicalId })
          : Promise.resolve([]),
        staff.staff_type !== 'TEACHING'
          ? getStaffDuties({ staff: staffCanonicalId })
          : Promise.resolve([]),
        staffUserId
          ? fetchWithAuth(`/api/v1/institutional-tasks/?assigned_to=${staffUserId}`).then((r) =>
              r.ok ? r.json() : []
            )
          : Promise.resolve([]),
      ]);

      if (assignRes.status === 'fulfilled') {
        const aVal = assignRes.value;
        setAssignments(Array.isArray(aVal) ? aVal : aVal?.results || []);
      }
      if (dutyRes.status === 'fulfilled') {
        const dVal = dutyRes.value;
        setDuties(Array.isArray(dVal) ? dVal : dVal?.results || []);
      }
      if (instDutyRes.status === 'fulfilled') {
        const idVal = instDutyRes.value;
        const allTasks = Array.isArray(idVal) ? idVal : idVal?.results || [];
        const filteredTasks = staffUserId
          ? allTasks.filter((task: any) => String(task.assigned_to) === String(staffUserId))
          : [];
        setInstitutionalDuties(filteredTasks);
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to load staff duties', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  const loadAttendanceBundle = useCallback(async (staff: StaffMember) => {
    setLoading(true);
    try {
      const attVal = await getStaffAttendance({ staff: staff.id });
      setAttendanceLogs(Array.isArray(attVal) ? attVal : attVal?.results || []);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to load attendance logs', 'error');
      setAttendanceLogs([]);
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  const openOperationalDutiesDrawer = useCallback(
    (staff: StaffMember) => {
      setActiveStaff(staff);
      openDrawer('roster-staff-duties-drawer');
      loadDutiesBundle(staff);
    },
    [openDrawer, loadDutiesBundle]
  );

  const openAttendanceLogsDrawer = useCallback(
    (staff: StaffMember) => {
      setActiveStaff(staff);
      openDrawer('roster-staff-attendance-drawer');
      loadAttendanceBundle(staff);
    },
    [openDrawer, loadAttendanceBundle]
  );

  const handleOpenOfficialDutyAssign = useCallback(() => {
    openDrawer('roster-staff-official-duty');
  }, [openDrawer]);

  useDrawerRegistration(
    'roster-staff-official-duty',
    useCallback(() => {
      const s = stateRef.current.staff;
      if (!s) return null;
      const rawUser = (s as any).user_id || (s as any).user;
      const targetUserId = rawUser && typeof rawUser === 'object' ? rawUser.id : rawUser;
      const displayName = s.user_name || s.name_en || s.employee_id || 'Staff Member';
      const todayStr = new Date().toISOString().split('T')[0];

      return {
        title: 'Assign Official Duty',
        subtitle: `Assign duty for ${displayName} • Synced with /staff/official-duties`,
        category: 'Official Duties',
        icon: DutyIcon,
        size: 'md' as const,
        content: (
          <OfficialDutyDrawerForm
            key={`roster-official-duty-${s.id}-${todayStr}`}
            duty={
              {
                assigned_to: targetUserId ? String(targetUserId) : '',
                assigned_to_name: displayName,
              } as any
            }
            initialDate={todayStr}
            initialEditMode={true}
            canEdit={canAssignDuties}
            onSave={async (savedDuty) => {
              try {
                const res = await fetchWithAuth('/api/v1/institutional-tasks/', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(savedDuty),
                });
                if (res.ok) {
                  showToast('Official duty assigned successfully!', 'success');
                  window.dispatchEvent(
                    new CustomEvent('spr_institutional_duties_updated', { detail: { reload: true } })
                  );
                  loadDutiesBundle(s);
                  onUpdated?.();
                  closeDrawer();
                } else {
                  const errPayload = await res.json().catch(() => ({}));
                  const errMsg =
                    errPayload?.detail ||
                    errPayload?.error ||
                    errPayload?.message ||
                    'Failed to save official duty.';
                  showToast(String(errMsg), 'error');
                }
              } catch {
                showToast('Error saving official duty.', 'error');
              }
            }}
            onCancel={closeDrawer}
          />
        ),
      };
    }, [canAssignDuties, closeDrawer, loadDutiesBundle, onUpdated, showToast]),
    [activeStaff?.id, canAssignDuties]
  );

  useDrawerRegistration(
    'roster-staff-duties-drawer',
    useCallback(() => {
      const { staff: s, loading: isBusy, assignments: a, duties: d, institutionalDuties: inst } =
        stateRef.current;
      if (!s) return null;
      return {
        title: s.staff_type === 'TEACHING' ? 'Classes & Operational Duties' : 'Operational Duties',
        subtitle: s.user_name || s.name_en || s.employee_id || 'Staff Member',
        category: 'Staff Directory',
        icon: DutyIcon,
        width: 640,
        content: (
          <DrawerContainer padding="none">
            {isBusy ? (
              <div className="space-y-3 py-2">
                <SkeletonBlock className="h-16 rounded-2xl" />
                <SkeletonBlock className="h-28 rounded-2xl" />
                <SkeletonBlock className="h-28 rounded-2xl" />
              </div>
            ) : (
              <StaffDutiesTab
                staff={s as any}
                assignments={a}
                duties={d}
                institutionalDuties={inst}
                canAssignDuties={canAssignDuties}
                inDrawer={true}
                onOpenAssignDrawer={handleOpenOfficialDutyAssign}
                onOpenOfficialDutiesPage={() => {
                  closeDrawer();
                  navigate('/staff/official-duties');
                }}
              />
            )}
          </DrawerContainer>
        ),
      };
    }, [canAssignDuties, closeDrawer, handleOpenOfficialDutyAssign, navigate]),
    [
      activeStaff?.id,
      loading,
      assignments.length,
      duties.length,
      institutionalDuties.length,
      canAssignDuties,
    ]
  );

  useDrawerRegistration(
    'roster-staff-attendance-drawer',
    useCallback(() => {
      const { staff: s, loading: isBusy, attendanceLogs: logs } = stateRef.current;
      if (!s) return null;
      return {
        title: 'Attendance Logs',
        subtitle: s.user_name || s.name_en || s.employee_id || 'Staff Member',
        category: 'Staff Directory',
        icon: AttendanceIcon,
        width: 680,
        content: (
          <DrawerContainer padding="none">
            {isBusy ? (
              <div className="space-y-3 py-2">
                <SkeletonBlock className="h-20 rounded-2xl" />
                <SkeletonBlock className="h-32 rounded-2xl" />
                <SkeletonBlock className="h-32 rounded-2xl" />
              </div>
            ) : (
              <StaffAttendanceTab
                attendanceLogs={logs}
                staffId={s.id}
                staffName={s.user_name || s.name_en || s.employee_id || 'Staff Member'}
                inDrawer={true}
              />
            )}
          </DrawerContainer>
        ),
      };
    }, []),
    [activeStaff?.id, loading, attendanceLogs.length]
  );

  return {
    openOperationalDutiesDrawer,
    openAttendanceLogsDrawer,
  };
}
