import React from 'react';
import TasksDomainWidgetShell from './TasksDomainWidgetShell';

export interface OfficialDutiesWidgetProps {
  title?: string;
  className?: string;
  [key: string]: any;
}

/**
 * Standalone Official Institutional Duties Dashboard Widget
 */
export default function OfficialDutiesWidget({
  title = 'Official Duties',
  className = '',
  ...rest
}: OfficialDutiesWidgetProps) {
  return (
    <TasksDomainWidgetShell
      {...rest}
      viewScope="duties"
      title={title}
      className={className}
    />
  );
}
