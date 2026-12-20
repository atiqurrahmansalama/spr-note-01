import React, { useState, useMemo } from 'react';
import FilterBox from '@/components/ui/FilterBox';
import DataTable, { type Column } from '@/components/ui/DataTable';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import EmptyState from '@/components/ui/EmptyState';
import { HistoryIcon, SearchIcon } from '@/components/ui/Icons';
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
  const [searchQuery, setSearchQuery] = useState('');
  const [entityFilter, setEntityFilter] = useState('ALL');

  const entityTypes = useMemo(() => {
    const set = new Set(logs.map((l) => l.entity_type).filter(Boolean));
    return [
      { value: 'ALL', label: t('allStatuses', 'All Entities') },
      ...Array.from(set).map((et) => ({ value: et, label: et })),
    ];
  }, [logs, t]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return logs.filter((l) => {
      const entOk = entityFilter === 'ALL' || l.entity_type === entityFilter;
      const searchOk =
        !q ||
        l.entity_type.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        (l.performed_by_name || '').toLowerCase().includes(q) ||
        JSON.stringify(l.details || {}).toLowerCase().includes(q);
      return entOk && searchOk;
    });
  }, [logs, entityFilter, searchQuery]);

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
          <div className="grid grid-cols-1 @[560px]:grid-cols-2 gap-3 items-end">
            <CustomInput
              label={t('searchPlaceholder', 'Search')}
              icon={SearchIcon}
              value={searchQuery}
              onChange={(val: string) => setSearchQuery(String(val ?? ''))}
              placeholder="Search audit events, receipts, vouchers..."
            />
            <CustomSelect
              label={t('entityType', 'Entity')}
              value={entityFilter}
              onChange={(val: string) => setEntityFilter(val || 'ALL')}
              options={entityTypes}
            />
          </div>
        }
        hasActiveFilters={Boolean(searchQuery || entityFilter !== 'ALL')}
        onResetFilters={() => {
          setSearchQuery('');
          setEntityFilter('ALL');
        }}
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
        <div className="rounded-3xl theme-bg-surface border-0 shadow-xs overflow-hidden p-2">
          <DataTable data={filteredLogs} columns={columns} rowKey="id" />
        </div>
      )}
    </div>
  );
};
