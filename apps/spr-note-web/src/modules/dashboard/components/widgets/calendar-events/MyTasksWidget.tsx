import React from 'react';
import { useTranslation } from '../../../../../i18n';
import TasksDomainWidgetShell from './TasksDomainWidgetShell';

export interface MyTasksWidgetProps {
  title?: string;
  className?: string;
  [key: string]: any;
}

/**
 * Standalone Personal Tasks Dashboard Widget
 */
export default function MyTasksWidget({
  title,
  className = '',
  ...rest
}: MyTasksWidgetProps) {
  const { t } = useTranslation('dashboard');
  return (
    <TasksDomainWidgetShell
      {...rest}
      viewScope="tasks"
      title={title || t('myTasks', 'My Tasks')}
      className={className}
    />
  );
}
