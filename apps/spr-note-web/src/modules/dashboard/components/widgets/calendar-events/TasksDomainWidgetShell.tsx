/**
 * Tasks & Duties Shared Widget Shell
 * ==================================
 * Directly reuses `MyTasksHubView` from `academy/calendar-events` (Single Source of Truth),
 * powering both standalone `MyTasksWidget` (`tasks`) and `OfficialDutiesWidget` (`duties`).
 */

import React, { Suspense } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '../../../../../i18n';
import {
  CheckCircleIcon,
  DutyIcon,
  PlusIcon,
} from '../../../../../components/ui/Icons';
import { useFeatureControl } from '../../../../../context/FeatureControlContext';
import { useRightSidebar } from '../../../../../context/RightSidebarContext';
import type { UserPersonalTask, InstitutionalDuty } from '../../../../academy/calendar-events/types';

const MyTasksHubView = React.lazy(() =>
  import('../../../../academy/calendar-events').then((m) => ({
    default: m.MyTasksHubView,
  }))
);

export type TasksDomainScope = 'tasks' | 'duties';

export interface TasksDomainWidgetShellProps {
  viewScope: TasksDomainScope;
  title?: string;
  className?: string;
  [key: string]: any;
}

function TasksWidgetSkeleton() {
  return (
    <div className="w-full h-full min-h-[220px] rounded-2xl theme-bg-app/40 animate-pulse flex flex-col p-3 space-y-2.5">
      <div className="space-y-2 flex-1">
        {[1, 2, 3].map((idx) => (
          <div key={idx} className="h-14 rounded-2xl theme-bg-app/60" />
        ))}
      </div>
    </div>
  );
}

export default function TasksDomainWidgetShell({
  viewScope,
  title,
  className = '',
}: TasksDomainWidgetShellProps) {
  const { t } = useTranslation('dashboard');
  const navigate = useNavigate();
  const { openDrawer } = useRightSidebar();
  const { isSectionEnabled } = useFeatureControl();

  const isTasksTabEnabled = isSectionEnabled('calendar_tab_personal_tasks');
  const canViewPersonalTasks = isTasksTabEnabled && isSectionEnabled('calendar_view_personal_tasks');
  const canAddPersonalTasks = canViewPersonalTasks && isSectionEnabled('calendar_add_personal_tasks');
  const canViewOfficialDuties = isTasksTabEnabled && isSectionEnabled('calendar_view_official_duties');
  const canManageOfficialDuties = canViewOfficialDuties && isSectionEnabled('calendar_manage_official_duties');

  const resolvedTitle =
    title ||
    (viewScope === 'duties'
      ? t('officialDutiesTitle', 'Official Duties')
      : t('myTasksTitle', 'My Tasks'));
  const todayStr = new Date().toISOString().split('T')[0];

  const handleOpenTaskDrawer = (task?: UserPersonalTask | null, date?: string) => {
    openDrawer('user-task', {
      task: task || null,
      taskId: task?.id,
      date: date || task?.dueDate || todayStr,
    });
  };

  const handleOpenDutyDrawer = (duty?: InstitutionalDuty | null, date?: string) => {
    openDrawer('official-duty', {
      duty: duty || null,
      date: date || duty?.due_date || todayStr,
    });
  };

  const handleNavigateToHub = () => {
    navigate('/academy/calendar-events?tab=MY_TASKS');
  };

  const HeaderIcon = viewScope === 'duties' ? DutyIcon : CheckCircleIcon;

  return (
    <div
      className={`p-3.5 @sm:p-5 rounded-3xl theme-bg-surface shadow-xs h-auto flex flex-col justify-start space-y-2.5 @sm:space-y-3 select-none min-w-0 border-0 @container ${className}`}
    >
      {/* Top Header Row */}
      <div className="flex items-center justify-between gap-2 pb-1 shrink-0">
        <div className="flex items-center gap-2 @sm:gap-2.5 min-w-0">
          <div className="w-7 h-7 @sm:w-8 @sm:h-8 rounded-xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0">
            <HeaderIcon className="w-3.5 h-3.5 @sm:w-4 @sm:h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs @sm:text-sm font-bold theme-text-primary leading-tight truncate">
              {resolvedTitle}
            </h3>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5 @sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={handleNavigateToHub}
            className="px-1.5 py-1 text-[11px] @sm:text-xs font-semibold theme-text-secondary hover:theme-text-primary hover:underline transition-colors cursor-pointer border-0 bg-transparent select-none shrink-0"
          >
            {t('fullView', 'Full View')}
          </button>

          {viewScope === 'duties' && canManageOfficialDuties && (
            <button
              type="button"
              onClick={() => handleOpenDutyDrawer(null)}
              className="px-2 py-1 @sm:px-2.5 @sm:py-1.5 rounded-xl text-[11px] @sm:text-xs font-semibold theme-bg-accent theme-accent-text hover:brightness-105 transition-all flex items-center gap-1 cursor-pointer border-0 shadow-2xs shrink-0"
              title={t('assignDuty', 'Assign Duty')}
            >
              <PlusIcon className="w-3.5 h-3.5" />
              <span className="inline @[480px]:hidden">{t('addShort', 'Add')}</span>
              <span className="hidden @[480px]:inline">{t('assign', 'Assign')}</span>
            </button>
          )}

          {viewScope === 'tasks' && canAddPersonalTasks && (
            <button
              type="button"
              onClick={() => handleOpenTaskDrawer(null)}
              className="px-2 py-1 @sm:px-2.5 @sm:py-1.5 rounded-xl text-[11px] @sm:text-xs font-semibold theme-bg-accent theme-accent-text hover:brightness-105 transition-all flex items-center gap-1 cursor-pointer border-0 shadow-2xs shrink-0"
              title={t('addNewTask', 'Add New Task')}
            >
              <PlusIcon className="w-3.5 h-3.5" />
              <span className="inline @[480px]:hidden">{t('addShort', 'Add')}</span>
              <span className="hidden @[480px]:inline">{t('newTask', 'New Task')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Canonical MyTasksHubView Reused Directly from Calendar & Events */}
      <div className="min-h-0 flex flex-col justify-start">
        <Suspense fallback={<TasksWidgetSkeleton />}>
          <MyTasksHubView
            viewScope={viewScope}
            embeddedSurface={true}
            onOpenTaskDrawer={handleOpenTaskDrawer}
            onOpenDutyDrawer={handleOpenDutyDrawer}
            canAddTasks={canAddPersonalTasks || canManageOfficialDuties}
            canViewPersonalTasks={canViewPersonalTasks}
            canAddPersonalTasks={canAddPersonalTasks}
            canViewOfficialDuties={canViewOfficialDuties}
            canManageOfficialDuties={canManageOfficialDuties}
          />
        </Suspense>
      </div>
    </div>
  );
}
