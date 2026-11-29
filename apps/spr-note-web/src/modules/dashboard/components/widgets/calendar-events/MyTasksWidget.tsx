import React from 'react';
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
  title = 'My Tasks',
  className = '',
  ...rest
}: MyTasksWidgetProps) {
  return (
    <TasksDomainWidgetShell
      {...rest}
      viewScope="tasks"
      title={title}
      className={className}
    />
  );
}
