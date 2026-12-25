import React from 'react';
import { useTranslation } from '../../../../../i18n';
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
  title,
  className = '',
  ...rest
}: OfficialDutiesWidgetProps) {
  const { t } = useTranslation('dashboard');
  return (
    <TasksDomainWidgetShell
      {...rest}
      viewScope="duties"
      title={title || t('officialDuties', 'Official Duties')}
      className={className}
    />
  );
}
