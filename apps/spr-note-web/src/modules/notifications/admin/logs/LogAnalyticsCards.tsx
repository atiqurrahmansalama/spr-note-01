import React, { useMemo } from 'react';
import MetricsGrid, { type MetricItem } from '@/components/ui/MetricsGrid';
import { useTranslation } from '@/i18n';
import {
  RadioTowerIcon,
  CheckCircle2Icon,
  AlertTriangleIcon,
  MessageSquareIcon,
} from '@/components/ui/Icons';
import type { DeliveryLogAnalytics } from '../../types';

export interface LogAnalyticsCardsProps {
  analytics: DeliveryLogAnalytics;
}

export default function LogAnalyticsCards({ analytics }: LogAnalyticsCardsProps) {
  const { formatNumber } = useTranslation();

  const items: MetricItem[] = useMemo(() => {
    const total = Number(analytics?.total_dispatched || 0);
    const delivered = Number(analytics?.delivered || 0);
    const simulated = Number(analytics?.simulated || 0);
    const failed = Number(analytics?.failed || 0);
    const deliveryRate = total > 0 ? Math.round((delivered / total) * 100) : 100;

    return [
      {
        id: 'total_dispatches',
        label: 'Total Dispatches',
        value: formatNumber(total),
        icon: RadioTowerIcon,
        color: 'primary',
      },
      {
        id: 'delivered_messages',
        label: 'Delivered Messages',
        value: formatNumber(delivered),
        icon: CheckCircle2Icon,
        color: 'emerald',
        subLabel: `${formatNumber(deliveryRate)}% Success Rate`,
      },
      {
        id: 'dev_simulated',
        label: 'Dev Simulated',
        value: formatNumber(simulated),
        icon: MessageSquareIcon,
        color: 'accent',
        subLabel: 'Simulated in dev mode',
      },
      {
        id: 'failed_dispatches',
        label: 'Failed Dispatches',
        value: formatNumber(failed),
        icon: AlertTriangleIcon,
        color: failed > 0 ? 'rose' : 'default',
        subLabel: failed > 0 ? 'Action required' : 'All delivered',
      },
    ];
  }, [analytics, formatNumber]);

  return (
    <div className="@container w-full">
      <MetricsGrid items={items} variant="kpi" cols={4} />
    </div>
  );
}
