import React from 'react';
import { useTenant } from '../../../context/TenantContext';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../../context/ToastContext';
import { useRightSidebar, useDrawerRegistration } from '../../../context/RightSidebarContext';
import { useFeatureControl } from '../../../context/FeatureControlContext';
import AccessDeniedView from '../../../components/common/AccessDeniedView';
import {
  UserTaskDrawerForm,
  OfficialDutyDrawerForm,
} from '../../academy/calendar-events';
import { userTaskStore } from '../../academy/calendar-events/tasks/userTaskStore';
import { fetchWithAuth } from '../../../utils/authService';
import type { UserPersonalTask, InstitutionalDuty } from '../../academy/calendar-events/types';

/**
 * Registers Dashboard-level Right Sidebar drawers ('user-task' & 'official-duty')
 * once at the grid engine layer so Tasks & Duties, My Tasks, and Official Duties widgets
 * share a conflict-free lifecycle even when individually toggled.
 */
export function useDashboardTasksSync() {
  const { activeTenantId } = useTenant();
  const { user } = useAuth() as any;
  const { showToast } = useToast();
  const { closeDrawer } = useRightSidebar();
  const { isSectionEnabled } = useFeatureControl();

  const userId = user?.id || user?.username || user?.email || 'me';
  const isTasksTabEnabled = isSectionEnabled('calendar_tab_personal_tasks');
  const canViewPersonalTasks = isTasksTabEnabled && isSectionEnabled('calendar_view_personal_tasks');
  const canAddPersonalTasks = canViewPersonalTasks && isSectionEnabled('calendar_add_personal_tasks');
  const canViewOfficialDuties = isTasksTabEnabled && isSectionEnabled('calendar_view_official_duties');
  const canManageOfficialDuties = canViewOfficialDuties && isSectionEnabled('calendar_manage_official_duties');

  useDrawerRegistration(
    'user-task',
    (params: any) => {
      if (!isTasksTabEnabled || !canViewPersonalTasks) {
        return {
          title: 'Task Management Restricted',
          category: 'Personal Tasks & To-Do',
          size: 'md' as const,
          content: (
            <AccessDeniedView
              variant="drawer"
              title="Task Access Restricted"
              message="You do not have permission to view or modify personal tasks. Please contact your institution administrator."
              sectionKey={['calendar_tab_personal_tasks', 'calendar_view_personal_tasks']}
              onClose={closeDrawer}
            />
          ),
        };
      }

      const taskId = params?.get ? params.get('taskId') : params?.taskId;
      const targetDate =
        (params?.get ? params.get('date') : params?.date) ||
        new Date().toISOString().split('T')[0];

      let targetTask: UserPersonalTask | null = null;
      if (params?.task && typeof params.task === 'object' && params.task.id) {
        targetTask = params.task;
      } else if (taskId) {
        const allTasks = userTaskStore.getTasks(activeTenantId, userId);
        targetTask = allTasks.find((t) => String(t.id) === String(taskId)) || null;
      }

      if (!targetTask && !canAddPersonalTasks) {
        return {
          title: 'Task Creation Restricted',
          category: 'Personal Tasks & To-Do',
          size: 'md' as const,
          content: (
            <AccessDeniedView
              variant="drawer"
              title="Task Creation Restricted"
              message="You do not have permission to add personal tasks. Please contact your institution administrator."
              sectionKey={['calendar_tab_personal_tasks', 'calendar_add_personal_tasks']}
              onClose={closeDrawer}
            />
          ),
        };
      }

      return {
        title: targetTask ? 'Task Details' : 'Create Task',
        category: 'Personal Tasks & To-Do',
        size: 'md' as const,
        content: (
          <UserTaskDrawerForm
            key={`dash-task-form-${targetTask?.id || 'new'}-${targetDate}`}
            task={targetTask}
            initialDate={targetDate}
            onSave={(savedTask) => {
              userTaskStore.saveTask(activeTenantId, userId, savedTask);
              showToast(
                targetTask ? 'Task updated successfully!' : 'Task created successfully!',
                'success'
              );
              closeDrawer();
            }}
            onQuickUpdate={(updated) => {
              userTaskStore.saveTask(activeTenantId, userId, updated);
            }}
            onDelete={(deletedId) => {
              userTaskStore.deleteTask(activeTenantId, userId, deletedId);
              showToast('Task removed successfully.', 'info');
              closeDrawer();
            }}
            onCancel={closeDrawer}
          />
        ),
      };
    },
    [isTasksTabEnabled, canViewPersonalTasks, canAddPersonalTasks, activeTenantId, userId, showToast, closeDrawer]
  );

  useDrawerRegistration(
    'official-duty',
    (params: any) => {
      if (!isTasksTabEnabled || (!canViewOfficialDuties && !canManageOfficialDuties)) {
        return {
          title: 'Duty Access Restricted',
          category: 'Official Duties',
          size: 'md' as const,
          content: (
            <AccessDeniedView
              variant="drawer"
              title="Duty Access Restricted"
              message="You do not have permission to view or manage official duties. Please contact your institution administrator."
              sectionKey={['calendar_tab_personal_tasks', 'calendar_view_official_duties']}
              onClose={closeDrawer}
            />
          ),
        };
      }

      const targetDate =
        (params?.get ? params.get('date') : params?.date) ||
        new Date().toISOString().split('T')[0];

      let targetDuty: InstitutionalDuty | null = null;
      if (params?.duty && typeof params.duty === 'object' && params.duty.id) {
        targetDuty = params.duty;
      }

      const isExisting = Boolean(targetDuty?.id);
      if (!isExisting && !canManageOfficialDuties) {
        return {
          title: 'Duty Assignment Restricted',
          category: 'Official Duties',
          size: 'md' as const,
          content: (
            <AccessDeniedView
              variant="drawer"
              title="Duty Assignment Restricted"
              message="You do not have permission to assign new official duties. Please contact your institution administrator."
              sectionKey={['calendar_tab_personal_tasks', 'calendar_manage_official_duties']}
              onClose={closeDrawer}
            />
          ),
        };
      }

      return {
        title: isExisting ? 'Duty Details' : 'Assign Duty',
        category: 'Official Duties',
        size: 'md' as const,
        content: (
          <OfficialDutyDrawerForm
            key={`dash-duty-form-${targetDuty?.id || 'new'}-${targetDate}`}
            duty={targetDuty}
            initialDate={targetDate}
            canEdit={canManageOfficialDuties}
            onSave={async (savedDuty) => {
              try {
                const isEdit = Boolean(savedDuty.id);
                const url = isEdit
                  ? `/api/v1/institutional-tasks/${savedDuty.id}/`
                  : '/api/v1/institutional-tasks/';
                const method = isEdit ? 'PATCH' : 'POST';
                const res = await fetchWithAuth(url, {
                  method,
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(savedDuty),
                });
                if (res.ok) {
                  showToast(
                    isEdit
                      ? 'Official duty updated successfully!'
                      : 'Official duty assigned successfully!',
                    'success'
                  );
                  window.dispatchEvent(new CustomEvent('spr_institutional_duties_updated'));
                  closeDrawer();
                } else {
                  showToast('Failed to save official duty.', 'error');
                }
              } catch {
                showToast('Error saving official duty.', 'error');
              }
            }}
            onQuickUpdate={async (updated) => {
              try {
                if (!updated.id) return;
                const res = await fetchWithAuth(`/api/v1/institutional-tasks/${updated.id}/`, {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(updated),
                });
                if (res.ok) {
                  window.dispatchEvent(new CustomEvent('spr_institutional_duties_updated'));
                }
              } catch {}
            }}
            onDelete={
              canManageOfficialDuties
                ? async (deletedId) => {
                    try {
                      const res = await fetchWithAuth(`/api/v1/institutional-tasks/${deletedId}/`, {
                        method: 'DELETE',
                      });
                      if (res.ok) {
                        showToast('Official duty deleted successfully.', 'info');
                        window.dispatchEvent(new CustomEvent('spr_institutional_duties_updated'));
                        closeDrawer();
                      } else {
                        showToast('Failed to delete official duty.', 'error');
                      }
                    } catch {
                      showToast('Error deleting official duty.', 'error');
                    }
                  }
                : undefined
            }
            onCancel={closeDrawer}
          />
        ),
      };
    },
    [isTasksTabEnabled, canViewOfficialDuties, canManageOfficialDuties, showToast, closeDrawer]
  );
}

export default useDashboardTasksSync;
