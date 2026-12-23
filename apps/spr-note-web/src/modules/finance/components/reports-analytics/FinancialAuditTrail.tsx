import React, { useState, useMemo } from 'react';
import FilterBox from '@/components/ui/FilterBox';
import DataTable, { type Column } from '@/components/ui/DataTable';
import CustomSelect from '@/components/ui/CustomSelect';
import EmptyState from '@/components/ui/EmptyState';
import { HistoryIcon } from '@/components/ui/Icons';
import { useFinanceTranslation } from '../../locales';
import { FinanceSkeleton } from '../FinanceSkeleton';
import type { FinancialAuditLog } from '../../types';

interface FinancialAuditTrailProps {
  logs: FinancialAuditLog[];
  loading?: boolean;
  onRefresh: () => void;
}

export const FinancialAuditTrail: React.FC<FinancialAuditTrailProps> = ({
  logs,
  loading = false,
  onRefresh,
}) => {
  const { t } = useFinanceTranslation();
  const [entityFilter, setEntityFilter] = useState('ALL');

  const entityTypes = useMemo(() => {
    const set = new Set(logs.map((l) => l.entity_type).filter(Boolean));
    return [
      { value: 'ALL', label: t('allStatuses', 'All Entities') },
      ...Array.from(set).map((et) => ({ value: et, label: et })),
    ];
  }, [logs, t]);

  const filteredLogs = useMemo(() => {
    return logs.filter(
      (l) => entityFilter === 'ALL' || l.entity_type === entityFilter
    );
  }, [logs, entityFilter]);

  const columns: Column<FinancialAuditLog>[] = useMemo(
    () => [
      {
        key: 'created_at',
        header: t('timestamp', 'Timestamp'),
        render: (l) => (
          <span className="text-[11px] font-mono theme-text-secondary">
            {new Date(l.created_at).toLocaleString()}
          </span>
        ),
      },
      {
        key: 'entity_type',
        header: t('entityType', 'Entity'),
        render: (l) => (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold theme-bg-app theme-text-primary">
            {l.entity_type}
          </span>
        ),
      },
      {
        key: 'action',
        header: t('action', 'Action'),
        render: (l) => (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--accent-main)]/15 theme-accent">
            {l.action}
          </span>
        ),
      },
      {
        key: 'performed_by_name',
        header: t('performedBy', 'Performed By'),
        render: (l) => (
          <span className="text-xs font-medium theme-text-primary">
            {l.performed_by_name || 'System'}
          </span>
        ),
      },
      {
        key: 'details',
        header: t('narration', 'Details'),
        render: (l) => (
          <span className="text-[11px] font-mono theme-text-secondary line-clamp-1 max-w-sm">
            {JSON.stringify(l.details || {})}
          </span>
        ),
      },
    ],
    [t]
  );

  return (
    <div className="@container space-y-4">
      <FilterBox
        primaryRow={
          <div className="max-w-xs">
            <CustomSelect
              label={t('entityType', 'Entity')}
              value={entityFilter}
              onChange={(val: string) => setEntityFilter(val || 'ALL')}
              options={entityTypes}
            />
          </div>
        }
        hasActiveFilters={entityFilter !== 'ALL'}
        onResetFilters={() => setEntityFilter('ALL')}
        onRefresh={onRefresh}
        isRefreshing={loading}
      />

      {loading ? (
        <FinanceSkeleton compact />
      ) : filteredLogs.length === 0 ? (
        <EmptyState
          icon={HistoryIcon}
          title={t('noRecordsFound', 'No audit events recorded')}
          description="Financial mutations, reversals, and cancellations are logged here automatically."
        />
      ) : (
        <DataTable data={filteredLogs} columns={columns} rowKey="id" />
      )}
    </div>
  );
};
