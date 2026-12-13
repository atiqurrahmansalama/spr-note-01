import React from 'react';
import MetricsGrid, { MetricItem } from '../../../../components/ui/MetricsGrid';
import {
  UsersIcon,
  CheckCircleIcon,
  ShieldCheckIcon,
  AlertTriangleIcon,
} from '../../../../components/ui/Icons';
import { useUserTranslation } from '../hooks/useUserTranslation';
import { UserMetrics } from '../types';

export interface UserMetricsGridProps {
  metrics: UserMetrics;
  className?: string;
}

export const UserMetricsGrid: React.FC<UserMetricsGridProps> = ({ metrics, className = '' }) => {
  const { t, formatNumber } = useUserTranslation();

  const items: MetricItem[] = [
    {
      id: 'totalUsers',
      label: t('metrics.totalRegistered', 'Total Registered'),
      value: formatNumber(metrics.totalUsers),
      icon: UsersIcon,
      color: 'default',
    },
    {
      id: 'activeUsers',
      label: t('metrics.activeUsers', 'Active Users'),
      value: formatNumber(metrics.activeUsers),
      icon: CheckCircleIcon,
      color: 'accent',
    },
    {
      id: 'inactiveUsers',
      label: t('metrics.inactiveUsers', 'Inactive Accounts'),
      value: formatNumber(metrics.inactiveUsers),
      icon: AlertTriangleIcon,
      color: 'rose',
    },
    {
      id: 'googleUsers',
      label: t('metrics.googleAuth', 'Google Auth'),
      value: formatNumber(metrics.googleUsers),
      icon: ShieldCheckIcon,
      color: 'default',
    },
  ];

  return <MetricsGrid items={items} cols={4} className={className} />;
};

export default UserMetricsGrid;
